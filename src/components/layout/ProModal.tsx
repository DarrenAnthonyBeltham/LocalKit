import { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, X } from 'lucide-react';
import { clearLicense, getProStatus, verifyAndSaveLicense, type ProLicenseState } from '../../lib/license';

const CHECKOUT_URL = 'https://yourstore.gumroad.com/l/localkit-pro';

const PRO_FEATURES = [
  'Unlimited batch image compression, resizing & ZIP archives',
  'Unlimited PDF merging, range extraction & text watermarks',
  'Branding-free invoices, custom logos & local client directory',
  'ATS keyword match checker & Tailwind v3/v4 code export',
];

export default function ProModal() {
  const [open, setOpen] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<ProLicenseState>({
    isPro: false,
    key: '',
    email: '',
    verifiedAt: '',
  });

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    setStatus(getProStatus());
    const onOpen = () => {
      setError('');
      setOpen(true);
    };
    const onStatus = () => setStatus(getProStatus());

    window.addEventListener('open-pro-modal', onOpen);
    window.addEventListener('pro-status-changed', onStatus);
    return () => {
      window.removeEventListener('open-pro-modal', onOpen);
      window.removeEventListener('pro-status-changed', onStatus);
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

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await verifyAndSaveLicense(licenseKey);
      if (result.ok) {
        setLicenseKey('');
        setStatus(getProStatus());
      } else {
        setError(result.error || 'Invalid license key.');
      }
    } catch {
      setError('Could not reach license server.');
    } finally {
      setLoading(false);
    }
  }

  function isPointerOutside(e: React.PointerEvent<HTMLDialogElement>): boolean {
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
            LocalKit License
          </p>
          <h1 id="pro-modal-title" className="mt-1 text-base font-semibold tracking-tight">
            LocalKit Pro — One-Time Unlock
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Pay once (<span className="font-mono tabular-readout">$15</span>). Unlimited local processing forever.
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

      {status.isPro ? (
        <div className="mt-5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>Pro License Active</span>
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
          <ul className="mt-4 space-y-2 border-y border-zinc-200/80 dark:border-zinc-800/80 py-4 text-xs text-zinc-700 dark:text-zinc-300">
            {PRO_FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-950 dark:text-white" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <a
            href={CHECKOUT_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-md bg-zinc-950 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Buy One-Time License ($15)
          </a>

          <form onSubmit={handleVerify} className="mt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
            <label htmlFor="pro-license-key" className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Already purchased? Paste your license key
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="pro-license-key"
                autoFocus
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
