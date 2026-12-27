"use client";

import { Button } from "@/components/ui/button";
import { useTranslations } from "@/lib/use-translations";
import { SearchIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import styles from "./activity-list.module.css";

export function OrderSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useTranslations();
  return <div className={styles.search} data-order-search>
    <SearchIcon aria-hidden="true" />
    <Input type="search" className="h-11 rounded-[14px] pl-10 pr-11 text-xs md:text-xs" value={value} onChange={event => onChange(event.target.value)} placeholder={t("Search by token, order type or ID")} aria-label={t("Search by token, order type or ID")} title={t("Search by token, order type or ID")} autoComplete="off" spellCheck={false} />
    {value && <Button unstyled data-icon-button type="button" aria-label={t("Clear activity search")} onClick={() => onChange("")}><XIcon aria-hidden="true" /></Button>}
  </div>;
}
