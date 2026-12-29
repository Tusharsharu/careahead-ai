"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircleHeart, Phone, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { ScreenHeader } from "@/components/screen-header";
import { BandCard } from "@/components/band-card";
import { FollowUpBanner } from "@/components/follow-up-banner";
import { LastCheckCard } from "@/components/last-check-card";
import { WeatherCard } from "@/components/weather-card";
import { DemoTag, RowLink, Section } from "@/components/ui-kit";

/** Today's date, worked out in the browser after the page opens (not when the page is built). */
function useToday() {
  const [today, setToday] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }));
  }, []);
  return today;
}

export default function HomePage() {
  const { me } = useAuth();
  const name = me?.name ?? "";
  const today = useToday();

  return (
    <>
      <ScreenHeader
        eyebrow={today || "\u00a0"}
        title={name ? `Hi, ${name}` : "Welcome"}
        end={
          name && (
            <Link
              href="/profile"
              aria-label="Profile"
              className="flex size-11 items-center justify-center rounded-full bg-accent text-base font-semibold text-primary"
            >
              {name.charAt(0).toUpperCase()}
            </Link>
          )
        }
      />

      <div className="space-y-6 px-5 pb-4">
        {/* Main action */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-teal-700 p-5 text-primary-foreground shadow-lg shadow-primary/20">
          <span aria-hidden className="absolute -top-10 -right-10 size-36 rounded-full bg-white/10" />
          <span aria-hidden className="absolute -right-4 -bottom-12 size-28 rounded-full bg-white/5" />
          <MessageCircleHeart className="relative size-8 opacity-90" aria-hidden />
          <h2 className="relative mt-3 text-xl font-semibold">How are you feeling today?</h2>
          <p className="relative mt-1 text-sm text-primary-foreground/85">
            Tell CareAhead in English, Hindi or Hinglish. You&apos;ll get a clear next step.
          </p>
          <Link
            href="/chat"
            className="relative mt-4 flex min-h-12 items-center justify-center rounded-full bg-white text-[0.95rem] font-semibold text-primary transition-transform active:scale-[0.98]"
          >
            Ask CareAhead
          </Link>
        </div>

        <FollowUpBanner />

        <WeatherCard />

        <Section title="Your health">
          <LastCheckCard />
          <BandCard />
          <RowLink
            href="/doctor"
            icon={Stethoscope}
            title="Doctor review"
            detail="Get your check reviewed, then refill medicine"
            end={<DemoTag />}
          />
        </Section>

        {/* Fixed safety notice: real, not placeholder content */}
        <a
          href="tel:112"
          className="flex min-h-14 items-center gap-3 rounded-2xl bg-red-50 px-4 text-sm ring-1 ring-red-100 active:scale-[0.98]"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
            <Phone className="size-4" aria-hidden />
          </span>
          <span className="flex-1 text-red-900">
            <span className="block font-semibold">Emergency? Call 112</span>
            <span className="text-red-800/80">CareAhead is not an emergency service.</span>
          </span>
        </a>
      </div>
    </>
  );
}
