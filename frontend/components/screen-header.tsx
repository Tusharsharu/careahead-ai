// Top bar for each screen. Pads below the notch / status bar.
export function ScreenHeader({
  title,
  subtitle,
  eyebrow,
  end,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string; // small line above the title, such as today's date
  end?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 bg-background/90 px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-4 backdrop-blur-md">
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="mb-0.5 text-sm text-muted-foreground">{eyebrow}</p>}
        <h1 className="truncate text-[1.7rem] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {end}
    </header>
  );
}
