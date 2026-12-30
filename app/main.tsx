import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ErrorBoundary } from "react-error-boundary";
import { Providers } from "@/lib/providers";
import { TradingShell } from "@/components/trading-shell";
import { perpsTheme } from "@/lib/partners/perps-theme";
import { spotTheme } from "@/lib/partners/spot-theme";
import { getProductStyles } from "@/lib/partners/themes";
import { getAppConfig } from "@/lib/partners/config";
import { trackWhitelabelLoad } from "@/lib/whitelabel-analytics";
import TradingError from "./error";
import { AppRoutes } from "./routes";

const partner = getAppConfig();
const spotStyles = getProductStyles(partner.styles, spotTheme);
const perpsStyles = getProductStyles(partner.styles, perpsTheme);

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <ErrorBoundary fallback={<TradingError />}>
      <Providers partnerBrand={partner.brand} spotStyles={spotStyles} perpsStyles={perpsStyles}>
        <TradingShell brand={partner.brand}><AppRoutes /></TradingShell>
      </Providers>
    </ErrorBoundary>
  </BrowserRouter>,
);

void trackWhitelabelLoad(partner, import.meta.env.DEV);
