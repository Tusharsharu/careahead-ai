// Top bar for each screen. Pads below the notch / status bar.
export function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-30 bg-background/95 px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-3 backdrop-blur">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
    </header>
  );
}
