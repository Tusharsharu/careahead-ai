"use client";

import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { ScreenHeader } from "@/components/screen-header";
import { SystemStatus } from "@/components/system-status";
import { BandCard } from "@/components/band-card";
import { LastCheckCard } from "@/components/last-check-card";
import { WeatherCard } from "@/components/weather-card";

export default function HomePage() {
  const { me } = useAuth();

  return (
    <>
      <ScreenHeader
        title={me ? `Hi, ${me.name}` : "Welcome to CareAhead"}
        subtitle="Your personal health companion"
      />

      <div className="space-y-4 px-5 pt-2">
        {/* Main action */}
        <Card className="bg-primary text-primary-foreground ring-0">
          <CardHeader>
            <CardTitle className="text-lg">How are you feeling today?</CardTitle>
            <CardDescription className="text-primary-foreground/85">
              Describe what you are feeling in English, Hindi or Hinglish.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/chat"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-background font-medium text-primary transition-transform active:scale-[0.98]"
            >
              <MessageCircle className="size-5" aria-hidden />
              Start a check-in
            </Link>
          </CardContent>
        </Card>

        {/* Fixed safety notice: this is real, not placeholder content */}
        <Card size="sm">
          <CardContent className="flex items-start gap-3 text-sm">
            <Phone className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
            <p>
              CareAhead is not an emergency service. In an emergency in India, call{" "}
              <a href="tel:112" className="font-semibold text-destructive underline">
                112
              </a>
              .
            </p>
          </CardContent>
        </Card>

        <LastCheckCard />
        <WeatherCard />
        <BandCard />

        <SystemStatus />
      </div>
    </>
  );
}
