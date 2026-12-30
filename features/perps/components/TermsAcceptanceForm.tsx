import { useState } from "react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { partner } from "@/features/perps/config/partners";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

function PolicyLink({ href, children }: { href: string; children: string }) {
  const url = href.trim();
  if (!url) return <span>{children}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="text-content"
    >
      {children}
    </a>
  );
}

export function TermsAcceptanceForm({ onAccept, onDismiss }: {
  onAccept: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const [termsChecked, setTermsChecked] = useState(false);
  const [cookiesChecked, setCookiesChecked] = useState(false);
  const canClose = import.meta.env.DEV;

  return (
    <DialogContent
      showCloseButton={canClose}
      onEscapeKeyDown={(event) => { if (!canClose) event.preventDefault(); }}
      onInteractOutside={(event) => { if (!canClose) event.preventDefault(); }}
      className="w-[min(calc(100vw-32px),560px)] max-h-[calc(100dvh-32px)] max-w-none overflow-y-auto overscroll-contain rounded-xl px-5 py-6 outline-none focus:outline-none focus-visible:outline-none sm:px-8 sm:py-8"
    >
      <div className="space-y-6">
        <div className="space-y-2 text-center">
          <DialogTitle>
            {t("Terms of Use, Privacy Policy, and Cookie Policy")}
          </DialogTitle>
          <DialogDescription>
            {t("To proceed, review and accept the following:")}
          </DialogDescription>
        </div>
        <div className="space-y-4 text-[13px] font-medium leading-relaxed text-content-secondary sm:text-[14px]">
          <label className="flex items-start gap-3">
            <Checkbox
              aria-label={t("Accept Terms of Use and Privacy Policy")}
              checked={termsChecked}
              onCheckedChange={(checked) => setTermsChecked(checked === true)}
              className="relative top-1"
            />
            <span>
              {t("You acknowledge that you have read, understood, and agreed to the")}{" "}
              <PolicyLink href={partner.policyUrls.termsOfUse}>
                {t("Terms of Use")}
              </PolicyLink>{" "}
              {t("and")}{" "}
              <PolicyLink href={partner.policyUrls.privacyPolicy}>
                {t("Privacy Policy")}
              </PolicyLink>
              .
            </span>
          </label>
          <label className="flex items-start gap-3">
            <Checkbox
              aria-label={t("Accept Cookie Policy")}
              checked={cookiesChecked}
              onCheckedChange={(checked) => setCookiesChecked(checked === true)}
              className="relative top-1"
            />
            <span>
              {t("This site uses cookies to ensure the best user experience. These cookies are strictly necessary or essential for optimal functionality. By using this site, you agree to the cookie policy.")}
            </span>
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button type="button" variant="secondary" onClick={onDismiss}>
            {t("Decline")}
          </Button>
          <Button type="button" onClick={onAccept} disabled={!termsChecked || !cookiesChecked}>
            {t("Accept")}
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}
