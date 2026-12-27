import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";

export function StalePriceLabel({ isStale }: { isStale?: boolean }) {
  const { t } = useTranslation();
  if (!isStale) return null;
  return (
    <span
      className="ml-1 text-[10px] font-normal text-warning"
      title={t("Showing the last received price. Waiting for a fresh update.")}
    >
      {t("Stale")}
    </span>
  );
}
