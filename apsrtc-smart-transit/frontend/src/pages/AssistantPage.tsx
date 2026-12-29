import React from "react";
import { Mic, ShieldCheck, Globe, Cpu, Volume2, ArrowRight } from "lucide-react";
import { AssistantPanel } from "../components/assistant/AssistantPanel";

const PIPELINE = [
  "1. Speech-to-Text (Web Speech API / Text)",
  "2. Language Detection (EN / తెలుగు)",
  "3. Intent & Station Extraction",
  "4. Verified Backend Tool Call",
  "5. Grounded Answer Generation",
  "6. Voice Playback (SpeechSynthesis)",
];

export function AssistantPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Main Interactive Voice Assistant */}
        <div className="lg:col-span-8">
          <AssistantPanel />
        </div>

        {/* Right: Architecture & Voice Guide */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0a2240]">
              <Mic className="h-4 w-4 text-blue-600" />
              How the AI Voice Agent Works
            </div>
            <ol className="mt-3 space-y-2 text-xs text-slate-600">
              {PIPELINE.map((step) => (
                <li key={step} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <ArrowRight className="h-3 w-3 shrink-0 text-blue-600" />
                  <span className="font-medium text-slate-800">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0a2240]">
              <Globe className="h-4 w-4 text-emerald-600" />
              Supported Languages
            </div>
            <div className="mt-3 space-y-2 text-xs text-slate-600">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">English (en-IN)</div>
                <p className="mt-0.5 italic">“When is the next bus from Vijayawada to Guntur?”</p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">Telugu — తెలుగు (te-IN)</div>
                <p className="mt-0.5 italic">“విజయవాడ నుండి గుంటూరుకు తదుపరి బస్సు ఎప్పుడు ఉంది?”</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="font-bold text-slate-900">Zero Fabricated Timings</div>
                <p>The assistant never guesses schedules or live coordinates. Every response comes from backend tools.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <div>
                <div className="font-bold text-slate-900">Dual Engine Reliability</div>
                <p>Uses OpenAI tool-calling when <code className="rounded bg-slate-100 px-1">OPENAI_API_KEY</code> is set, and transparently runs a grounded NLU fallback otherwise.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <div>
                <div className="font-bold text-slate-900">Browser Voice Tip</div>
                <p>Chrome and Edge offer the best English (<code className="rounded bg-slate-100 px-1">en-IN</code>) and Telugu (<code className="rounded bg-slate-100 px-1">te-IN</code>) speech recognition &amp; voice synthesis.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
