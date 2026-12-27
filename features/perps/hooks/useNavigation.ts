import { useCallback, useMemo } from "react";
import { useAppQueryParams } from "./useAppQueryParams";
import { useNavigate } from "@/features/perps/hooks/useRoute";

export const usePath = (path: string) => {
  const { queryString } = useAppQueryParams();

  return useMemo(() => {
    return `${path}${queryString}`;
  }, [path, queryString]);
};


export const useNavigateWithQuery = () => {
  const { queryString } = useAppQueryParams();
  const navigate = useNavigate();
  return useCallback((path: string, overrides?: Record<string, string | null>) => {
    if (!overrides) { navigate(`${path}${queryString}`); return; }
    const params = new URLSearchParams(queryString);
    for (const [key, value] of Object.entries(overrides)) {
      if (value === null) params.delete(key); else params.set(key, value);
    }
    const search = params.toString();
    navigate(`${path}${search ? `?${search}` : ""}`);
  }, [queryString, navigate]);
};
