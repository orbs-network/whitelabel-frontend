import { BrandPreview } from "@/components/brand-preview";
import { SpotApprovalToast } from "@/components/spot-approval-toast";
import { SpotNavigation } from "@/components/navigation";
import { Toaster } from "@/components/ui/sonner";
import { getConfiguredSpotPlatform, isSpotPartnerIdentifier } from "@/lib/partners/spot";
import { SPOT_CHAINS } from "@/lib/consts";
import { getAppConfig } from "@/lib/partners/config";
import { SpotProviders } from "@/lib/providers";

export default function SpotLayout({ children }: { children: React.ReactNode }) {
  const partner = getAppConfig();
  const spotPlatform = getConfiguredSpotPlatform();
  const spotPartner = process.env.NEXT_PARTNER?.trim();
  const rpcChainIds = process.env.NEXT_PUBLIC_RPC_CHAIN_IDS;
  const missingSetup = [
    ...(rpcChainIds && !SPOT_CHAINS.some(chain => rpcChainIds.split(",").includes(String(chain.id)))
      ? ["a supported trading network in VITE_RPC_URLS"] : []),
    ...(!spotPlatform && spotPartner && !isSpotPartnerIdentifier(spotPartner)
      ? ["a valid NEXT_PARTNER"] : []),
  ];

  return (
    <>
        {process.env.NODE_ENV === "development" && process.env.SPOT_BRAND_PREVIEW === "true" ? (
          <BrandPreview brand={partner.brand} />
        ) : missingSetup.length > 0 ? (
          <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
            <section role="alert" className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 shadow-sm">
              <h1 className="text-xl font-semibold">Application setup incomplete</h1>
              <p className="mt-3 text-sm text-muted-foreground">The site operator needs to configure {missingSetup.join(" and ")} before this app can run.</p>
            </section>
          </main>
        ) : <SpotProviders>
          <Toaster />
          <SpotApprovalToast />
          <div className="app-shell flex flex-1 flex-col font-sans text-foreground">
            <a
              href="#main-content"
              className="fixed left-4 top-4 z-[100] -translate-y-20 rounded-lg bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-lg transition-transform focus-visible:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Skip to main content
            </a>
            <SpotNavigation />
            <main
              id="main-content"
              className="flex flex-1 justify-center px-4 pt-[60px] sm:pt-[72px]"
            >
              {children}
            </main>
          </div>
        </SpotProviders>}
    </>
  );
}
