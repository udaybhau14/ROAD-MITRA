"""Push-to-talk APSRTC voice agent: mic -> Whisper -> Claude -> /bus_summary -> Claude -> speech."""
import argparse
import asyncio
import json
import os
import tempfile
from datetime import datetime, timedelta

import anthropic
import requests

API_URL = os.getenv("BUS_API_URL", "http://127.0.0.1:8000/bus_summary")
MODEL = os.getenv("CLAUDE_MODEL", "claude-haiku-5-5")  # fast and cheap, good for voice
VOICE = "en-IN-NeerjaNeural"
SAMPLE_RATE = 16000

EXTRACT_PROMPT = (
    "Extract the bus journey from a speech transcript about Andhra Pradesh and nearby cities. "
    "The first place is the source unless words like 'from' or 'to' say otherwise. "
    "Fix obvious transcription errors and use standard English place names. "
    "Use an empty string for a place that was not said. Never guess a missing place."
)
EXTRACT_SCHEMA = {
    "type": "object",
    "properties": {"source_name": {"type": "string"}, "target_name": {"type": "string"}},
    "required": ["source_name", "target_name"],
    "additionalProperties": False,
}
SPEAK_PROMPT = (
    "You are a friendly bus enquiry assistant on a voice call. Answer in 2 to 3 short sentences "
    "of plain speech with no markdown, lists or symbols. Use only facts in the JSON. "
    "When available, give the next departure and arrival, the last departure today, and how often "
    "buses run (say 'roughly every N minutes', rounded sensibly; it is an average). "
    "If direct is false, say there is no direct bus, give the number of changes, and do not invent "
    "a last bus or frequency. If status is not_covered, say we have no timetable data for the "
    "missing places, not that no buses exist. If there are no more buses today, say so."
)


def ask_claude(client, system, text, schema=None):
    config = {"effort": "low"}
    if schema:
        config["format"] = {"type": "json_schema", "schema": schema}
    reply = client.messages.create(
        model=MODEL,
        max_tokens=2048,
        system=system,
        messages=[{"role": "user", "content": text}],
        output_config=config,
    )
    answer = "".join(b.text for b in reply.content if b.type == "text").strip()
    if reply.stop_reason != "end_turn" or not answer:
        raise RuntimeError(f"Claude gave no complete answer ({reply.stop_reason})")
    return answer


def mock_summary(source, target):
    """Dummy Hyderabad -> Vijayawada timetable: every 30 min, 4 AM to 11:30 PM, about 5h 15m."""
    now = datetime.now()
    result = {
        "status": "ok", "mock_data": True, "as_of": str(now), "direct": True, "changes": 0,
        "source_matched": {"placeName": source.upper()},
        "target_matched": {"placeName": target.upper()},
        "next_bus_departure": None, "next_bus_arrival": None,
        "last_bus_departure": None, "total_remaining_buses": 0, "avg_frequency_minutes": None,
    }
    if "hyderabad" not in source.lower() or "vijayawada" not in target.lower():
        return {**result, "status": "not_covered", "missing_places": [source, target],
                "note": "Demo mode only has Hyderabad to Vijayawada."}
    start = now.replace(hour=4, minute=0, second=0, microsecond=0)
    buses = [start + timedelta(minutes=30 * i) for i in range(40)]
    upcoming = [b for b in buses if b >= now]
    result["last_bus_departure"] = str(buses[-1])
    result["total_remaining_buses"] = len(upcoming)
    if not upcoming:
        return {**result, "status": "no_more_buses_today"}
    result["next_bus_departure"] = str(upcoming[0])
    result["next_bus_arrival"] = str(upcoming[0] + timedelta(hours=5, minutes=15))
    if len(upcoming) > 1:
        result["avg_frequency_minutes"] = 30
    return result


def get_summary(source, target, mock):
    if mock:
        return mock_summary(source, target)
    r = requests.get(API_URL, params={"source_name": source, "target_name": target}, timeout=90)
    if r.status_code == 404:
        return {"status": "unknown_place", "detail": r.json().get("detail")}
    r.raise_for_status()
    return r.json()


def friendly_times(data):
    """Turn '2026-12-29 16:30:00' into '4:30 PM' so it is spoken naturally."""
    for key in ("next_bus_departure", "next_bus_arrival", "last_bus_departure"):
        if data.get(key):
            t = datetime.fromisoformat(data[key])
            label = t.strftime("%I:%M %p").lstrip("0")
            if t.date() > datetime.now().date():
                label += " tomorrow or later"
            data[key] = label
    return data


def record(seconds):
    import sounddevice as sd
    print(f"Recording for {seconds} seconds... speak now")
    audio = sd.rec(int(seconds * SAMPLE_RATE), samplerate=SAMPLE_RATE, channels=1, dtype="float32")
    sd.wait()
    return audio[:, 0]


def transcribe(model, audio):
    segments, _ = model.transcribe(
        audio, language="en", vad_filter=True,
        initial_prompt="Bus enquiry: Hyderabad, Vijayawada, Tirupati, Nellore, Kurnool, Kadapa, Anantapur.",
    )
    return " ".join(s.text.strip() for s in segments).strip()


def speak(text):
    print(f"Agent: {text}")
    try:
        import edge_tts
        import sounddevice as sd
        import soundfile as sf
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "reply.mp3")
            asyncio.run(edge_tts.Communicate(text, VOICE).save(path))
            data, rate = sf.read(path, dtype="float32")
        sd.play(data, rate)
        sd.wait()
    except Exception as e:  # keep the loop alive if audio or network fails
        print(f"(Could not play audio: {e})")


def handle(client, transcript, mock):
    trip = json.loads(ask_claude(client, EXTRACT_PROMPT, transcript, EXTRACT_SCHEMA))
    source, target = trip["source_name"].strip(), trip["target_name"].strip()
    if not source or not target:
        return "I need both places. Please say something like, Hyderabad to Vijayawada."
    print(f"Trip: {source} -> {target}")
    data = friendly_times(get_summary(source, target, mock))
    print("Data:", json.dumps(data))
    answer = ask_claude(client, SPEAK_PROMPT, json.dumps(data))
    return ("This is demo data. " + answer) if mock else answer


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--mock", action="store_true", help="use dummy timings, no backend needed")
    p.add_argument("--text", action="store_true", help="type instead of using the mic")
    p.add_argument("--seconds", type=int, default=5)
    args = p.parse_args()

    client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY
    whisper = None
    if not args.text:
        from faster_whisper import WhisperModel
        print("Loading Whisper (first run downloads the model)...")
        whisper = WhisperModel("base", device="cpu", compute_type="int8")

    while True:
        try:
            if args.text:
                transcript = input("\nType your question (q to quit): ").strip()
                if transcript.lower() == "q":
                    break
            else:
                if input("\nPress Enter to talk (q to quit): ").strip().lower() == "q":
                    break
                transcript = transcribe(whisper, record(args.seconds))
                print(f"You: {transcript}")
            if not transcript:
                speak("Sorry, I didn't hear anything. Please try again.")
                continue
            speak(handle(client, transcript, args.mock))
        except (KeyboardInterrupt, EOFError):
            break
        except anthropic.AuthenticationError:
            print("Set a valid ANTHROPIC_API_KEY and restart.")
            break
        except requests.ConnectionError:
            speak("I can't reach the bus server. Please check that it is running.")
        except Exception as e:
            print(f"Error: {e}")
            speak("Sorry, something went wrong. Please try again.")


if __name__ == "__main__":
    main()
