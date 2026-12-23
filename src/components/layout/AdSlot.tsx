import { useEffect, useRef, useState } from 'react';
import { getProStatus, openProModal } from '../../lib/license';
import { getMonetizationConfig } from '../../lib/monetization';

interface AdSlotProps {
  slotId?: string;
  placement?: 'footer' | 'in-content';
  format?: 'auto' | 'horizontal' | 'rectangle' | 'fluid';
  className?: string;
}

export default function AdSlot({
  slotId,
  placement = 'footer',
  format = 'auto',
  className = '',
}: AdSlotProps) {
  const config = getMonetizationConfig();
  const configuredSlot =
    placement === 'in-content'
      ? config.adsenseInContentSlot
      : config.adsenseFooterSlot;
  const effectiveSlot = (slotId ?? configuredSlot).trim();
  const [hideForPaidPro, setHideForPaidPro] = useState(false);
  const [adStatus, setAdStatus] = useState<'pending' | 'filled' | 'unfilled'>('pending');
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    const sync = () => {
      const status = getProStatus();
      setHideForPaidPro(status.isPro && status.source === 'license');
    };
    sync();
    window.addEventListener('pro-status-changed', sync);
    return () => window.removeEventListener('pro-status-changed', sync);
  }, []);

  useEffect(() => {
    if (hideForPaidPro) return;
    if (!config.adsenseClient || !effectiveSlot) return;

    const insEl = insRef.current;
    if (!insEl) return;

    const syncAdStatus = () => {
      const state = insEl.getAttribute('data-ad-status');
      if (state === 'filled') {
        setAdStatus('filled');
      } else if (state === 'unfilled') {
        setAdStatus('unfilled');
      }
    };

    const observer = new MutationObserver(syncAdStatus);
    observer.observe(insEl, { attributes: true, attributeFilter: ['data-ad-status'] });

    if (!pushedRef.current) {
      pushedRef.current = true;
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        setAdStatus('unfilled');
      }
    }

    syncAdStatus();
    const fallbackTimer = window.setTimeout(() => {
      const state = insEl.getAttribute('data-ad-status');
      if (state !== 'filled' && insEl.childElementCount === 0) {
        setAdStatus('unfilled');
      }
    }, 6000);

    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [hideForPaidPro, config.adsenseClient, effectiveSlot]);

  if (hideForPaidPro) {
    return null;
  }

  const isLiveConfigured = Boolean(config.adsenseClient && effectiveSlot);

  if (!isLiveConfigured && !config.isDev) {
    return null;
  }

  if (isLiveConfigured && adStatus === 'unfilled') {
    return null;
  }

  const envHint =
    placement === 'in-content'
      ? 'PUBLIC_ADSENSE_INCONTENT_SLOT'
      : 'PUBLIC_ADSENSE_FOOTER_SLOT';

  if (!isLiveConfigured && config.isDev) {
    return (
      <aside
        aria-label="Advertisement"
        className={`no-print mx-auto w-full rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111113]/80 p-3 ${className}`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            Advertisement • {placement === 'in-content' ? 'In-Content' : 'Footer'}
          </span>
          <button
            type="button"
            onClick={() => openProModal()}
            className="font-mono text-[10px] text-zinc-500 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-white"
          >
            Remove ads with Pro
          </button>
        </div>
        <div
          className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#09090B]/70 px-4 py-3 text-center ${
            placement === 'in-content' ? 'min-h-[120px]' : 'min-h-[90px]'
          }`}
        >
          <p className="font-mono text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
            Google AdSense {placement === 'in-content' ? 'In-Content' : 'Footer'} Slot (Dev Preview)
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            Set PUBLIC_ADSENSE_CLIENT and {envHint} in .env to serve live ads
          </p>
        </div>
      </aside>
    );
  }

  const isFilled = adStatus === 'filled';
  const reservedHeightClass =
    placement === 'in-content'
      ? 'min-h-[120px] sm:min-h-[100px]'
      : 'min-h-[100px]';

  return (
    <aside
      aria-label="Advertisement"
      className={
        isFilled
          ? `no-print ad-slot-frame mx-auto w-full rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111113]/80 p-3 ${className}`
          : `no-print ad-slot-frame mx-auto w-full ${reservedHeightClass} ${className}`
      }
    >
      {isFilled && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
            Advertisement
          </span>
          <button
            type="button"
            onClick={() => openProModal()}
            className="font-mono text-[10px] text-zinc-500 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-white"
          >
            Remove ads with Pro
          </button>
        </div>
      )}

      <div className={`w-full overflow-hidden ${reservedHeightClass}`}>
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          style={{ display: 'block', backgroundColor: 'transparent' }}
          data-ad-client={config.adsenseClient}
          data-ad-slot={effectiveSlot}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
