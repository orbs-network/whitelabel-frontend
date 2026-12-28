import { LockKeyhole } from "lucide-react";
import { useActivationMessage } from "../hooks/useActivationMessage";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { cn } from "@/features/perps/lib/utils";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export const disabledTradingStyle = "border disabled:border-edge disabled:bg-hover disabled:text-content-secondary disabled:opacity-100";

export function PendingTradingButton({ className, variant, reportedCreator }: Pick<ButtonProps, "className" | "variant"> & { reportedCreator?: string }) {
  const { t } = useTranslation();
  const { title, description } = useActivationMessage(reportedCreator);

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className={cn("inline-flex cursor-not-allowed rounded-lg", className)}>
            <Button type="button" disabled variant={variant} className={cn("w-full py-2", disabledTradingStyle)}>
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              {t("Enable Trading")}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <span className="block font-medium">{title}</span>
          {description}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
