import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppQueryParams } from "../../hooks/useAppQueryParams";
import { HeaderControls } from "@/components/trading-shell";
import { DepositModal } from "@/features/perps/components/DepositModal";
import { SettingsPopover } from "@/features/perps/components/SettingsPopover";
import { Button } from "@/components/ui/button";
import { HeaderChainSelector } from "./HeaderChainSelector";
import { HeaderTradeOnMobileButton } from "./HeaderTradeOnMobileButton";
import { WalletControl } from "@/components/navigation";
import { useAuth } from "@/features/perps/hooks/useAuth";
import { useActiveAddress } from "@/features/perps/hooks/useActiveAddress";
import { useIsMobile } from "@/features/perps/hooks/useIsMobile";
import { useAccount } from "wagmi";
import { isPartnerApprovalPending } from "@/features/perps/config/partners/availability";

export function HeaderActions() {
  const { t } = useTranslation();
  const { isAuthenticated, isConnected, isDisconnecting, logout } = useAuth();
  const isMobile = useIsMobile();
  const { address: walletAddress } = useAccount();
  const activeAddress = useActiveAddress();
  const { queryString } = useAppQueryParams();
  const path = usePathname();
  const pending = isPartnerApprovalPending();
  return (
    <HeaderControls links={
      <Link href={"/portfolio" + queryString} aria-current={path === "/portfolio" ? "page" : undefined}>
        {t("header.portfolio")}
      </Link>
    }>
      {!pending && isAuthenticated && !isMobile && (
        <DepositModal trigger={<Button variant="outline" className="h-full">{t("header.deposit")}</Button>} />
      )}
      {isConnected && !isMobile && <HeaderTradeOnMobileButton />}
      {isAuthenticated && <SettingsPopover />}
      {!pending && <HeaderChainSelector showChainName triggerClassName="perps-network" />}
      {!pending && <WalletControl address={activeAddress ?? walletAddress} onDisconnect={logout} busy={isDisconnecting} />}
    </HeaderControls>
  );
}
