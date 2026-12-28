"use client";

import { Button } from "@/components/ui/button";
import { Link, useMatch } from "react-router-dom";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "@/lib/navigation";
import { Popover, PopoverTrigger, PopoverContent, PopoverAnchor } from "@/components/ui/popover";
import { ArrowLeftRight, ChartCandlestick, ChartPie, ChevronDown, Moon, Sun } from "lucide-react";
import { preserveFormTabInHref, useSelectedFormTab } from "@/lib/hooks/use-form-tab";
import { isPerpsRoute, perpsEnabled, perpsHomeHref, portfolioPath, spotEnabled } from "@/lib/products";
import { BrandMark } from "./brand-mark";
import { restoreLanguage } from "@/features/perps/i18n";
import { LanguagePopover } from "./language-popover";
import { useTranslations } from "@/lib/use-translations";
import Footer from "./trading-footer";
import { useTheme } from "@/lib/theme";
import type { PartnerBrand } from "@/lib/partners/types";
import "./product-tabs.css";

const HeaderSlots = createContext<{ links: HTMLElement | null; actions: HTMLElement | null }>({
  links: null, actions: null,
});

// Product controls keep their route's query and trading contexts in the persistent header.
export function HeaderControls({ links, children }: { links: ReactNode; children: ReactNode }) {
  const slots = useContext(HeaderSlots);
  return <>
    {slots.links && createPortal(links, slots.links)}
    {slots.actions && createPortal(children, slots.actions)}
  </>;
}

export function TradingShell({ brand, children }: { brand: PartnerBrand; children: ReactNode }) {
  const t = useTranslations();
  useEffect(restoreLanguage, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const hoverOpen = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  function changeMenu(open: boolean) {
    clearTimeout(closeTimer.current);
    if (open) hoverOpen.current = false;
    setMenuOpen(open);
  }

  function leaveMenu() {
    clearTimeout(closeTimer.current);
    // Allow diagonal movement across the gap between the tab and the menu.
    closeTimer.current = setTimeout(() => {
      if (hoverOpen.current && !menu.current?.matches(":hover, :focus-within")) setMenuOpen(false);
    }, 180);
  }
  const [links, setLinks] = useState<HTMLDivElement | null>(null);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const { theme, setTheme } = useTheme();
  const path = usePathname();
  const search = useSearchParams().toString();
  const portfolio = !!useMatch(portfolioPath);
  const market = !portfolio && path.startsWith("/trade/");
  const perps = isPerpsRoute(path);
  const orders = path === "/orders" || path.startsWith("/orders/");
  const spot = path === "/swap" || path.startsWith("/dev") || orders;
  const { selectedTab } = useSelectedFormTab();
  const current = search ? path + "?" + search : path;
  const swapHref = orders ? preserveFormTabInHref("/swap", selectedTab.value) : spot ? current : "/swap";
  const perpsHome = perpsHomeHref(perps ? search : "");
  const tradeHref = market ? current : perpsHome;
  const dark = theme === "dark";
  return (
    <HeaderSlots.Provider value={{ links, actions }}>
      <div className="trading-shell" data-testid="app-shell">
        <header className="trading-header">
          <Link to={perps ? perpsHome : "/swap"} className="trading-brand" aria-label={brand.name + " home"}>
            <BrandMark brand={brand} />
          </Link>
          <nav aria-label="Products" className="product-tabs">
            {spotEnabled && <Link to={swapHref} aria-current={spot || undefined}><ArrowLeftRight size={16} aria-hidden />{t("swap")}</Link>}
            {perpsEnabled && <Popover responsive={false} open={menuOpen} onOpenChange={changeMenu}>
              <PopoverAnchor asChild>
                <div className="perps-tab" data-active={perps || undefined} data-open={menuOpen || undefined}
                  onPointerEnter={event => {
                    if (event.pointerType !== "mouse") return;
                    clearTimeout(closeTimer.current);
                    if (!menuOpen) {
                      hoverOpen.current = true;
                      setMenuOpen(true);
                    }
                  }}
                  onPointerLeave={leaveMenu}>
                  <Link to={tradeHref} aria-current={market ? "page" : undefined} onClick={() => changeMenu(false)}>
                    <ChartCandlestick size={17} aria-hidden />Perps
                  </Link>
                  <PopoverTrigger data-hover="text" aria-label="Perps menu" onClick={event => {
                    if (menuOpen && hoverOpen.current) {
                      event.preventDefault();
                      changeMenu(true);
                      menu.current?.querySelector("a")?.focus();
                    }
                  }}>
                    <ChevronDown size={15} aria-hidden />
                  </PopoverTrigger>
                </div>
              </PopoverAnchor>
              <PopoverContent ref={menu} className="perps-menu" aria-label="Perps navigation" align="start"
                  sideOffset={10} collisionPadding={12}
                  onPointerEnter={() => clearTimeout(closeTimer.current)}
                  onPointerLeave={leaveMenu}
                  onOpenAutoFocus={event => { if (hoverOpen.current) event.preventDefault(); }}
                  onCloseAutoFocus={event => { if (hoverOpen.current) event.preventDefault(); }}
                  onClickCapture={event => {
                    if (event.target instanceof Element && event.target.closest("a")) changeMenu(false);
                  }}>
                  <Link to={tradeHref} aria-current={market ? "page" : undefined}>
                    <ChartCandlestick size={18} aria-hidden />{t("header.trade")}
                  </Link>
                  <div className="portfolio-item">
                    <ChartPie size={18} aria-hidden />
                    <div ref={setLinks} />
                  </div>
                </PopoverContent>
            </Popover>}
          </nav>
          <div className="trading-actions">
            <LanguagePopover />
            <Button unstyled type="button" className="theme-switch" aria-label={t(dark ? "Switch to light mode" : "Switch to dark mode")}
              onClick={() => setTheme(dark ? "light" : "dark")}>
              {dark ? <Sun size={18} /> : <Moon size={17} />}
            </Button>
            <div ref={setActions} className="product-actions" />
          </div>
        </header>
        {children}
        <Footer />
      </div>
    </HeaderSlots.Provider>
  );
}
