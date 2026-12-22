import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function ComingSoon({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center px-8 pt-20 text-center">
      <span className="mb-5 flex size-20 items-center justify-center rounded-3xl bg-accent text-primary">
        <Icon className="size-9" aria-hidden />
      </span>
      <Badge variant="secondary">Coming soon</Badge>
      <p className="mt-3 max-w-xs text-muted-foreground">{text}</p>
    </div>
  );
}
