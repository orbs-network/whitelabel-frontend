import { lazy, Suspense, useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useMatch } from "react-router-dom";
import { AppLoading } from "@/components/app-loading";
import { isPerpsRoute, perpsEnabled, portfolioPath, spotEnabled, tradingHome } from "@/lib/products";
import { isSpotDebugMode } from "@/lib/spot/api";
import { ORDER_INSPECTOR_PATH } from "@/lib/developer-routes";
import { getAppConfig } from "@/lib/partners/config";
import { useSelectedFormTab } from "@/lib/hooks/use-form-tab";
import NotFound from "./not-found";

const Spot = lazy(() => import("./(spot)/layout"));
const Perps = lazy(() => import("./(perps)/layout"));
const Swap = lazy(() => import("./(spot)/swap/page"));
const Orders = lazy(() => import("./(spot)/orders/page"));
const Order = lazy(() => import("./(spot)/orders/[chainId]/[orderId]/page"));
const Developer = lazy(() => import("./(spot)/dev/layout"));
const Inspector = lazy(() => import("@developer-inspector").then(m => ({ default: m.Eip712Inspector })));
const Trade = lazy(() => import("@/features/perps/pages/TradingPage").then(m => ({ default: m.TradingPage })));
const Portfolio = lazy(() => import("@/features/perps/pages/PortfolioPage").then(m => ({ default: m.PortfolioPage })));
const tools = process.env.VITE_DEVELOPER_TOOLS !== "false";
const { brand } = getAppConfig();

function Home({ to = tradingHome }: { to?: string }) {
  const { search, hash } = useLocation();
  return <>
    <Navigate replace to={{ pathname: to, search, hash }} />
    <AppLoading />
  </>;
}

function LegacyDeveloperRoute() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  params.delete("dev");
  const inspector = pathname === "/developers/eip712";
  const docs = process.env.VITE_SPOT_DOCS_URL || "https://docs.orbs.com";
  const page = pathname === "/developers/orders-sink/react" ? "react" : "direct";
  const debug = isSpotDebugMode(params);
  useEffect(() => {
    if (!inspector && debug) window.location.replace(new URL("/advanced-orders/" + page, docs).href);
  }, [debug, docs, inspector, page]);
  if (!debug) return <NotFound />;
  return inspector ? <Navigate replace to={{ pathname: ORDER_INSPECTOR_PATH, search: params.toString() }} /> : null;
}

export function AppRoutes() {
  const { pathname } = useLocation();
  const portfolio = !!useMatch(portfolioPath);
  const { selectedTab } = useSelectedFormTab();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (!portfolio && pathname.startsWith("/trade/")) return;
    const page = portfolio ? "Portfolio" : pathname.includes("/orders/") ? "Order details"
      : pathname.endsWith("/eip712") ? "Order preview" : pathname.startsWith("/dev") ? "Developer playground"
      : pathname === "/orders" ? "Orders"
      : pathname === "/swap" && !process.env.APP_TITLE ? selectedTab.fullLabel : "";
    document.title = page ? page + " | " + brand.name : brand.metadata.title;
  }, [pathname, portfolio, selectedTab]);

  return <Suspense key={isPerpsRoute(pathname) ? "perps" : "spot"} fallback={<AppLoading />}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/trade" element={<Home />} />
      {perpsEnabled && <Route path="/portfolio" element={<Home to={portfolioPath} />} />}
      {perpsEnabled ? <Route element={<Perps><Outlet /></Perps>}>
        <Route path="/trade/:symbolSlug" element={<Trade />} />
        <Route path={portfolioPath} element={<Portfolio />} />
      </Route> : <>
        <Route path="/trade/*" element={<Home />} />
        <Route path="/portfolio/*" element={<Home />} />
      </>}
      {spotEnabled ? <Route element={<Spot><Outlet /></Spot>}>
        <Route path="/swap" element={<Swap />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:chainId/:orderId" element={<Order />} />
        {tools && <>
          <Route path="/dev" element={<Developer><Outlet /></Developer>}>
            <Route index element={<Swap />} />
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:chainId/:orderId" element={<Order />} />
            <Route path="eip712" element={<Inspector />} />
          </Route>
          {["eip712", "liquidity-hub", "orders-sink", "orders-sink/direct", "orders-sink/react"].map(path =>
            <Route key={path} path={"/developers/" + path} element={<LegacyDeveloperRoute />} />)}
        </>}
      </Route> : ["swap", "orders", "dev", "developers"].map(path =>
        <Route key={path} path={"/" + path + "/*"} element={<Home />} />)}
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>;
}
