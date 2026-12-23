import Image from "next/image";
import { cn } from "@/lib/utils";

export function AppLogo({ className }: { className?: string }) {
  return (
    <Image
      src="/icons/icon-192.png"
      alt=""
      width={96}
      height={96}
      priority
      className={cn("rounded-[22%]", className)}
    />
  );
}
