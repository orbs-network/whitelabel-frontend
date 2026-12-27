"use client";

import dynamic from "next/dynamic";

export default dynamic(
  () => import("@/features/perps/pages/PortfolioPage").then(module => module.PortfolioPage),
  { ssr: false },
);
