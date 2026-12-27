import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "../../hooks/useSafeTranslation";
import { DepositModal } from "../DepositModal";
import { WithdrawModal } from "../WithdrawModal";

export function PortfolioHeader({ readOnly }: { readOnly: boolean }) {
  const { t } = useTranslation();

  return (
    <div
      className="mb-5 flex flex-col justify-between gap-3 border-b border-edge/80 pb-4 sm:mb-6 md:flex-row md:items-center"
      data-testid="page-header"
    >
      <h1 className="min-w-0 truncate text-[22px] font-semibold leading-6 text-content" data-testid="page-title">
        {t("Portfolio")}
      </h1>
      {!readOnly && <PortfolioActions />}
    </div>
  );
}

function PortfolioActions() {
  const { t } = useTranslation();

  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end">
      <WithdrawModal
        trigger={
          <Button size="sm" variant="outline" className="w-full sm:w-auto">
            <ArrowUpFromLine size={14} />
            {t("Withdraw")}</Button>
        }
      />
      <DepositModal
        trigger={
          <Button size="sm" className="w-full sm:w-auto">
            <ArrowDownToLine size={14} />
            {t("Deposit")}</Button>
        }
      />
    </div>
  );
}
