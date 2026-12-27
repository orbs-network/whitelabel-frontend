import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useLocation() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return { pathname, search: query ? "?" + query : "", hash: window.location.hash };
}

export function useNavigate() {
  const router = useRouter();
  return useCallback((href: string, options?: { replace?: boolean }) => {
    if (options?.replace) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  }, [router]);
}
