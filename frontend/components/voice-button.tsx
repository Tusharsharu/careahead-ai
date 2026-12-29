"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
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

export type VoiceStatus = { listening: boolean; language: string; error: string | null };

const LANGUAGES = [
  { code: "en-IN", short: "EN", name: "English" },
  { code: "hi-IN", short: "हि", name: "Hindi" },
];

/**
 * Mic button for the chat box: what you say is added to the text box, and you still press send.
 * Hidden when the browser has no speech input (the phone keyboard's mic still works then).
 */
export function VoiceButton({
  onText,
  onStatus,
  disabled,
}: {
  onText: (text: string) => void;
  onStatus: (status: VoiceStatus) => void;
  disabled?: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [langIndex, setLangIndex] = useState(0);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const language = LANGUAGES[langIndex];

  useEffect(() => {
    // Browsers allow the microphone only on HTTPS (or localhost).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getRecognition() !== null && window.isSecureContext);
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
    r.lang = language.code;
    r.interimResults = false;
    r.continuous = false;
    let failed: string | null = null;
    r.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(" ")
        .trim();
      if (text) onText(text);
    };
    r.onerror = (event) => {
      failed =
        event.error === "not-allowed"
          ? "Microphone permission was not given."
          : "Could not hear that. Please try again, or type instead.";
    };
    r.onend = () => {
      setListening(false);
      onStatus({ listening: false, language: language.name, error: failed });
    };
    recognition.current = r;
    setListening(true);
    onStatus({ listening: true, language: language.name, error: null });
    r.start();
  }

  if (!supported) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setLangIndex((i) => (i + 1) % LANGUAGES.length)}
        disabled={listening || disabled}
        aria-label={`Speaking language: ${language.name}. Tap to change.`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-muted-foreground active:scale-95 disabled:opacity-50"
      >
        {language.short}
      </button>
      <button
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={listening ? "Stop listening" : `Speak in ${language.name}`}
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full transition-colors active:scale-95 disabled:opacity-50",
          listening ? "animate-pulse bg-red-500 text-white" : "text-muted-foreground",
        )}
      >
        {listening ? <Square className="size-4 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
      </button>
    </>
  );
}
