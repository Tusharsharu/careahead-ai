import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { ScreenHeader } from "@/components/screen-header";

export const metadata: Metadata = { title: "Chat" };

export default function ChatPage() {
  return (
    <>
      <ScreenHeader title="Chat" />
      <ComingSoon
        icon={MessageCircle}
        text="Here you will describe how you feel, and get a clear next step."
      />
    </>
  );
}
