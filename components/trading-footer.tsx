import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { getConfiguredSpotPlatform } from "@/lib/partners/spot";
import { isPerpsRoute } from "@/lib/products";
import { getSpotPlatformStatus, isPerpsOriginAllowed } from "@/lib/whitelabel-approval";
import { useTranslations } from "@/lib/use-translations";
import { partner, publicEnvironment } from "@/features/perps/config/partners";
import { useTheme } from "@/lib/theme";
import { usePathname } from "@/lib/navigation";
import "@/features/perps/i18n";

function Footer() {
  const t = useTranslations();
  const { theme } = useTheme();
  const isSpot = !isPerpsRoute(usePathname());
  const platform = isSpot ? getConfiguredSpotPlatform() : undefined;
  const approval = useQuery({
    queryKey: ["footer-approval", isSpot ? "spot" : "perps", platform],
    queryFn: async () => {
      if (!isSpot) return isPerpsOriginAllowed();
      return platform ? (await getSpotPlatformStatus(platform)).approved : false;
    },
    enabled: !isSpot || !!platform,
    retry: false,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const footer = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = footer.current;
    if (!node) return;
    const style = document.documentElement.style;
    const resize = new ResizeObserver(() => {
      style.setProperty("--footer-clearance", `${node.offsetHeight + 12}px`);
    });
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) resize.observe(node);
      else {
        resize.unobserve(node);
        style.removeProperty("--footer-clearance");
      }
    });
    observer.observe(node);
    return () => {
      resize.disconnect();
      observer.disconnect();
      style.removeProperty("--footer-clearance");
    };
  }, []);
  return (
    <footer ref={footer} className="trading-footer">
      <div className="footer-inner">
        {publicEnvironment.builderName && (
          <p className="text-left whitespace-pre-wrap [overflow-wrap:anywhere]">
            Operated by: {publicEnvironment.builderName}
          </p>
        )}
        {approval.isSuccess && approval.data && (
          <a
            href="https://www.orbs.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="col-start-2 row-start-1 flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <span>{t("Powered by")}</span>
            <img
              src="/orbs-white-logo.svg"
              alt="Orbs"
              className={theme === "light" ? "h-4 w-auto brightness-0" : "h-4 w-auto"}
            />
          </a>
        )}
        <nav className="col-start-3 row-start-1 flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <a
            href={isSpot ? process.env.VITE_SPOT_DOCS_URL || "https://docs.orbs.com" : partner.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground transition-colors"
          >
            {t("Docs")}
          </a>
          <a
            href={partner.supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground transition-colors"
          >
            {t("Support")}
          </a>
          {partner.policyUrls.termsOfUse.trim() ? (
            <a
              href={partner.policyUrls.termsOfUse.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              {t("Terms")}
            </a>
          ) : null}
          {partner.policyUrls.privacyPolicy.trim() ? (
            <a
              href={partner.policyUrls.privacyPolicy.trim()}
              className="hover:text-foreground transition-colors"
            >
              {t("Privacy Policy")}
            </a>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}

export default Footer;
