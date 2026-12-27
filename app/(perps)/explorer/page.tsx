"use client";

import dynamic from "next/dynamic";

export default dynamic(
  () => import("@/features/perps/pages/RollupExplorerPage").then(module => module.RollupExplorerPage),
  { ssr: false },
);
