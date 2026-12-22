import type { Metadata } from "next";
import { CalendarCheck } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { ScreenHeader } from "@/components/screen-header";

export const metadata: Metadata = { title: "Check-ins" };

export default function CheckInsPage() {
  return (
    <>
      <ScreenHeader title="Check-ins" />
      <ComingSoon
        icon={CalendarCheck}
        text="Here you will see your follow-ups and record how you are recovering."
      />
    </>
  );
}
