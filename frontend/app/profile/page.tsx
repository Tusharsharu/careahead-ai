import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { ScreenHeader } from "@/components/screen-header";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <ScreenHeader title="Profile" />
      <ComingSoon
        icon={UserRound}
        text="Here you will review and edit your health profile: allergies, conditions and medicines."
      />
    </>
  );
}
