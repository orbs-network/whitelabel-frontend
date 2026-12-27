"use client";

import dynamic from "next/dynamic";

export default dynamic(
  () => import("@/features/perps/pages/TradingPage").then(module => module.TradingPage),
  { ssr: false },
);
