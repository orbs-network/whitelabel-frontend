import { isLocalHost } from "@/lib/local-host";


type HeaderChainSelectorNavigationOptions = {
  assign?: (href: string) => void;
  hostname?: string;
  isDev?: boolean;
};

function getBrowserHostname() {
  return typeof window === "undefined" ? "" : window.location.hostname;
}

export function shouldReloadHeaderChainSelectorHref({
  hostname = getBrowserHostname(),
  isDev = (process.env.NODE_ENV === "development"),
}: HeaderChainSelectorNavigationOptions = {}) {
  return Boolean(isDev && isLocalHost(hostname));
}

export function applyHeaderChainSelectorHref(
  href: string,
  navigate: (href: string) => void,
  options: HeaderChainSelectorNavigationOptions = {},
) {
  if (shouldReloadHeaderChainSelectorHref(options)) {
    const assign =
      options.assign ?? window.location.assign.bind(window.location);
    assign(href);
    return;
  }

  navigate(href);
}
