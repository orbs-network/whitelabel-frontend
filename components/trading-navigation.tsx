"use client";

import { useTranslations } from "@/lib/use-translations";
import { useEffect, useRef } from "react";
import { AppLink } from "@/components/app-link";
import { usePathname, useSearchParams } from "next/navigation";
import { FORM_TABS } from "@/lib/consts";
import { preserveFormTabInHref, useSelectedFormTab } from "@/lib/hooks/use-form-tab";
import { getTradingPathname } from "@/lib/developer-routes";

function useTradingHref() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Keep network/token and other trading parameters when changing order types.
  return getTradingPathname(pathname) === "/swap" ? `/swap?${searchParams.toString()}` : "/swap";
}

export function SpotOrderNavigation() {
  const { selectedTab } = useSelectedFormTab();
  const t = useTranslations();
  const href = useTradingHref();
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const navigation = navigationRef.current;
    const activeLink = navigation?.querySelector('[aria-current="page"]');
    if (!navigation || !activeLink) return;

    // Keep deep links and Back/Forward selections visible in the mobile row.
    const revealActiveLink = () => {
      const row = navigation.getBoundingClientRect();
      const active = activeLink.getBoundingClientRect();
      const padding = getComputedStyle(navigation);
      const left = row.left + (parseFloat(padding.paddingLeft) || 0);
      const right = row.right - (parseFloat(padding.paddingRight) || 0);
      if (active.right > right) navigation.scrollLeft += active.right - right;
      else if (active.left < left) navigation.scrollLeft -= left - active.left;
    };
    revealActiveLink();
    const resizeObserver = new ResizeObserver(revealActiveLink);
    resizeObserver.observe(navigation);
    return () => resizeObserver.disconnect();
  }, [selectedTab.value, t]);

  return (
    <nav ref={navigationRef} aria-label={t("orderType")} data-spot-order-navigation>
      {FORM_TABS.map((tab) => (
        <AppLink key={tab.value} href={preserveFormTabInHref(href, tab.value)} scroll={false}
          aria-label={t(tab.fullLabel)}
          aria-current={selectedTab.value === tab.value ? "page" : undefined}>
          {tab.label === tab.fullLabel ? t(tab.fullLabel) : <>
            <span data-full-mode>{t(tab.fullLabel)}</span>
            <span data-short-mode>{tab.label}</span>
          </>}
        </AppLink>
      ))}
    </nav>
  );
}
