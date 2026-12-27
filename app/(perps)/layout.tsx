import { perpsTheme } from "@/lib/partners/perps-theme";
import { getProductStyles } from "@/lib/partners/themes";
import { PerpsProvider } from "@/features/perps/PerpsProvider";
import { getAppConfig } from "@/lib/partners/config";

export const metadata = { title: `Perps | ${getAppConfig().brand.name}` };

export default function PerpsLayout({ children }: { children: React.ReactNode }) {
  const styles = getProductStyles(getAppConfig().styles, perpsTheme);
  return <PerpsProvider styles={styles}>{children}</PerpsProvider>;
}
