"use client";

import { Button } from "@/components/ui/button";
import { useTranslations } from "@/lib/use-translations";
import { Link } from "react-router-dom";
import { disconnectAllWallets, reloadWithoutWalletSession } from "@/features/perps/lib/walletDisconnect";
import { useAuthStore } from "@/features/perps/stores/authStore";
import { HeaderControls } from "./trading-shell";
import { useCopyToClipboard } from "@/lib/hooks/use-copy-to-clipboard";
import { type ComponentProps, useState } from "react";
import { portfolioPath } from "@/lib/products";
import { usePathname } from "@/lib/navigation";
import { ChevronDownIcon, CopyIcon, LogOutIcon, WalletIcon, ArrowUpRight } from "lucide-react";
import { useConnection, useConfig } from "wagmi";
import { cn, makeEllipsisAddress } from "@/lib/utils";
import { DeveloperNavigation, DeveloperMoreNavigation } from "@developer-tools";
import { NavPillButton } from "./ui/nav-pill";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { useWalletConnectModal } from "@/features/wallet-connection/provider";
import { TradeNetworkSelector } from "./trade-network-selector";
import { MobileNavigationMenu } from "./mobile-navigation-menu";
import { PartnerSelector } from "@/features/partner-selector/partner-selector";
import { getTradingPathname } from "@/lib/developer-routes";

function PopoverMenuButton({
  children,
  className,
  size = "default",
  tone = "default",
  ...props
}: ComponentProps<"button"> & {
  size?: "default" | "large";
  tone?: "default" | "destructive";
}) {
  return (
    <Button unstyled
      type="button"
      data-wallet-action={tone}
      className={cn(
        "flex w-full items-center gap-3 rounded-[14px] px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none",
        size === "large" ? "h-12" : "h-11",
        tone === "destructive"
          ? "text-destructive hover:bg-destructive/8 focus-visible:bg-destructive/8"
          : "text-foreground hover:bg-secondary/55 focus-visible:bg-secondary/55",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  );
}

const WalletAvatar = ({ label }: { label?: string }) => {
  return (
    <span data-wallet-avatar className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
      <WalletIcon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{label ?? "Wallet"}</span>
    </span>
  );
};

const WalletAccountPopover = ({
  address,
  displayName, onDisconnect,
}: {
  onDisconnect?: () => void;
  address: string;
  displayName: string;
}) => {
  const [open, setOpen] = useState(false);
  const t = useTranslations();
  const config = useConfig();
  const { mutate: copyAddress } = useCopyToClipboard({
    successMessage: t("wallet.addressCopied"),
    errorMessage: t("Failed to copy address"),
    onSuccess: () => setOpen(false),
  });

  const disconnectWallet = async () => {
    setOpen(false);
    if (onDisconnect) return onDisconnect();
    const completion = disconnectAllWallets(config);
    // Swap can disconnect a wallet that has a persisted Perps session.
    try {
      useAuthStore.getState().clearWalletSessions(address);
      if (!(await completion)) reloadWithoutWalletSession();
    } catch {
      reloadWithoutWalletSession();
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <NavPillButton
          className="pr-2.5"
          aria-label={`Open wallet menu for ${displayName}`}
          data-wallet-account-trigger
        >
          <WalletAvatar label={displayName} />
          <span data-wallet-account-label className="shrink-0">{displayName}</span>
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </NavPillButton>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        drawerTitle={t("Wallet menu")}
        className="w-[220px] rounded-[24px] border-border bg-card p-2 text-foreground"
      >
        <div className="flex flex-col gap-1">
          <PopoverMenuButton onClick={() => void copyAddress(address)}>
            <CopyIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <span>{t("Copy address")}</span>
          </PopoverMenuButton>
          <PopoverMenuButton onClick={disconnectWallet} tone="destructive">
            <LogOutIcon aria-hidden="true" className="size-4" />
            <span>{t("wallet.disconnect")}</span>
          </PopoverMenuButton>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export function WalletControl({ address, onDisconnect, busy }: {
  address?: string;
  onDisconnect?: () => void;
  busy?: boolean;
}) {
  const { address: connected, isConnecting, isReconnecting } = useConnection();
  const { openConnectModal } = useWalletConnectModal();
  const t = useTranslations();
  const active = address ?? connected;
  if (active) return <WalletAccountPopover address={active} onDisconnect={onDisconnect}
    displayName={makeEllipsisAddress(active, { start: 5, end: 4 })} />;
  return (
    <Button unstyled type="button" className="connect-wallet" disabled={!openConnectModal || busy || isConnecting || isReconnecting}
      onClick={openConnectModal}>
      {busy || isConnecting || isReconnecting ? t("Connecting…") : t("Connect Wallet")}
      <ArrowUpRight size={16} aria-hidden />
    </Button>
  );
}

export function SpotNavigation() {
  const t = useTranslations();
  const pathname = getTradingPathname(usePathname());
  const developer = pathname.startsWith("/developers");
  const playground = usePathname().startsWith("/dev");
  return (
    <HeaderControls links={<Link to={portfolioPath}>{t("header.portfolio")}</Link>}>
      {!developer && !pathname.startsWith("/orders") && <>
        <PartnerSelector />
        <TradeNetworkSelector />
      </>}
      {playground && <MobileNavigationMenu />}
      <DeveloperNavigation />
      <DeveloperMoreNavigation />
      <WalletControl />
    </HeaderControls>
  );
}
