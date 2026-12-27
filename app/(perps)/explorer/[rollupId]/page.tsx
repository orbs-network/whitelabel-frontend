"use client";

import dynamic from "next/dynamic";

export default dynamic(
  () => import("@/features/perps/pages/RollupDetailPage").then(module => module.RollupDetailPage),
  { ssr: false },
);
