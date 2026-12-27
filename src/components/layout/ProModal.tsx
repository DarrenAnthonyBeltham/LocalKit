import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, SyntheticEvent } from 'react';
import { Check, CheckCircle2, Clock, PlayCircle, Sparkles, X } from 'lucide-react';
import {
  AD_PASS_DAILY_LIMIT,
  AD_PASS_DURATION_MINUTES,
  clearAdProPass,
  clearLicense,
  getProStatus,
  getRemainingPassMinutes,
  grantTemporaryAdProPass,
  revalidateStoredLicenseIfDue,
  verifyAndSaveLicense,
  type ProLicenseState,
} from '../../lib/license';
import { trackEvent } from '../../lib/analytics';
import { getMonetizationConfig, requestGoogleRewardedAd } from '../../lib/monetization';

const PRO_FEATURES = [
  'Ad-free workspace across all 35 local browser utilities',
  'Unlimited exports (.docx, receipt PDFs, multi-card sheets, ZIP packs & bulk .ics)',
  'Unlimited batches, flashcard decks, job pipelines, budgets & offer comparisons',
  'Custom branding, encrypted Vault backups & zero server uploads',
];

export default function ProModal() {
  const config = getMonetizationConfig();
  const [open, setOpen] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [devCountdown, setDevCountdown] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [adNotice, setAdNotice] = useState('');
  const [status, setStatus] = useState<ProLicenseState>({
    isPro: false,
    source: 'none',
    key: '',
    email: '',
    verifiedAt: '',
    expiresAt: '',
    passesUsedToday: 0,
    dailyLimit: AD_PASS_DAILY_LIMIT,
  });

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const devTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const win = window as Window & {
      __lkProModalMounted?: boolean;
      __lkPendingProModal?: boolean;
      __lkClearShellBuffers?: (kind: 'palette' | 'pro') => void;
    };
    win.__lkProModalMounted = true;
    setStatus(getProStatus());
    void revalidateStoredLicenseIfDue();
    win.__lkClearShellBuffers?.('pro');
    if (win.__lkPendingProModal) {
      win.__lkPendingProModal = false;
      setOpen(true);
    }
    const onOpen = () => {
      setError('');
      setAdNotice('');
      setStatus(getProStatus());
      setOpen(true);
      trackEvent('pro_modal_open');
    };
    const onStatus = () => setStatus(getProStatus());

    window.addEventListener('open-pro-modal', onOpen);
    window.addEventListener('pro-status-changed', onStatus);
    return () => {
      window.removeEventListener('open-pro-modal', onOpen);
      window.removeEventListener('pro-status-changed', onStatus);
      if (devTimerRef.current !== null) {
        window.clearInterval(devTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleVerify(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setAdNotice('');
    setLoading(true);
    try {
      const result = await verifyAndSaveLicense(licenseKey);
      if (result.ok) {
        setLicenseKey('');
        setStatus(getProStatus());
        trackEvent('pro_license_activated');
      } else {
        setError(result.error || 'Invalid license key.');
      }
    } catch {
      setError('Could not reach license server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleWatchRewardedAd() {
    setError('');
    setAdNotice('');
    const current = getProStatus();
    if (current.passesUsedToday >= current.dailyLimit) {
      setError(`Daily limit reached (${current.dailyLimit}/${current.dailyLimit} ad passes used today).`);
      return;
    }

    if (config.gptRewardedSlot) {
      setAdLoading(true);
      try {
        const outcome = await requestGoogleRewardedAd(config.gptRewardedSlot);
        if (outcome.granted) {
          const granted = grantTemporaryAdProPass();
          setStatus(granted.state);
          if (granted.ok) {
            setAdNotice(`Temporary Pro Pass unlocked for ${AD_PASS_DURATION_MINUTES} minutes.`);
            trackEvent('rewarded_ad_granted');
          } else {
            setError(granted.error || 'Could not activate Pro Pass.');
          }
        } else if (outcome.reason === 'dismissed') {
          setError('Ad closed before completion. Finish watching the short ad to unlock the pass.');
        } else {
          setError('No rewarded ad is available right now. Please disable ad blockers or try again later.');
        }
      } finally {
        setAdLoading(false);
      }
      return;
    }

    if (config.isDev) {
      setAdLoading(true);
      setDevCountdown(5);
      if (devTimerRef.current !== null) {
        window.clearInterval(devTimerRef.current);
      }
      devTimerRef.current = window.setInterval(() => {
        setDevCountdown((prev) => {
          if (prev === null || prev <= 1) {
            if (devTimerRef.current !== null) {
              window.clearInterval(devTimerRef.current);
              devTimerRef.current = null;
            }
            const granted = grantTemporaryAdProPass();
            setStatus(granted.state);
            setAdLoading(false);
            if (granted.ok) {
              setAdNotice(`Dev preview complete: ${AD_PASS_DURATION_MINUTES}-minute Pro Pass active.`);
            } else {
              setError(granted.error || 'Daily limit reached.');
            }
            return null;
          }
          return prev - 1;
        });
      }, 1000);
      return;
    }

    setError('Rewarded ads are not configured yet. Set PUBLIC_GPT_REWARDED_SLOT with a Google Ad Manager Rewarded Ad unit.');
  }

  function isPointerOutside(e: ReactPointerEvent<HTMLDialogElement>): boolean {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  }

  const remainingPasses = Math.max(0, status.dailyLimit - status.passesUsedToday);
  const remainingMinutes = getRemainingPassMinutes(status.expiresAt);
  const rewardedAvailable = Boolean(config.gptRewardedSlot || config.isDev);
  const hasAnnualPlan = Boolean(config.proAnnualCheckoutUrl);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="pro-modal-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setOpen(false)}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutsideRef.current && isPointerOutside(e)) {
          setOpen(false);
        }
      }}
      className="no-print m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5 text-zinc-950 dark:text-zinc-100 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            LocalKit Pro
          </p>
          <h2 id="pro-modal-title" className="mt-1 text-base font-semibold tracking-tight">
            Unlock All Pro Features
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Go ad-free and unlock unlimited local exports across all 35 utilities. Regional PPP pricing applies at checkout.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close Pro modal"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {status.isPro && status.source === 'license' ? (
        <div className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              Pro {status.plan === 'annual' ? 'Annual' : 'Lifetime'} Active (Ad-Free)
            </span>
          </div>
          {status.email && (
            <p className="mt-1 font-mono text-xs text-zinc-600 dark:text-zinc-300">{status.email}</p>
          )}
          <button
            type="button"
            onClick={() => clearLicense()}
            className="mt-4 text-xs font-medium text-red-600 hover:underline dark:text-red-400"
          >
            Deactivate on this browser
          </button>
        </div>
      ) : (
        <>
          {status.isPro && status.source === 'ad-pass' && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Temporary Pro Pass Active</span>
                </div>
                <span className="font-mono text-[11px] tabular-readout text-emerald-700 dark:text-emerald-400">
                  ~{remainingMinutes}m left
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                <span>
                  {status.passesUsedToday}/{status.dailyLimit} daily passes used
                </span>
                <button
                  type="button"
                  onClick={() => clearAdProPass()}
                  className="text-zinc-500 hover:text-zinc-950 hover:underline dark:hover:text-white"
                >
                  End pass early
                </button>
              </div>
            </div>
          )}

          <ul className="mt-4 space-y-2 border-y border-zinc-200/80 dark:border-zinc-800/80 py-3.5 text-xs text-zinc-700 dark:text-zinc-300">
            {PRO_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-950 dark:text-white" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          {hasAnnualPlan ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-lg border-2 border-zinc-950 dark:border-white bg-zinc-50/70 dark:bg-[#09090B]/70 p-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    Early-Bird Lifetime
                  </p>
                  <p className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
                      {config.proPriceLabel}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">once</span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    One payment forever, including future tools.
                  </p>
                </div>
                <a
                  href={config.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackEvent('pro_checkout_click', { plan: 'lifetime' })}
                  className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1 rounded-md bg-zinc-950 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Buy Lifetime</span>
                </a>
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-[#09090B]/40 p-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    Annual Pro
                  </p>
                  <p className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
                      {config.proAnnualPriceLabel}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Support ongoing updates, cancel anytime.
                  </p>
                </div>
                <a
                  href={config.proAnnualCheckoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackEvent('pro_checkout_click', { plan: 'annual' })}
                  className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] text-xs font-medium text-zinc-950 transition-colors hover:border-zinc-500 dark:text-white"
                >
                  Subscribe Yearly
                </a>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex items-end justify-between gap-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/70 px-3.5 py-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Early-Bird Lifetime
                </p>
                <p className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
                    {config.proPriceLabel}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">one-time</span>
                </p>
              </div>
              <p className="max-w-[11rem] text-right text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                Regional pricing applied automatically at checkout. Includes all future tools.
              </p>
            </div>
          )}

          <div className="mt-3 space-y-2.5">
            {!hasAnnualPlan && (
              <a
                href={config.checkoutUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackEvent('pro_checkout_click', { plan: 'lifetime' })}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Get Lifetime Pro — {config.proPriceLabel}</span>
              </a>
            )}

            {status.source !== 'ad-pass' && rewardedAvailable && (
              <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B]/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    Try Pro Free via Rewarded Ad
                  </span>
                  <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                    {remainingPasses}/{status.dailyLimit} left today
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Watch one short Google rewarded ad to unlock all Pro features for {AD_PASS_DURATION_MINUTES} minutes.
                </p>
                <button
                  type="button"
                  disabled={adLoading || remainingPasses <= 0 || !rewardedAvailable}
                  onClick={() => void handleWatchRewardedAd()}
                  className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] px-3 text-xs font-medium text-zinc-950 transition-colors hover:border-zinc-500 disabled:opacity-50 dark:text-white dark:hover:border-zinc-500"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>
                    {devCountdown !== null
                      ? `Simulating Rewarded Ad (${devCountdown}s)...`
                      : adLoading
                        ? 'Loading Google Rewarded Ad...'
                        : remainingPasses <= 0
                          ? 'Daily Ad Pass Limit Reached'
                          : !rewardedAvailable
                            ? 'Rewarded Ad Slot Not Configured'
                            : `Watch Ad — Unlock ${AD_PASS_DURATION_MINUTES}m Pro Pass`}
                  </span>
                </button>
              </div>
            )}
          </div>

          {adNotice && (
            <p role="status" className="mt-2.5 font-mono text-xs text-emerald-600 dark:text-emerald-400">
              {adNotice}
            </p>
          )}

          <form onSubmit={handleVerify} className="mt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pro-license-key" className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                No account needed — paste your Gumroad license key
              </label>
              <a
                href="/teams"
                className="shrink-0 font-mono text-[10px] text-zinc-500 underline hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                Teams / B2B
              </a>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                id="pro-license-key"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                required
                className="flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 font-mono text-xs text-zinc-950 dark:text-white outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-8 items-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] px-3.5 text-xs font-medium text-zinc-950 transition-colors hover:border-zinc-400 dark:text-white dark:hover:border-zinc-600 disabled:opacity-50"
              >
                {loading ? '...' : 'Activate'}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-2 font-mono text-xs text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
          </form>
        </>
      )}
    </dialog>
  );
}
