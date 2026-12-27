import { cn } from "@/lib/cn";

interface SeparatorProps {
  className?: string;
}

export function Separator({ className }: SeparatorProps) {
  return <div className={cn("border-t border-border", className)} />;
}
