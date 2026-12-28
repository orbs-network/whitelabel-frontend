import { useIsMobile } from "../../hooks/useIsMobile";
import { BottomTabs } from "../bottom-tabs";
import { FavoritesBar } from "../FavoritesBar";
import { OrderBook } from "../OrderBook";
import { TradingChart } from "../TradingChart";
import { AccountSummary } from "./AccountSummary";
import { OrderForm } from "./order-form/OrderForm";
import { useAuth } from "@/features/perps/hooks/useAuth";
import { DepositModal } from "../DepositModal";
import { Button } from "@/components/ui/button";
import { WithdrawModal } from "../WithdrawModal";
import Surface from "@/components/ui/surface";
import { Separator } from "@/components/ui/separator";
import SurfaceSeparator from "@/components/ui/surface-separator";
import { cn } from "@/features/perps/lib/utils";
import { MarketsList } from "../MarketsList";
import TickerStats from "../TickerStats";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { partner } from "@/features/perps/config/partners";
import "./DesktopTradingPage.css";

const DepositWithdrawButtons = () => {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const usePillActions = partner.featureFlags?.pillTradingAccountActions;

  return (
    <div className="flex gap-1.5">
      <DepositModal
        trigger={
          <Button
            size="sm"
            variant={
              usePillActions
                ? "themed"
                : !isAuthenticated
                  ? "secondary"
                  : "default"
            }
            className={cn(
              "flex-1 h-9",
              usePillActions && "rounded-[32px]",
            )}
            disabled={!isAuthenticated}
          >
            {t("Deposit")}</Button>
        }
      />
      <WithdrawModal
        trigger={
          <Button
            size="sm"
            variant={usePillActions ? "themedSecondary" : "outline"}
            className={cn(
              "flex-1 h-9",
              usePillActions && "rounded-[32px] disabled:opacity-100",
            )}
            disabled={!isAuthenticated}
          >
            {t("Withdraw")}</Button>
        }
      />
    </div>
  );
};

const DesktopAssetTicker = () => {
  return (
    <Surface className="desktop-asset-ticker shrink-0 px-3 py-3">
      <div className="desktop-asset-ticker-content">
        <div className="flex min-w-0 items-center">
          <MarketsList />
        </div>
        <div className="desktop-asset-ticker-stats">
          <TickerStats.MarkPriceStat />
          <TickerStats.ChangeStat />
          <TickerStats.VolumeStat />
          <TickerStats.FundingStat />
        </div>
      </div>
    </Surface>
  );
};

const DesktopBottomTabs = ({ className }: { className?: string }) => {
  return (
    <div className={cn(`flex min-w-0 flex-col flex-1 ${className}`)}>
      <SurfaceSeparator direction="horizontal" />
      <Surface className="min-w-0 p-0 overflow-hidden">
        <BottomTabs />
      </Surface>
    </div>
  );
};

const BottomSection = () => {
  return (
    <Surface className="w-[28.5vw] min-w-[320px] min-[1150px]:w-[18.6vw] min-1150px:min-w-[unset] h-full">
      <DepositWithdrawButtons />
      <Separator className="my-2.5" />
      <AccountSummary />
    </Surface>
  );
};

const DesktopOrderBook = () => {
  return (
    <Surface className="overflow-hidden p-0 w-[28.5vw] min-[1150px]:w-[18.6vw] max-[1150px]:h-[600px]">
      <OrderBook />
    </Surface>
  );
};

const DesktopForm = () => {
  return (
    <Surface className="min-h-[670px] flex-none w-[28.5vw] min-w-[320px] min-[1150px]:w-[18.6vw] min-1150px:min-w-[unset]">
      <OrderForm />
    </Surface>
  );
};

const DesktopTradingChart = () => {
  return (
    <Surface className="flex-1 overflow-hidden p-0 max-[1150px]:h-[580px] max-[1150px]:flex-auto">
      <TradingChart />
    </Surface>
  );
};


function DesktopTradingPage() {
  const compact = useIsMobile(1150);
  return (
    <div className="flex flex-col gap-0 w-full">
      <div className="flex items-stretch w-full max-[1150px]:items-start">
      <SurfaceSeparator direction='vertical' />
        <div className="flex min-w-0 flex-col flex-1">
          <FavoritesBar />
          <SurfaceSeparator direction="horizontal" />
          <DesktopAssetTicker />
          <SurfaceSeparator direction="horizontal" />
          <DesktopTradingChart />
          {compact && <DesktopBottomTabs />}
        </div>
        <SurfaceSeparator direction='vertical'  className="hidden max-[1150px]:flex"/>
        {!compact && <div className="flex">
          <SurfaceSeparator direction="vertical" />
          <DesktopOrderBook />
          <SurfaceSeparator direction="vertical" />
        </div>}
        <div className="relative z-10 flex min-[1150px]:h-[670px]">
        <div className="flex flex-col min-[1150px]:h-[670px]">
          {compact && <div className="flex flex-col">
            <DesktopOrderBook />
            <SurfaceSeparator direction="horizontal" />
          </div>}
          <DesktopForm />
          <div className="flex shrink-0 flex-col">
          <SurfaceSeparator direction="horizontal" />
          <BottomSection />
          </div>
        </div>
        <SurfaceSeparator direction="vertical" />
        </div>
      </div>

      {!compact && <div className="items-stretch flex">
      <SurfaceSeparator direction="vertical" />
        <DesktopBottomTabs />
        <SurfaceSeparator direction="vertical" />
        <div className="w-[18.6vw] min-w-[320px] shrink-0 bg-surface" />
        <SurfaceSeparator direction="vertical" />
      </div>}
    </div>
  );
}

export default DesktopTradingPage;
