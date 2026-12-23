import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FormFieldProps = React.ComponentProps<"input"> & {
  label: string;
  hint?: string;
};

/** A labelled text input with phone-friendly size (16px text, so iOS does not zoom). */
export function FormField({ label, hint, id, className, ...props }: FormFieldProps) {
  const inputId = id ?? props.name;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId} className="text-sm">
        {label}
      </Label>
      <Input id={inputId} className={cn("h-12 rounded-xl bg-card px-3.5 text-base", className)} {...props} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
      {message}
    </p>
  );
}
