"use client";

import { lazy } from "react";
import { useDeveloperMode } from "@/lib/hooks/use-developer-mode";
import { useIsSwapTab } from "@/lib/hooks/use-form-tab";
import type { ComponentType } from "react";

// All tools mount only inside /dev; debug=true on the main UI enables partner testing only.
function withDeveloperMode<Props extends object>(Component: ComponentType<Props>) {
  return function DeveloperComponent(props: Props) {
    const { isDeveloperPlayground } = useDeveloperMode();
    return isDeveloperPlayground ? <Component {...props} /> : null;
  };
}
const PlaygroundQuoteTrigger = lazy(() => import("./spot-swap-developer-trigger").then(m => ({ default: m.SpotSwapQuoteDeveloperTrigger })));
export function SpotSwapQuoteDeveloperTrigger() {
  const { isDeveloperPlayground } = useDeveloperMode();
  const isSwapTab = useIsSwapTab();
  return isDeveloperPlayground && isSwapTab ? <PlaygroundQuoteTrigger /> : null;
}
export const SpotSwapDeveloperTrigger = withDeveloperMode(lazy(() => import("./spot-swap-developer-trigger").then(m => ({ default: m.SpotSwapDeveloperTrigger }))));
export const LiveOrderFlowTrigger = withDeveloperMode(lazy(() => import("./live-order-flow-trigger").then(m => ({ default: m.LiveOrderFlowTrigger }))));
export const FetchOrdersDeveloperButton = withDeveloperMode(lazy(() => import("./order-history-actions").then(m => ({ default: m.FetchOrdersDeveloperButton }))));
export const DeveloperNavigation = withDeveloperMode(lazy(() => import("./navigation").then(m => ({ default: m.DeveloperNavigation }))));
export const DeveloperMoreNavigation = withDeveloperMode(lazy(() => import("./navigation").then(m => ({ default: m.DeveloperMoreNavigation }))));
