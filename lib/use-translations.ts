import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { normalizeLanguage, type SupportedLanguage } from "@/features/perps/i18n";
import en from "./spot-translations.json";
import es from "./spot-translations.es.json";
import fr from "./spot-translations.fr.json";
import ja from "./spot-translations.ja.json";
import zh from "./spot-translations.zh.json";

const catalogs: Record<SupportedLanguage, Record<string, string>> = { en, es, fr, ja, zh };
// Form tabs and history filters also supply their English display labels.
const labels = new Map(Object.entries(en).map(([key, value]) => [value, key]));

export function useDateLocale() {
  const { i18n } = useTranslation();
  const language = normalizeLanguage(i18n.resolvedLanguage ?? i18n.language);
  return language === "en" ? "en-GB" : language;
}

export const useTranslations = () => {
  const { i18n, t } = useTranslation();
  const language = normalizeLanguage(i18n.resolvedLanguage ?? i18n.language);
  return useCallback(
    (key: string, args?: Record<string, string | number>): string => {
      const id = labels.get(key) ?? key;
      const value = catalogs[language][id] ?? catalogs.en[id] ?? t(key, { defaultValue: key });
      return value.replace(/\{(\w+)\}/g, (_, name) => String(args?.[name] ?? ""));
    },
    [language, t]
  );
};
