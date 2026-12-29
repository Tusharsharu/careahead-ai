// Small building blocks shared by every screen, so spacing and sizes stay the same.
//
// Spacing rules used across the app:
//   page sides 20px (px-5) · between sections 24px (space-y-6) · inside a section 12px (space-y-3)
//   card padding 16px (p-4) · rows at least 64px tall (easy to tap)
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A titled group of cards. */
export function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[0.8rem] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A plain white card. */
export function Tile({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-2xl bg-card p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06]", className)}
      {...props}
    />
  );
}

/** A round-cornered square holding an icon. */
export function IconBubble({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary", className)}
    >
      <Icon className="size-5" />
    </span>
  );
}

/** A tappable row: icon, title, a line of detail, and an arrow. */
export function RowLink({
  href,
  icon,
  iconClassName,
  title,
  detail,
  end,
  className,
}: {
  href: string;
  icon: LucideIcon;
  iconClassName?: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  end?: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-16 items-center gap-3 rounded-2xl bg-card px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] transition-transform active:scale-[0.98]",
        className,
      )}
    >
      <IconBubble icon={icon} className={iconClassName} />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.95rem] font-medium">{title}</span>
        {detail && <span className="block truncate text-sm text-muted-foreground">{detail}</span>}
      </span>
      {end}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** The small grey "Demo" tag. Every demo feature shows one. */
export function DemoTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-full bg-slate-100 px-2 text-[0.7rem] font-semibold tracking-wide text-slate-600 uppercase",
        className,
      )}
    >
      Demo
    </span>
  );
}
