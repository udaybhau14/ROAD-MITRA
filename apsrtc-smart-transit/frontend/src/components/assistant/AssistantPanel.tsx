import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Square,
  Trash2,
  Sparkles,
  Bot,
  User,
  Globe,
  Loader2,
  Database,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useVoiceAssistant } from "../../hooks/useVoiceAssistant";
import { cn, formatTimeStamp } from "../../utils/format";

const SAMPLE_PROMPTS_EN = [
  "When is the next bus from Vijayawada to Guntur?",
  "Main stops between Vijayawada and Guntur",
  "Show buses from Guntur to Vijayawada",
  "Find nearby bus stops",
];

const SAMPLE_PROMPTS_TE = [
  "విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?",
  "విజయవాడ మరియు గుంటూరు మధ్య ప్రధాన స్టాప్‌లు ఏమిటి?",
  "Vijayawada nundi Guntur ki next bus eppudu?",
  "నా దగ్గర ఉన్న బస్సు స్టాప్‌లు చూపించు",
];

export function AssistantPanel({
  compact = false,
  selectedBusId,
}: {
  compact?: boolean;
  selectedBusId?: string;
}) {
  const {
    language,
    setLanguage,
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
  } = useVoiceAssistant({ selectedBusId });

  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking, interimTranscript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isThinking) return;
    const text = input;
    setInput("");
    void sendMessage(text, false);
  };

  const samples = language === "te" ? SAMPLE_PROMPTS_TE : SAMPLE_PROMPTS_EN;

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl",
        compact ? "h-[min(78dvh,540px)]" : "h-[calc(100dvh-9rem)] min-h-[460px]",
      )}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#061529] via-[#0a2240] to-[#16447e] px-4 py-3.5 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <Sparkles className="h-5 w-5 text-blue-300" />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight">APSRTC Smart Assistant</h2>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-blue-200">
              <Database className="h-3 w-3" />
              <span>
                {assistantMode === "openai"
                  ? "OpenAI Tool-Calling"
                  : assistantMode === "deterministic-fallback"
                    ? "Grounded Transit Engine"
                    : "Verified Backend Tools"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Language Switcher */}
          <div className="flex items-center rounded-lg bg-white/10 p-0.5 text-xs font-semibold">
            <Globe className="mx-1.5 h-3.5 w-3.5 text-blue-200" />
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={cn(
                "rounded-md px-2 py-1 transition",
                language === "en" ? "bg-white text-[#0a2240]" : "text-blue-100 hover:bg-white/10",
              )}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage("te")}
              className={cn(
                "rounded-md px-2 py-1 transition",
                language === "te" ? "bg-white text-[#0a2240]" : "text-blue-100 hover:bg-white/10",
              )}
            >
              తెలుగు
            </button>
          </div>

          {speechSynthesisSupported && (
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeaking();
                setAutoSpeak((prev) => !prev);
              }}
              title={autoSpeak ? "Auto-speak enabled" : "Auto-speak muted"}
              className="rounded-lg bg-white/10 p-2 text-blue-100 transition hover:bg-white/20"
            >
              {autoSpeak ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={clearHistory}
            title="Clear conversation"
            className="rounded-lg bg-white/10 p-2 text-blue-100 transition hover:bg-white/20"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={cn("flex gap-2.5", msg.role === "user" ? "justify-end" : "justify-start")}
            >
              {msg.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0a2240] text-white">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={cn(
                  "max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[82%] sm:px-4",
                  msg.role === "user"
                    ? "rounded-tr-sm bg-[#1d5bd6] text-white"
                    : "rounded-tl-sm border border-slate-200 bg-white text-slate-800",
                )}
              >
                <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                <div
                  className={cn(
                    "mt-1.5 flex flex-wrap items-center gap-2 text-[10px]",
                    msg.role === "user" ? "text-blue-100" : "text-slate-400",
                  )}
                >
                  <span>{formatTimeStamp(msg.timestamp)}</span>
                  {msg.viaVoice && <span>• Voice</span>}
                  {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                      Tool: {msg.toolsUsed.join(", ")}
                    </span>
                  )}
                  {msg.role === "assistant" && speechSynthesisSupported && (
                    <button
                      type="button"
                      onClick={() => speak(msg.content, msg.ttsLang ?? (msg.language === "te" ? "te-IN" : "en-IN"))}
                      className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium text-blue-600 hover:bg-blue-50"
                    >
                      <Volume2 className="h-3 w-3" /> Play
                    </button>
                  )}
                </div>
              </div>
              {msg.role === "user" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <User className="h-4 w-4" />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {isThinking && (
          <div className="flex items-center gap-2.5 text-sm text-slate-500">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0a2240] text-white">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <span>
              {language === "te" ? "బస్సు సమాచారాన్ని తనిఖీ చేస్తోంది..." : "Checking verified APSRTC backend data..."}
            </span>
          </div>
        )}

        {isListening && (
          <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <span className="relative flex h-3 w-3">
              <span className="voice-pulse-ring absolute inline-flex h-full w-full rounded-full bg-blue-500" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-blue-600" />
            </span>
            <span className="font-medium">
              {interimTranscript ||
                (language === "te" ? "వింటోంది... తెలుగులో మాట్లాడండి" : "Listening... speak now in English")}
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
        {samples.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void sendMessage(s, false)}
            disabled={isThinking}
            className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
        {/* Mic Button */}
        <div className="relative">
          {isListening && (
            <span className="voice-pulse-ring pointer-events-none absolute inset-0 rounded-full bg-red-500/40" />
          )}
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            disabled={!speechRecognitionSupported && !isListening}
            title={
              !speechRecognitionSupported
                ? "Speech recognition not supported in this browser"
                : isListening
                  ? "Stop listening"
                  : `Speak (${language === "te" ? "Telugu" : "English"})`
            }
            className={cn(
              "relative flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md transition disabled:opacity-40",
              isListening
                ? "bg-red-600 hover:bg-red-700"
                : "bg-gradient-to-br from-[#0a2240] to-[#1d5bd6] hover:brightness-110",
            )}
          >
            {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
        </div>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === "te"
              ? "బస్సు సమయాలు లేదా మార్గాల గురించి టైప్ చేయండి..."
              : "Ask about buses, timings, or live location..."
          }
          className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20"
        />

        {isSpeaking ? (
          <button
            type="button"
            onClick={stopSpeaking}
            title="Stop speaking"
            className="flex h-11 items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-sm font-semibold text-white transition hover:bg-amber-600"
          >
            <Square className="h-3.5 w-3.5 fill-current" /> Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim() || isThinking}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0a2240] text-white transition hover:bg-[#16447e] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </div>
  );
}
