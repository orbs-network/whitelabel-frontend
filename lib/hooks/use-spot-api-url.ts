"use client";

import { useSearchParams } from "@/lib/navigation";
import { getSpotApiUrl } from "@/lib/spot/api";

export function useSpotApiUrl(): string {
  return getSpotApiUrl(useSearchParams());
}
