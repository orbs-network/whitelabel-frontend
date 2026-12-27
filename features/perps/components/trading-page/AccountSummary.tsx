import { formatPnL, formatNumber } from "../../utils/formatting";
import { FormatNumber } from "../format-number";
import { DataRow, DataRowContainer } from "../DataRow";
import { useLiveAccountRisk } from "@/features/perps/hooks/useLiveAccountRisk";
import {
  useHedgerAccounting,
  useIsHedgerAddress,
} from "@/features/perps/hooks/useHedgerAccounting";
import { usePortfolioAddress } from "@/features/perps/hooks/usePortfolioAddress";
import { parsePortfolioAmount } from "@/features/perps/lib/portfolio";
import { HIDDEN_PNL_TEXT } from "@/features/perps/lib/pnlPrivacy";
import { useUserPreferencesStore } from "@/features/perps/stores/userPreferencesStore";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { ADJUSTMENT_UNPRICED_MESSAGE } from "@/features/perps/lib/symbolAdjustment";

function WalletBalance({
  balance,
  isLoading = false,
  isUnavailable = false,
}: {
  balance: bigint;
  isLoading?: boolean;
  isUnavailable?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <DataRow
      label="Wallet Balance"
      tooltip="Wallet Balance = Total Net Transfer + Total Realized Profit + Total Net Funding Fee - Total Commission."
      isLoading={isLoading}
    >
      {isUnavailable
        ? t("Unavailable")
        : `$${formatNumber(balance, { decimalScale: 2, scaled: "price" })}`}
    </DataRow>
  );
}

// T-012: shown instead of a figure that needs a market without a usable price.
const UNAVAILABLE_FIGURE = "-";

function MarginBalanceRow({ marginBalance, unavailable }: { marginBalance: bigint; unavailable: boolean }) {
  return (
    <DataRow
      label="Margin Balance"
      tooltip="Margin Balance = Wallet Balance + gross mark-to-market PNL. Trading fees are already reflected in Wallet Balance."
    >
      {unavailable
        ? UNAVAILABLE_FIGURE
        : `$${formatNumber(marginBalance, { decimalScale: 2, scaled: "price" })}`}
    </DataRow>
  );
}

function MaintenanceMargin({ maintenanceMargin, unavailable }: { maintenanceMargin: bigint; unavailable: boolean }) {
  return (
    <DataRow
      label="Maintenance Margin"
      tooltip="The minimum amount of margin balance required to keep your open positions."
    >
      {unavailable
        ? UNAVAILABLE_FIGURE
        : `$${formatNumber(maintenanceMargin, { decimalScale: 2, scaled: "price" })}`}
    </DataRow>
  );
}

function UnrealizedPNL({ unrealizedPnL, unavailable }: { unrealizedPnL: bigint; unavailable: boolean }) {
  const pnl = formatPnL(unrealizedPnL);
  const hidePnl = useUserPreferencesStore((state) => state.hidePnl);
  return (
    <DataRow label="Unrealized PNL" tooltip="Net unrealized PNL based on Mark Price minus opening fees, matching the positions table.">
      {hidePnl ? HIDDEN_PNL_TEXT : unavailable ? UNAVAILABLE_FIGURE : pnl.value}
    </DataRow>
  );
}

function MarginRatioRow({ marginRatio, unavailable }: { marginRatio: number; unavailable: boolean }) {
  return (
    <DataRow
      label="Margin Ratio"
      tooltip="Account Margin Ratio = Account Maintenance Margin / Account Equity"
    >
      {unavailable ? UNAVAILABLE_FIGURE : Number.isFinite(marginRatio) ? (
        <FormatNumber value={marginRatio} decimalScale={2} suffix="%" />
      ) : (
        "∞%"
      )}
    </DataRow>
  );
}

export function AccountSummary() {
  const {
    balance,
    marginBalance,
    maintenanceMargin,
    netUnrealizedPnL,
    marginRatio,
    isPriceUnavailable,
    priceUnavailableMessage,
  } = useLiveAccountRisk();
  const { t } = useTranslation();
  const portfolioAddress = usePortfolioAddress();
  const { isHedger, isResolved: isHedgerRoleResolved } =
    useIsHedgerAddress(portfolioAddress);
  const {
    data: hedgerAccounting,
    isError: isHedgerAccountingError,
    isLoading: isHedgerAccountingLoading,
  } = useHedgerAccounting(isHedger);
  const hedgerWalletBalance = parsePortfolioAmount(hedgerAccounting?.balanceRaw);
  const walletBalance = isHedger ? hedgerWalletBalance : balance;
  const isHedgerWalletLoading =
    isHedger &&
    !isHedgerAccountingError &&
    (!isHedgerRoleResolved || isHedgerAccountingLoading || !hedgerAccounting);

  return (
    <div className="space-y-1">
      <DataRowContainer label="Account Equity">
        <WalletBalance
          balance={walletBalance}
          isLoading={isHedgerWalletLoading}
          isUnavailable={isHedger && isHedgerAccountingError}
        />
        <MarginBalanceRow marginBalance={marginBalance} unavailable={isPriceUnavailable} />
        <MaintenanceMargin maintenanceMargin={maintenanceMargin} unavailable={isPriceUnavailable} />
        <UnrealizedPNL unrealizedPnL={netUnrealizedPnL} unavailable={isPriceUnavailable} />
        <MarginRatioRow marginRatio={marginRatio} unavailable={isPriceUnavailable} />
      </DataRowContainer>
      {isPriceUnavailable && (
        <p
          className="text-[11px] leading-snug text-content-secondary"
          data-testid="account-price-unavailable"
        >
          {t(priceUnavailableMessage ?? ADJUSTMENT_UNPRICED_MESSAGE)}
        </p>
      )}
    </div>
  );
}
