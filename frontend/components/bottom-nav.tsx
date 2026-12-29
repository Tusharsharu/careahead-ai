"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, House, MessageCircleHeart, UserRound } from "lucide-react";
import { CONSENT_PATH, PUBLIC_PATHS } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/", label: "Home", icon: House },
  { href: "/chat", label: "Ask", icon: MessageCircleHeart },
  { href: "/check-ins", label: "Check-ins", icon: CalendarCheck },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function BottomNav() {
  const pathname = usePathname();

  // No tabs on the sign-in and consent screens.
  if (PUBLIC_PATHS.includes(pathname) || pathname === CONSENT_PATH) return null;

  return (
    <>
      {/* Spacer so the last card is not hidden behind the fixed tab bar */}
      <div aria-hidden className="h-[calc(5rem+env(safe-area-inset-bottom))]" />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px] border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="grid grid-cols-4">
          {TABS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors active:scale-95",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                      active && "bg-accent",
                    )}
                  >
                    <Icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
