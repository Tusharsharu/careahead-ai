import { AlertTriangle, CheckCircle2, Siren } from "lucide-react";
import type { Level } from "@/lib/api";

// How each green / yellow / red result looks. Shared by the chat result and the past-check screen.
export const LEVEL_STYLE: Record<
  Level,
  { title: string; icon: typeof Siren; card: string; iconColor: string; dot: string; label: string }
> = {
  green: {
    title: "Low concern",
    icon: CheckCircle2,
    card: "bg-emerald-50 ring-emerald-200",
    iconColor: "text-emerald-600",
    dot: "bg-emerald-500",
    label: "Green",
  },
  yellow: {
    title: "Talk to a doctor soon",
    icon: AlertTriangle,
    card: "bg-amber-50 ring-amber-200",
    iconColor: "text-amber-600",
    dot: "bg-amber-500",
    label: "Yellow",
  },
  red: {
    title: "This could be an emergency",
    icon: Siren,
    card: "bg-red-50 ring-red-300",
    iconColor: "text-red-600",
    dot: "bg-red-500",
    label: "Red",
  },
};
