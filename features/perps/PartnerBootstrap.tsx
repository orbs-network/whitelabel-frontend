import { Button } from "@/components/ui/button";
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { TradingLoading } from "@/components/trading-loading";
import { loadPartnerChains } from './config/partners/loadChains';
import { useTranslation } from './hooks/useSafeTranslation';

export function PartnerBootstrap({ children, load = loadPartnerChains }: {
  children: ReactNode;
  load?: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    load().then(
      () => { if (active) setStatus('ready'); },
      () => { if (active) setStatus('error'); },
    );
    return () => { active = false; };
  }, [attempt, load]);

  useEffect(() => {
    if (status === 'error' && attempt > 0) retryRef.current?.focus();
  }, [attempt, status]);

  const loading = <TradingLoading label={t('Loading supported chains…')} />;
  if (status === 'loading') return loading;
  if (status === 'ready') return <Suspense fallback={loading}>{children}</Suspense>;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-base p-6 text-content">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <p role="alert">{t('Unable to load supported chains. Please try again.')}</p>
        <Button unstyled
          ref={retryRef}
          type="button"
          className="rounded bg-button-primary px-4 py-2 text-content-inverse hover:bg-button-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          onClick={() => { setStatus('loading'); setAttempt((value) => value + 1); }}
        >
          {t('Retry')}
        </Button>
      </div>
    </main>
  );
}
