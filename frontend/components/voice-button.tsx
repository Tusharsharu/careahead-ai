"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";

// The browser's built-in speech recognition. Not in TypeScript's types yet, so we describe the part we use.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionClass = new () => Recognition;

function getRecognition(): RecognitionClass | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिंदी" },
];

/** Mic button: what you say is added to the text box. You still check it and press "Check". */
export function VoiceButton({ onText }: { onText: (text: string) => void }) {
  const [support, setSupport] = useState<"unknown" | "yes" | "no-https" | "no">("unknown");
  const [lang, setLang] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => {
    // Browsers allow the microphone only on HTTPS (or localhost).
    const value = !getRecognition() ? "no" : !window.isSecureContext ? "no-https" : "yes";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupport(value);
    return () => recognition.current?.stop();
  }, []);

  function toggle() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Recognition = getRecognition();
    if (!Recognition) return;
    const r = new Recognition();
    r.lang = lang;
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(" ")
        .trim();
      if (text) onText(text);
    };
    r.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone permission was not given."
          : "Could not hear that. Please try again, or type instead."
      );
    };
    r.onend = () => setListening(false);
    recognition.current = r;
    setError(null);
    setListening(true);
    r.start();
  }

  if (support === "unknown") return null;
  if (support !== "yes") {
    return (
      <p className="text-xs text-muted-foreground">
        {support === "no-https"
          ? "Voice input needs a secure (HTTPS) link. For now, use the mic on your phone's keyboard."
          : "Voice input is not available in this browser. You can use the mic on your phone's keyboard."}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={listening}
          aria-label={listening ? "Stop listening" : "Speak instead of typing"}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-medium transition-colors active:scale-95",
            listening && "border-red-300 bg-red-50 text-red-700"
          )}
        >
          {listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
          {listening ? "Listening… tap to stop" : "Speak"}
        </button>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => setLang(l.code)}
            disabled={listening}
            aria-pressed={lang === l.code}
            className={cn(
              "min-h-11 rounded-xl border px-3 text-sm",
              lang === l.code && "border-primary bg-accent font-medium text-primary"
            )}
          >
            {l.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Your voice is turned into text by your browser&apos;s speech service. Check the text before you send it.
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
