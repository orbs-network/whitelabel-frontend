import { perpsTheme } from "@/lib/partners/perps-theme";
import { spotTheme } from "@/lib/partners/spot-theme";
import { TradingShell } from "@/components/trading-shell";
import { getConfiguredSpotPlatform } from "@/lib/partners/spot";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/lib/providers";
import "@rainbow-me/rainbowkit/styles.css";
import { getDefaultTheme, getPartnerThemeCss, getProductStyles, getThemeStyles } from "@/lib/partners/themes";
import type { PartnerBrand } from "@/lib/partners/types";
import { getAppConfig } from "@/lib/partners/config";

function getIconType(url: string) {
  const pathname = url.split("?")[0]?.toLowerCase() ?? "";

  if (pathname.endsWith(".svg")) return "image/svg+xml";
  if (pathname.endsWith(".png")) return "image/png";
  if (pathname.endsWith(".ico")) return "image/x-icon";

  return undefined;
}

function getPartnerIcons(brand: PartnerBrand): Metadata["icons"] {
  const iconUrl = brand.iconSrc ?? "/favicon.ico";
  const appleIconUrl = brand.appleIconSrc ?? brand.iconSrc ?? "/icon.png";
  const iconType = getIconType(iconUrl);

  return {
    icon: [
      {
        url: iconUrl,
        ...(iconType ? { type: iconType } : {}),
      },
    ],
    shortcut: iconUrl,
    apple: appleIconUrl,
  };
}

export function generateMetadata(): Metadata {
  const partner = getAppConfig();
  const { metadata, name } = partner.brand;

  return {
    title: metadata.title,
    description: metadata.description,
    applicationName: name,
    openGraph: {
      title: metadata.title,
      description: metadata.description,
      url: metadata.url,
      siteName: name,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: metadata.title,
      description: metadata.description,
    },
    icons: getPartnerIcons(partner.brand),
  };
}

export function generateViewport(): Viewport {
  const partner = getAppConfig();

  return {
    themeColor: getThemeStyles(partner.styles, partner.defaultTheme ?? getDefaultTheme(partner.styles)).colors.background,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const partner = getAppConfig();
  const spotStyles = getProductStyles(partner.styles, spotTheme);
  const perpsStyles = getProductStyles(partner.styles, perpsTheme);
  const themeCss = spotStyles === perpsStyles ? getPartnerThemeCss(partner.styles)
    : [getPartnerThemeCss(spotStyles, "reference"), getPartnerThemeCss(perpsStyles, "perps")].join("\n");
  const spotPlatform = getConfiguredSpotPlatform();
  const spotPartner = process.env.NEXT_PARTNER?.trim();
  return (
    <html lang="en" data-partner={partner.id} data-layout="reference"
      data-spot-partner={spotPartner}
      data-spot-platform={spotPlatform}
      data-custom-theme={spotStyles !== partner.styles || process.env.APP_PRIMARY_COLOR || process.env.APP_THEME_LIGHT || process.env.APP_THEME_DARK ? "true" : undefined} className={partner.defaultTheme ?? getDefaultTheme(partner.styles)} suppressHydrationWarning>
      <head>
        {partner.styles.fontFamily.includes("Orbs Montserrat") && <link rel="preload" href="/fonts/orbs-montserrat-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />}
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: `try{const t=localStorage.getItem("orbs-color-theme");if(t==="light"||t==="dark")document.documentElement.className=t;}catch{}` }} />
      </head>
      <body className="antialiased">
        <Providers partnerBrand={partner.brand} spotStyles={spotStyles} perpsStyles={perpsStyles}>
          <TradingShell brand={partner.brand}>{children}</TradingShell>
        </Providers>
      </body>
    </html>
  );
}
