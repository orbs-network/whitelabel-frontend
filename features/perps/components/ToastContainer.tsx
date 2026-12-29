import { isLocalHost } from '@/lib/local-host';
import { useEffect } from 'react';
import { useActivationMessage } from '../hooks/useActivationMessage';
import { Toaster, toast } from 'sonner';
import { CheckCircle, Clock3 } from 'lucide-react';
import { getThemeColorScheme } from '@/features/perps/config/partners';
import { useAppliedThemeColors } from '@/features/perps/hooks/useAppliedThemeColors';
import { useTranslation } from '@/features/perps/hooks/useSafeTranslation';
import { useAffiliateCodeStatus } from '@/features/perps/hooks/useAffiliateCodeStatus';
import { isPartnerApprovalPending } from '@/features/perps/config/partners/availability';

export function ToastContainer({ originPending }: { originPending: boolean }) {
  const theme = useAppliedThemeColors();
  const { t } = useTranslation();
  const { status: affiliateStatus, refetch: retryAffiliate, reportedCreator } = useAffiliateCodeStatus();
  const activation = useActivationMessage(reportedCreator);
  const showActivation = !isLocalHost(window.location.hostname) && (isPartnerApprovalPending() || affiliateStatus === "pending");
  const pending = originPending || showActivation;
  const title = showActivation ? activation.title : t("Perps connection unavailable");
  const description = showActivation ? activation.description
    : t("Access from this website could not be verified. Retrying automatically.");

  useEffect(() => {
    if (pending) return;
    if (affiliateStatus === "error") {
      const id = toast.error(t("Unable to verify the DEX ID. Please retry."), {
        duration: 10000,
        action: { label: t("Retry"), onClick: () => { void retryAffiliate(); } },
      });
      return () => { toast.dismiss(id); };
    }
  }, [affiliateStatus, pending, retryAffiliate, t]);
  useEffect(() => {
    if (!pending) return;
    const id = toast.message(title, {
      style: { left: 'auto' },
      icon: <Clock3 aria-hidden="true" size={18} className="text-accent-primary" />,
      description,
      duration: Infinity,
      dismissible: false,
      closeButton: false,
    });
    return () => { toast.dismiss(id); };
  }, [description, pending, title]);

  const toastOptions = {
    style: {
      background: 'rgb(var(--perps-surface))',
      border: '1px solid rgb(var(--perps-edge))',
      color: 'rgb(var(--perps-content))',
      fontSize: '13px',
    },
    className: 'font-sans app-toast',
  };
  return (
    <Toaster
      className='max-w-[calc(100vw-32px)]'
      position='bottom-right'
      offset={{ bottom: 'min(30dvh, var(--footer-clearance, 32px))' }}
      mobileOffset={{ bottom: 'min(40dvh, var(--footer-clearance, 16px))' }}
      theme={getThemeColorScheme(theme)}
      toastOptions={toastOptions}
      icons={{
        success: (
          <CheckCircle
            size={16}
            strokeWidth={2}
            fill="none"
            style={{ color: 'rgb(var(--perps-up))' }}
          />
        ),
      }}
      gap={8}
      expand={pending}
      visibleToasts={pending ? 2 : 1}
    />
  );
}
