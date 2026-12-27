import { PerpsProvider } from "@/features/perps/PerpsProvider";
import { getAppConfig } from "@/lib/partners/config";

export const metadata = { title: `Perps | ${getAppConfig().brand.name}` };

export default function PerpsLayout({ children }: { children: React.ReactNode }) {
  return <PerpsProvider>{children}</PerpsProvider>;
}
