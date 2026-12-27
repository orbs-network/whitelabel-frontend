import { Button } from "@/components/ui/button";
import { Check, Globe2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { normalizeLanguage, SUPPORTED_LANGUAGES } from "@/features/perps/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export function LanguagePopover() {
  const [isOpen, setIsOpen] = useState(false);
  const { i18n, t } = useTranslation();
  const currentLanguage = normalizeLanguage(i18n.resolvedLanguage ?? i18n.language);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button unstyled
          type="button"
          aria-label={t("language.selectorLabel")}
          className="theme-switch"
        >
          <Globe2 size={18} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-48 rounded-2xl bg-popover p-1.5 border-border" align="end" drawerTitle={t("language.title")}>
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-medium text-muted-foreground">
          {t("language.title")}
        </div>
        <div className="space-y-0.5">
          {SUPPORTED_LANGUAGES.map((language) => {
            const isSelected = currentLanguage === language.code;
            return (
              <Button unstyled
                key={language.code}
                type="button"
                aria-current={isSelected ? "true" : undefined}
                onClick={() => {
                  void i18n.changeLanguage(language.code);
                  setIsOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-secondary aria-current:bg-secondary"
              >
                <span>{language.nativeName}</span>
                <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span aria-hidden="true">{language.shortName}</span>
                  {isSelected && (
                    <Check
                      aria-label={t("language.current")}
                      size={12}
                      className="text-foreground"
                    />
                  )}
                </span>
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
