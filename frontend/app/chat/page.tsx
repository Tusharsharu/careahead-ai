"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, Phone, RotateCcw, SendHorizontal, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { AppLogo } from "@/components/app-logo";
import { DemoTag } from "@/components/ui-kit";
import { VoiceButton, type VoiceStatus } from "@/components/voice-button";
import {
  api,
  ApiError,
  formatTime,
  runCheck,
  type Answer,
  type CheckResponse,
  type CheckResult,
  type Review,
} from "@/lib/api";
import { LEVEL_STYLE } from "@/lib/levels";
import { cn } from "@/lib/utils";

type Stage = "write" | "questions" | "result";
type Question = CheckResponse["questions"][number];

const ANSWER_LABELS: Record<Answer, string> = { yes: "Yes", no: "No", not_sure: "Not sure" };

// Tapping one fills the box. Nothing is sent until the user presses send.
const SUGGESTIONS = ["Mild cough since 2 days", "Kal se sir dard hai", "Feeling very tired lately", "Fever and body ache"];

export default function ChatPage() {
  const { me, refresh } = useAuth();
  const [stage, setStage] = useState<Stage>("write");
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState(""); // the message that was sent
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceStatus | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  // Keep the newest message in view, like a messaging app.
  // A result can be long, so for it we show its start instead of its end.
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    else if (message) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [message, questions, answers, result, loading, error]);

  async function send(text: string, withAnswers?: Record<string, Answer>) {
    setLoading(true);
    setError(null);
    try {
      const response = await runCheck(text, withAnswers);
      if (response.status === "questions") {
        setQuestions(response.questions);
        setStage("questions");
      } else {
        setResult(response.result);
        setStage("result");
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return refresh();
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function submit() {
    const text = draft.trim();
    if (!text || loading || message) return;
    setMessage(text);
    setDraft("");
    resizeBox(boxRef.current, true);
    send(text);
  }

  function answer(id: string, value: Answer) {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    // When every safety question has an answer, check again with the answers.
    if (questions.every((q) => next[q.id])) send(message, next);
  }

  function startOver() {
    setStage("write");
    setDraft("");
    setMessage("");
    setQuestions([]);
    setAnswers({});
    setResult(null);
    setError(null);
    window.scrollTo({ top: 0 });
  }

  // Show the safety questions one at a time, up to the first one without an answer.
  const firstOpen = questions.findIndex((q) => !answers[q.id]);
  const shownQuestions = firstOpen === -1 ? questions : questions.slice(0, firstOpen + 1);
  const openQuestion = stage === "questions" && firstOpen !== -1 && !loading ? questions[firstOpen] : null;

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-background/90 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 backdrop-blur-md">
        <AppLogo className="size-10" />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg leading-tight font-semibold">Ask CareAhead</h1>
          <p className="text-xs text-muted-foreground">Health assistant · not a doctor</p>
        </div>
        {message && (
          <button
            type="button"
            onClick={startOver}
            className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-primary active:scale-95"
          >
            <RotateCcw className="size-4" aria-hidden />
            New
          </button>
        )}
      </header>

      <div className="space-y-3 px-4 pt-4 pb-28" aria-live="polite">
        <p className="mx-auto w-fit max-w-[90%] rounded-xl bg-amber-50 px-3 py-1.5 text-center text-xs text-amber-900 ring-1 ring-amber-100">
          CareAhead does not diagnose. In an emergency, call{" "}
          <a href="tel:112" className="font-semibold underline">
            112
          </a>
          .
        </p>

        <BotBubble>
          Hi{me?.name ? ` ${me.name}` : ""}! How are you feeling today? Type or speak in English, Hindi or Hinglish.
        </BotBubble>

        {!message && (
          <div className="flex flex-wrap gap-2 pl-1">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setDraft(s);
                  boxRef.current?.focus();
                }}
                className="min-h-10 rounded-full bg-card px-3.5 text-sm text-primary ring-1 ring-primary/25 active:scale-95"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {message && <UserBubble>{message}</UserBubble>}

        {shownQuestions.length > 0 && (
          <BotBubble>Got it. First, a few quick safety questions.</BotBubble>
        )}
        {shownQuestions.map((q) => (
          <div key={q.id} className="space-y-3">
            <BotBubble>{q.text}</BotBubble>
            {answers[q.id] && <UserBubble>{ANSWER_LABELS[answers[q.id]]}</UserBubble>}
          </div>
        ))}

        {loading && <TypingBubble />}

        {stage === "result" && result && (
          <div ref={resultRef} className="scroll-mt-24 space-y-3">
            <ResultMessages result={result} />
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center gap-2 py-2">
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-center text-sm text-red-700">
              {error}
            </p>
            <button
              type="button"
              onClick={() => send(message, stage === "questions" ? answers : undefined)}
              className="min-h-10 rounded-full px-4 text-sm font-semibold text-primary"
            >
              Try again
            </button>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* The bottom bar: type box, safety answers, or "new check", above the tab bar */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-[430px] border-t border-black/5 bg-background/95 px-3 py-2.5 backdrop-blur-md">
        {voice?.listening && (
          <p className="mb-2 text-center text-xs text-red-600">
            Listening in {voice.language}… tap ■ to stop. Check the text before you send it.
          </p>
        )}
        {voice?.error && !voice.listening && <p className="mb-2 text-center text-xs text-red-600">{voice.error}</p>}

        {openQuestion ? (
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(ANSWER_LABELS) as Answer[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => answer(openQuestion.id, value)}
                className="min-h-12 rounded-full bg-card text-[0.95rem] font-semibold text-primary ring-1 ring-primary/30 active:scale-95 active:bg-accent"
              >
                {ANSWER_LABELS[value]}
              </button>
            ))}
          </div>
        ) : stage === "result" ? (
          <button
            type="button"
            onClick={startOver}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[0.95rem] font-semibold text-primary-foreground active:scale-[0.98]"
          >
            <RotateCcw className="size-4" aria-hidden />
            Start a new check
          </button>
        ) : (
          <div className="flex items-end gap-1.5">
            <div className="flex min-h-12 flex-1 items-end rounded-3xl bg-card pl-4 ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-primary/40">
              <textarea
                ref={boxRef}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  resizeBox(e.target);
                }}
                onKeyDown={(e) => {
                  // Enter sends on a laptop keyboard; on phones Enter adds a new line.
                  if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                    e.preventDefault();
                    submit();
                  }
                }}
                disabled={Boolean(message)}
                maxLength={2000}
                rows={1}
                aria-label="Describe how you feel"
                placeholder={message ? "Please wait…" : "Describe how you feel…"}
                className="max-h-32 min-h-12 flex-1 resize-none bg-transparent py-3 text-base outline-none placeholder:text-muted-foreground disabled:opacity-60"
              />
              <VoiceButton
                disabled={Boolean(message)}
                onStatus={setVoice}
                onText={(text) => setDraft((d) => (d.trim() ? `${d.trim()} ${text}` : text).slice(0, 2000))}
              />
            </div>
            <button
              type="button"
              onClick={submit}
              disabled={!draft.trim() || Boolean(message)}
              aria-label="Send"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-90 disabled:opacity-40"
            >
              <SendHorizontal className="size-5" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** Grow the type box with its text, up to about five lines. */
function resizeBox(box: HTMLTextAreaElement | null, reset = false) {
  if (!box) return;
  box.style.height = "auto";
  if (!reset) box.style.height = `${Math.min(box.scrollHeight, 128)}px`;
}

function BotBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-start">
      <div className="bubble-in max-w-[85%] rounded-2xl rounded-tl-md bg-card px-4 py-2.5 text-[0.95rem] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ring-1 ring-black/[0.06]">
        {children}
      </div>
    </div>
  );
}

function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="bubble-in max-w-[85%] rounded-2xl rounded-tr-md bg-primary px-4 py-2.5 text-[0.95rem] leading-relaxed whitespace-pre-wrap text-primary-foreground">
        {children}
      </p>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex justify-start" role="status" aria-label="CareAhead is typing">
      <div className="flex gap-1 rounded-2xl rounded-tl-md bg-card px-4 py-4 ring-1 ring-black/[0.06]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="splash-dot size-2 rounded-full bg-muted-foreground"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

/** The AI reply (when there is one), then the result set by the safety rules. */
function ResultMessages({ result }: { result: CheckResult }) {
  const style = LEVEL_STYLE[result.level];
  const Icon = style.icon;
  const showHelpline = result.next_step.includes("14416");

  return (
    <>
      {result.reply && (
        <BotBubble>
          <p className="whitespace-pre-wrap">{result.reply}</p>
          {result.reply_source === "demo" && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <DemoTag />
              Demo reply from fixed templates, not a real AI.
            </p>
          )}
        </BotBubble>
      )}

      <div className={cn("bubble-in w-[92%] space-y-3 rounded-2xl rounded-tl-md p-4 ring-1", style.card)}>
        <div className="flex items-center gap-2">
          <Icon className={cn("size-6 shrink-0", style.iconColor)} aria-hidden />
          <h2 className="text-lg leading-tight font-semibold">{style.title}</h2>
        </div>
        <p className="text-[0.95rem] leading-relaxed">{result.next_step}</p>

        {result.level === "red" && (
          <a
            href="tel:112"
            className="flex min-h-14 items-center justify-center gap-2 rounded-full bg-red-600 text-lg font-semibold text-white active:scale-[0.98]"
          >
            <Phone className="size-5" aria-hidden />
            Call 112
          </a>
        )}
        {showHelpline && (
          <a
            href="tel:14416"
            className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-white font-semibold text-red-700 ring-1 ring-red-300 active:scale-[0.98]"
          >
            <Phone className="size-5" aria-hidden />
            Call Tele-MANAS 14416
          </a>
        )}

        {result.symptoms.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {result.symptoms.map((s) => (
              <span key={s} className="rounded-full bg-white/80 px-2.5 py-1 text-xs ring-1 ring-black/5">
                {s}
              </span>
            ))}
          </div>
        )}
        {result.level === "yellow" && <YellowNextSteps result={result} />}
        <p className="text-xs text-muted-foreground">
          Not a diagnosis. The level is set by fixed safety rules, not by the AI.
        </p>
      </div>
    </>
  );
}

/** Yellow only: when we will ask again, and a demo doctor review. Never shown for red. */
function YellowNextSteps({ result }: { result: CheckResult }) {
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askDoctor() {
    setBusy(true);
    setError(null);
    try {
      setReview(await api<Review>("/doctor/reviews", { method: "POST", body: { check_in_id: result.check_in_id } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the request.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3 border-t border-amber-200 pt-3">
      {result.follow_up_due_at && (
        <p className="flex items-start gap-2 text-sm">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          We&apos;ll ask how you feel on {formatTime(result.follow_up_due_at)}. Find it in Check-ins.
        </p>
      )}
      {review ? (
        <Link
          href="/doctor"
          className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-white text-sm font-medium ring-1 ring-black/10"
        >
          <Stethoscope className="size-4" aria-hidden />
          Review requested · see status
          <DemoTag />
        </Link>
      ) : (
        <button
          type="button"
          onClick={askDoctor}
          disabled={busy}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-medium ring-1 ring-black/10 active:scale-[0.98] disabled:opacity-60"
        >
          <Stethoscope className="size-4" aria-hidden />
          {busy ? "Sending…" : "Ask a doctor to review"}
          <DemoTag />
        </button>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
