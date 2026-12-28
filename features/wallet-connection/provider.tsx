"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useConnection, useConnectionEffect } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { lazy, Suspense } from "react";
import { hasOrbsConnectModal } from "@/lib/partners/features";
import { orbsPartner } from "@/lib/partners/orbs";

const OrbsConnectModal = lazy(() => import("./orbs-connect-modal").then(mod => ({ default: mod.OrbsConnectModal })));
const WalletConnectionContext = createContext<{ openConnectModal?: () => void }>({});
const enabled = Boolean(process.env.VITE_WALLETCONNECT_PROJECT_ID?.trim()) && hasOrbsConnectModal(orbsPartner);

export function WalletConnectionProvider({ children }: { children: ReactNode }) {
  const standard = useConnectModal();
  const { isConnected } = useConnection();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  const openOrbsModal = useCallback(() => {
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(true);
  }, []);
  const openConnectModal = enabled ? openOrbsModal : standard.openConnectModal;
  const context = useMemo(() => ({ openConnectModal }), [openConnectModal]);

  useConnectionEffect({ onConnect: () => setOpen(false) });

  return (
    <WalletConnectionContext.Provider value={context}>
      {children}
      {enabled && (
        <Suspense fallback={null}><OrbsConnectModal
          open={open && !standard.connectModalOpen && !isConnected}
          onOpenChange={setOpen}
          onMoreWallets={() => standard.openConnectModal?.()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!standard.connectModalOpen && triggerRef.current?.isConnected) {
              triggerRef.current.focus({ preventScroll: true });
            }
          }}
        /></Suspense>
      )}
    </WalletConnectionContext.Provider>
  );
}

export function useWalletConnectModal() {
  return useContext(WalletConnectionContext);
}
