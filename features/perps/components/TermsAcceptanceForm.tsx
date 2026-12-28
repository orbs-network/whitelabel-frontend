import { useState } from "react";
import { useTranslation } from "@/features/perps/hooks/useSafeTranslation";
import { partner } from "@/features/perps/config/partners";
import type { TermsReferralState } from "@/features/perps/hooks/useTermsReferral";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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

interface TermsAcceptanceFormProps {
  accepted: boolean;
  canClose: boolean;
  referral: TermsReferralState;
  switchChainName?: string;
  pending: boolean;
  disabled: boolean;
  onSubmit: () => void;
  onDismiss: () => void;
}

export function TermsAcceptanceForm({
  accepted, canClose, referral, switchChainName, pending, disabled,
  onSubmit, onDismiss,
}: TermsAcceptanceFormProps) {
  const { t } = useTranslation();
  const [termsChecked, setTermsChecked] = useState(accepted);
  const [cookiesChecked, setCookiesChecked] = useState(accepted);
  function getNotice() {
    switch (referral.status) {
      case "error": return t("Unable to verify the referral code. Please retry.");
      case "linked": return t("Your wallet is linked to {{code}}.", { code: referral.linkedCode });
    }
  }

  const notice = getNotice();
  const lookupFailed = referral.status === "error";
  function actionLabel() {
    if (lookupFailed) return t("Retry");
    if (switchChainName) return `${t("Switch to")} ${switchChainName}`;
    if (referral.status === "unlinked") return t("Sign");
    return accepted ? t("Continue") : t("Accept");
  }

  return (
    <DialogContent
      showCloseButton={import.meta.env.DEV && canClose}
      onEscapeKeyDown={(event) => { if (!canClose) event.preventDefault(); }}
      onInteractOutside={(event) => { if (!canClose) event.preventDefault(); }}
      className="w-[min(calc(100vw-32px),560px)] max-h-[calc(100dvh-32px)] max-w-none overflow-y-auto overscroll-contain rounded-xl px-5 py-6 outline-none focus:outline-none focus-visible:outline-none sm:px-8 sm:py-8"
    >
      {referral.status === "loading" ? (
        <TermsSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="space-y-2 text-center">
            <DialogTitle>
              {t("Terms of Use, Privacy Policy, and Cookie Policy")}
            </DialogTitle>
            <DialogDescription>
              {accepted ? t("Terms accepted") : t("To proceed, review and accept the following:")}
            </DialogDescription>
          </div>

          <div className="space-y-4 text-[13px] font-medium leading-relaxed text-content-secondary sm:text-[14px]">
            <label className="flex items-start gap-3">
              <Checkbox
                aria-label={t("Accept Terms of Use and Privacy Policy")}
                checked={termsChecked}
                onCheckedChange={(checked) => setTermsChecked(checked === true)}
                disabled={accepted || pending}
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
                disabled={accepted || pending}
                className="relative top-1"
              />
              <span>
                {t("This site uses cookies to ensure the best user experience. These cookies are strictly necessary or essential for optimal functionality. By using this site, you agree to the cookie policy.")}
              </span>
            </label>
          </div>

          {notice && (
            <div aria-live="polite" className="break-words text-sm text-content-secondary">
              {notice}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onDismiss}
              disabled={pending}
            >
              {accepted ? t("Cancel") : t("Decline")}
            </Button>
            <Button
              type="button"
              onClick={onSubmit}
              isLoading={pending}
              disabled={disabled || (!lookupFailed && (!termsChecked || !cookiesChecked))}
            >
              {actionLabel()}
            </Button>
          </div>
        </div>
      )}
    </DialogContent>
  );
}

function TermsSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6" aria-busy="true">
      <DialogTitle className="sr-only">{t("Terms of Use, Privacy Policy, and Cookie Policy")}</DialogTitle>
      <DialogDescription className="sr-only">{t("Loading...")}</DialogDescription>
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-5 w-4/5 bg-edge" />
        <Skeleton className="h-4 w-3/5 bg-edge" />
      </div>
      <div className="space-y-5">
        {[2, 3].map(lines => (
          <div key={lines} className="flex gap-3">
            <Skeleton className="size-4 rounded bg-edge" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-3.5 bg-edge" />
              {lines === 3 && <Skeleton className="h-3.5 bg-edge" />}
              <Skeleton className="h-3.5 w-2/3 bg-edge" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Skeleton className="h-9 rounded-[var(--control-radius)] bg-edge" />
        <Skeleton className="h-9 rounded-[var(--control-radius)] bg-edge" />
      </div>
    </div>
  );
}
