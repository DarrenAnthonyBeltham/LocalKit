import { useEffect, useRef, useState } from 'react';
import { getProStatus, openProModal } from '../../lib/license';
import { getMonetizationConfig } from '../../lib/monetization';

interface AdSlotProps {
  slotId?: string;
  format?: 'auto' | 'horizontal' | 'rectangle';
  className?: string;
}

export default function AdSlot({ slotId, format = 'horizontal', className = '' }: AdSlotProps) {
  const config = getMonetizationConfig();
  const effectiveSlot = (slotId ?? config.adsenseFooterSlot).trim();
  const [hideForPaidPro, setHideForPaidPro] = useState(false);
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
    if (pushedRef.current) return;
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {}
  }, [hideForPaidPro, config.adsenseClient, effectiveSlot]);

  if (hideForPaidPro) {
    return null;
  }

  const isLiveConfigured = Boolean(config.adsenseClient && effectiveSlot);

  if (!isLiveConfigured && !config.isDev) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`no-print mx-auto w-full rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111113]/80 p-3 ${className}`}
    >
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

      {isLiveConfigured ? (
        <div className="min-h-[90px] w-full overflow-hidden">
          <ins
            className="adsbygoogle block min-h-[90px] w-full"
            data-ad-client={config.adsenseClient}
            data-ad-slot={effectiveSlot}
            data-ad-format={format}
            data-full-width-responsive="true"
          />
        </div>
      ) : (
        <div className="flex min-h-[90px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#09090B]/70 px-4 py-3 text-center">
          <p className="font-mono text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
            Google AdSense Slot (Dev Preview)
          </p>
          <p className="mt-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            Set PUBLIC_ADSENSE_CLIENT and PUBLIC_ADSENSE_FOOTER_SLOT in .env to serve live ads
          </p>
        </div>
      )}
    </aside>
  );
}
