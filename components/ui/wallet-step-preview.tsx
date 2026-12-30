import { useTranslations } from "@/lib/use-translations";
import { ArrowRightIcon } from "lucide-react";
import { Skeleton } from "./skeleton";
import { WrapInfo } from "./wrap-info";

export function WalletStepPreview({ wrap, needsApproval, approvalError, action }: {
  wrap?: { native: string; wrapped: string };
  needsApproval?: boolean;
  approvalError?: boolean;
  action: "Swap" | "Sign order";
}) {
  const t = useTranslations();
  if (needsApproval === undefined) {
    if (approvalError) return <p className="text-center text-xs text-muted-foreground">
      {t("An unlimited token approval may be required.")}
    </p>;
    return <Skeleton className="mx-auto h-4 w-40" role="status" aria-label={t("Checking token allowance…")} />;
  }
  if (!wrap && !needsApproval) return null;

  const steps = [
    ...(wrap ? [t("wrapAction", { symbol: wrap.native })] : []),
    ...(needsApproval ? [t("Approve")] : []),
    t(action),
  ];

  return <div className="space-y-1 text-center text-xs">
    <ol aria-label="Wallet steps" className="flex flex-wrap items-center justify-center gap-2 font-medium">
      {steps.map((step, index) => <li key={step} className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
        {index > 0 && <ArrowRightIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />}
        {step}
        {index === 0 && wrap && <WrapInfo {...wrap} />}
      </li>)}
    </ol>
    <p className="text-muted-foreground">
      {t("{count} wallet confirmations expected", { count: steps.length })}
      {needsApproval && <span className="block">{t("This approval allows unlimited spending of this token, including for future orders.")}</span>}
    </p>
  </div>;
}
