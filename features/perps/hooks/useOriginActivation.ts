import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { PUBLIC_API_URL } from "../config/apiEndpoints";
import { useTeeConfig } from "./useTeeConfig";

/** Browsers conceal CORS failures. Check reachability without reading any response data. */
export function useOriginActivation() {
  const config = useTeeConfig();
  const failure = config.failureReason ?? config.error;
  const blocked = !config.data && isAxiosError(failure) && failure.code === "ERR_NETWORK" &&
    !failure.response && failure.config?.baseURL === PUBLIC_API_URL && navigator.onLine;

  const probe = useQuery({
    queryKey: ["perps-origin-reachability", PUBLIC_API_URL],
    enabled: blocked,
    queryFn: async ({ signal }) => {
      const response = await fetch(PUBLIC_API_URL + "/api/v1/admin/config", {
        method: "HEAD",
        mode: "no-cors",
        credentials: "omit",
        cache: "no-store",
        signal,
      });
      return response.type === "opaque";
    },
    retry: false,
    refetchInterval: 30_000,
    gcTime: 0,
  });

  return blocked && probe.isSuccess && probe.data;
}
