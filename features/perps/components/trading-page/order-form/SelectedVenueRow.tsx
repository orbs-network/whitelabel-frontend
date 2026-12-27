import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { useOrderFormStore } from "@/features/perps/stores/orderFormStore";
import { VenueIdentity } from "./VenueIdentity";

export function SelectedVenueRow() {
  const { t } = useTranslation();
  const venue = useOrderFormStore((state) => state.venue);
  if (!venue) return null;

  return (
    <div className="flex items-center justify-between gap-2 text-[12px]">
      <span className="text-content-secondary">{t("Venue")}</span>
      <span className="font-medium text-content"><VenueIdentity venue={venue} /></span>
    </div>
  );
}
