"use client";

import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { useTranslations } from "@/lib/use-translations";

interface TooltipLabelProps {
  ariaLabel?: string;
  children: ReactNode;
  tooltip: string;
  className?: string;
  showUnderline?: boolean;
  side?: "top" | "bottom" | "left" | "right";
}

/**
 * Text with a dotted bottom border that shows a tooltip on hover.
 * Use anywhere a label needs a hover explanation.
 */
export function TooltipLabel({
  ariaLabel,
  children,
  tooltip,
  className,
  showUnderline = true,
  side = "top",
}: TooltipLabelProps) {
  const t = useTranslations();

  const triggerStyle = showUnderline
    ? {
        backgroundImage:
          "linear-gradient(to right, currentColor 2px, transparent 2px)",
        backgroundPosition: "bottom",
        backgroundRepeat: "repeat-x",
        backgroundSize: "4px 1px",
      }
    : undefined;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          {ariaLabel ? (
            <Button unstyled
              aria-label={t(ariaLabel)}
              className={cn(
                "w-fit cursor-help appearance-none border-0 bg-transparent p-0 [font:inherit]",
                className,
              )}
              style={triggerStyle}
              type="button"
            >
              {children}
            </Button>
          ) : (
            <span
              className={cn("w-fit cursor-default", className)}
              style={triggerStyle}
            >
              {children}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side={side}>{t(tooltip)}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
