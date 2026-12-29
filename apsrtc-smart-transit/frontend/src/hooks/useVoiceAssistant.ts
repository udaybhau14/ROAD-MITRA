import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import type { AssistantMessage } from "../types/transit";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
      isFinal: boolean;
    };
    length: number;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const INITIAL_WELCOME_EN =
  "Hello! I am the APSRTC Smart Assistant. Tap the mic or type a question in English or Telugu — for example, 'When is the next bus from Vijayawada to Guntur?'";
const INITIAL_WELCOME_TE =
  "నమస్కారం! నేను ఏపీఎస్ఆర్టీసీ స్మార్ట్ అసిస్టెంట్. మైక్ నొక్కి తెలుగు లేదా ఇంగ్లీష్‌లో అడగండి — ఉదాహరణకు: 'విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?'";

export function useVoiceAssistant(options?: { selectedBusId?: string }) {
  const [language, setLanguage] = useState<"en" | "te">("en");
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: INITIAL_WELCOME_EN,
      language: "en",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [assistantMode, setAssistantMode] = useState<"openai" | "deterministic-fallback" | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const userLocationRef = useRef<{ lat: number; lon: number } | null>(null);

  const speechRecognitionSupported = typeof window !== "undefined" && Boolean(getSpeechRecognitionCtor());
  const speechSynthesisSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    api
      .assistantHealth()
      .then((h) => setAssistantMode(h.mode))
      .catch(() => {});
  }, []);

  // Optional silent geolocation check (only if already granted)
  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.permissions && navigator.geolocation) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((perm) => {
          if (perm.state === "granted") {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                userLocationRef.current = { lat: pos.coords.latitude, lon: pos.coords.longitude };
              },
              () => {},
            );
          }
        })
        .catch(() => {});
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speechSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [speechSynthesisSupported]);

  const speak = useCallback(
    (text: string, langCode: string) => {
      if (!speechSynthesisSupported || !text.trim()) return;
      window.speechSynthesis.cancel();

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langCode;
      utter.rate = langCode.startsWith("te") ? 0.94 : 1.0;
      utter.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const targetPrefix = langCode.split("-")[0].toLowerCase();
      const exactVoice = voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase());
      const prefixVoice = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));
      const indianEn = targetPrefix === "en" ? voices.find((v) => v.lang.toLowerCase() === "en-in") : undefined;
      utter.voice = exactVoice ?? indianEn ?? prefixVoice ?? null;

      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utter);
    },
    [speechSynthesisSupported],
  );

  const sendMessage = useCallback(
    async (text: string, viaVoice = false) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setError(null);
      stopSpeaking();

      const userMsg: AssistantMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        content: cleaned,
        language,
        timestamp: new Date().toISOString(),
        viaVoice,
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);

      try {
        const history = messages
          .filter((m) => m.id !== "welcome")
          .slice(-6)
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await api.assistantChat({
          message: cleaned,
          language,
          history,
          userLocation: userLocationRef.current ?? undefined,
          selectedBusId: options?.selectedBusId,
          viaVoice,
        });

        setAssistantMode(res.mode);
        const botMsg: AssistantMessage = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          language: res.language,
          ttsLang: res.ttsLang,
          intent: res.intent,
          mode: res.mode,
          toolsUsed: res.toolsUsed,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, botMsg]);

        if (autoSpeak) {
          speak(res.reply, res.ttsLang);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not reach the assistant server.";
        setError(msg);
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content:
              language === "te"
                ? `సర్వర్‌ను సంప్రదించలేకపోయాము: ${msg}`
                : `I couldn't reach the transit assistant server right now. ${msg}`,
            language,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [autoSpeak, language, messages, options?.selectedBusId, speak, stopSpeaking],
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    setInterimTranscript("");
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        language === "te"
          ? "ఈ బ్రౌజర్‌లో వాయిస్ రికగ్నిషన్ సపోర్ట్ లేదు. దయచేసి టెక్స్ట్ ద్వారా టైప్ చేయండి."
          : "Speech recognition is not supported in this browser. Please use Chrome/Edge or type your question.",
      );
      return;
    }

    stopSpeaking();
    setError(null);
    setInterimTranscript("");

    const recognition = new Ctor();
    recognition.lang = language === "te" ? "te-IN" : "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    let finalText = "";

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript + " ";
        } else {
          interim += result[0].transcript;
        }
      }
      setInterimTranscript((finalText + interim).trim());
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        setError(
          language === "te"
            ? "మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతించండి."
            : "Microphone permission was denied. Allow mic access in browser settings or type below.",
        );
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setError(`Voice error: ${event.error}`);
      }
    };
    recognition.onend = () => {
      setIsListening(false);
      const captured = finalText.trim();
      setInterimTranscript("");
      if (captured) {
        void sendMessage(captured, true);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }, [language, sendMessage, stopSpeaking]);

  const toggleLanguage = useCallback((next: "en" | "te") => {
    setLanguage(next);
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        return [
          {
            id: "welcome",
            role: "assistant",
            content: next === "te" ? INITIAL_WELCOME_TE : INITIAL_WELCOME_EN,
            language: next,
            timestamp: new Date().toISOString(),
          },
        ];
      }
      return prev;
    });
  }, []);

  const clearHistory = useCallback(() => {
    stopSpeaking();
    setError(null);
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: language === "te" ? INITIAL_WELCOME_TE : INITIAL_WELCOME_EN,
        language,
        timestamp: new Date().toISOString(),
      },
    ]);
  }, [language, stopSpeaking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    language,
    setLanguage: toggleLanguage,
    messages,
    isListening,
    isThinking,
    isSpeaking,
    autoSpeak,
    setAutoSpeak,
    interimTranscript,
    error,
    assistantMode,
    speechRecognitionSupported,
    speechSynthesisSupported,
    startListening,
    stopListening,
    sendMessage,
    speak,
    stopSpeaking,
    clearHistory,
  };
}
