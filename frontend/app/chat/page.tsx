"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, Phone, RotateCcw, Send, Siren, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { VoiceButton } from "@/components/voice-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  api,
  ApiError,
  formatTime,
  runCheck,
  type Answer,
  type CheckResponse,
  type CheckResult,
  type Level,
  type Review,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Stage = "write" | "questions" | "result";
type Question = CheckResponse["questions"][number];

const ANSWER_LABELS: { value: Answer; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "not_sure", label: "Not sure" },
];

export default function ChatPage() {
  const { refresh } = useAuth();
  const [stage, setStage] = useState<Stage>("write");
  const [message, setMessage] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(withAnswers?: Record<string, Answer>) {
    setLoading(true);
    setError(null);
    try {
      const response = await runCheck(message.trim(), withAnswers);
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

  function startOver() {
    setStage("write");
    setMessage("");
    setQuestions([]);
    setAnswers({});
    setResult(null);
    setError(null);
  }

  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id]);

  return (
    <>
      <ScreenHeader title="Chat" subtitle="Tell us how you feel. English, Hindi or Hinglish." />

      <div className="space-y-4 px-5 pt-2">
        {stage === "write" ? (
          <Card>
            <CardContent className="space-y-3">
              <label htmlFor="message" className="text-sm font-medium">
                How are you feeling?
              </label>
              <textarea
                id="message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={2000}
                rows={5}
                placeholder="For example: mild cough since two days, or: kal se sir dard hai"
                className="w-full resize-none rounded-xl border bg-background p-3.5 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              <VoiceButton onText={(text) => setMessage((m) => (m.trim() ? `${m.trim()} ${text}` : text).slice(0, 2000))} />
              <Button
                className="h-12 w-full rounded-xl text-base"
                disabled={loading || message.trim() === ""}
                onClick={() => send()}
              >
                {loading ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
                Check
              </Button>
            </CardContent>
          </Card>
        ) : (
          <UserBubble text={message} />
        )}

        {stage === "questions" && (
          <Card>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                A few quick safety questions. Please answer each one.
              </p>
              {questions.map((q) => (
                <fieldset key={q.id} className="space-y-2">
                  <legend className="mb-2 font-medium">{q.text}</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {ANSWER_LABELS.map(({ value, label }) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={answers[q.id] === value}
                        onClick={() => setAnswers((a) => ({ ...a, [q.id]: value }))}
                        className={cn(
                          "min-h-11 rounded-xl border text-sm font-medium transition-colors active:scale-95",
                          answers[q.id] === value
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              <Button
                className="h-12 w-full rounded-xl text-base"
                disabled={loading || !allAnswered}
                onClick={() => send(answers)}
              >
                {loading && <Loader2 className="size-5 animate-spin" />}
                {loading ? "Thinking…" : "See result"}
              </Button>
            </CardContent>
          </Card>
        )}

        {stage === "result" && result && <ResultView result={result} />}

        {error && <FormError message={error} />}

        {stage !== "write" && (
          <Button variant="outline" className="h-12 w-full rounded-xl text-base" onClick={startOver}>
            <RotateCcw className="size-5" />
            Start a new check
          </Button>
        )}

        <p className="pb-2 text-center text-xs text-muted-foreground">
          CareAhead is not a doctor and does not diagnose. In an emergency, call 112.
        </p>
      </div>
    </>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-3 whitespace-pre-wrap text-primary-foreground">
        {text}
      </p>
    </div>
  );
}

const LEVEL_STYLE: Record<Level, { title: string; icon: typeof Siren; card: string; iconColor: string }> = {
  green: {
    title: "Low concern",
    icon: CheckCircle2,
    card: "bg-emerald-50 ring-emerald-200",
    iconColor: "text-emerald-600",
  },
  yellow: {
    title: "Talk to a doctor soon",
    icon: AlertTriangle,
    card: "bg-amber-50 ring-amber-200",
    iconColor: "text-amber-600",
  },
  red: {
    title: "This could be an emergency",
    icon: Siren,
    card: "bg-red-50 ring-red-300",
    iconColor: "text-red-600",
  },
};

function ResultView({ result }: { result: CheckResult }) {
  const style = LEVEL_STYLE[result.level];
  const Icon = style.icon;
  const showHelpline = result.next_step.includes("14416");

  return (
    <div className="space-y-4">
      {result.reply && (
        <div className="flex justify-start">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-card px-4 py-3 ring-1 ring-foreground/10">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-primary">
              {result.reply_source ? "CareAhead AI" : "CareAhead"}
              {result.reply_source === "demo" && <Badge variant="secondary">Demo</Badge>}
            </p>
            <p className="whitespace-pre-wrap">{result.reply}</p>
            {result.reply_source === "demo" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Demo reply: made from fixed templates, not by a real AI.
              </p>
            )}
          </div>
        </div>
      )}

      <Card className={cn("ring-1", style.card)}>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Icon className={cn("size-6", style.iconColor)} aria-hidden />
            <h2 className="text-lg font-semibold">{style.title}</h2>
          </div>
          <p>{result.next_step}</p>

          {result.level === "red" && (
            <a
              href="tel:112"
              className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-red-600 text-lg font-semibold text-white active:scale-[0.98]"
            >
              <Phone className="size-5" aria-hidden />
              Call 112
            </a>
          )}
          {showHelpline && (
            <a
              href="tel:14416"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-red-300 bg-background font-semibold text-red-700 active:scale-[0.98]"
            >
              <Phone className="size-5" aria-hidden />
              Call Tele-MANAS 14416
            </a>
          )}

          {result.symptoms.length > 0 && (
            <p className="text-sm text-muted-foreground">Noted: {result.symptoms.join(", ")}</p>
          )}
          {result.level === "yellow" && <YellowNextSteps result={result} />}
          <p className="text-xs text-muted-foreground">
            This is not a diagnosis. The level is set by fixed safety rules, not by the AI.
          </p>
        </CardContent>
      </Card>
    </div>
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
          We will ask how you feel on {formatTime(result.follow_up_due_at)}. You will find it in Check-ins.
        </p>
      )}
      {review ? (
        <Link
          href="/doctor"
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl border bg-background text-sm font-medium"
        >
          <Stethoscope className="size-4" aria-hidden />
          Review requested (Demo): see status
        </Link>
      ) : (
        <Button variant="outline" onClick={askDoctor} disabled={busy} className="h-11 w-full rounded-xl bg-background">
          <Stethoscope className="size-4" />
          {busy ? "Sending…" : "Ask a doctor to review (Demo)"}
        </Button>
      )}
      <FormError message={error} />
    </div>
  );
}
