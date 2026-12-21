import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, RefreshCw, Shield } from 'lucide-react';
import { SegmentedControl, SliderField } from '../../components/ui/StudioControls';
import {
  estimatePasswordStrength,
  generateCodePassphrase,
  generatePassword,
  type GeneratedPasswordResult,
} from './passwordMath';

type GenMode = 'random' | 'groups';

export default function PasswordGeneratorWorkbench() {
  const [mode, setMode] = useState<GenMode>('random');
  const [length, setLength] = useState(20);
  const [uppercase, setUppercase] = useState(true);
  const [lowercase, setLowercase] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(true);

  const [groups, setGroups] = useState(4);
  const [groupLen, setGroupLen] = useState(4);
  const [separator, setSeparator] = useState('-');

  const [generated, setGenerated] = useState<GeneratedPasswordResult>({
    value: '',
    entropyBits: 0,
    poolSize: 0,
  });
  const [checkInput, setCheckInput] = useState('');
  const [masked, setMasked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const regenerate = useCallback(() => {
    setError('');
    try {
      const next =
        mode === 'random'
          ? generatePassword({
              length,
              uppercase,
              lowercase,
              digits,
              symbols,
              excludeAmbiguous,
            })
          : generateCodePassphrase(groups, groupLen, separator);
      setGenerated(next);
      setCheckInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate password.');
    }
  }, [mode, length, uppercase, lowercase, digits, symbols, excludeAmbiguous, groups, groupLen, separator]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  const activeTarget = checkInput.length > 0 ? checkInput : generated.value;
  const strength = useMemo(() => estimatePasswordStrength(activeTarget), [activeTarget]);

  async function handleCopy() {
    if (!generated.value) return;
    try {
      await navigator.clipboard.writeText(generated.value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('Clipboard access was denied. Select and copy manually.');
    }
  }

  const barColors = [
    'bg-red-600',
    'bg-orange-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-emerald-600',
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<GenMode>
          value={mode}
          onChange={setMode}
          ariaLabel="Generator mode"
          options={[
            { value: 'random', label: 'Random Password' },
            { value: 'groups', label: 'Grouped Code' },
          ]}
        />
        <div className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
          <Shield className="h-3.5 w-3.5" />
          <span>crypto.getRandomValues • Never saved or logged</span>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <aside className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-4 self-start">
          {mode === 'random' ? (
            <>
              <SliderField
                label="Password length"
                value={length}
                min={8}
                max={64}
                step={1}
                unit="chars"
                onChange={setLength}
              />
              <div className="space-y-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-3 text-xs">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-zinc-700 dark:text-zinc-300">Uppercase (A–Z)</span>
                  <input type="checkbox" checked={uppercase} onChange={(e) => setUppercase(e.target.checked)} />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-zinc-700 dark:text-zinc-300">Lowercase (a–z)</span>
                  <input type="checkbox" checked={lowercase} onChange={(e) => setLowercase(e.target.checked)} />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-zinc-700 dark:text-zinc-300">Digits (0–9)</span>
                  <input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} />
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-zinc-700 dark:text-zinc-300">Symbols (!@#$...)</span>
                  <input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />
                </label>
                <label className="flex items-center justify-between gap-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-2">
                  <span className="text-zinc-700 dark:text-zinc-300">Exclude ambiguous (I, l, 1, O, 0, |)</span>
                  <input type="checkbox" checked={excludeAmbiguous} onChange={(e) => setExcludeAmbiguous(e.target.checked)} />
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <SliderField label="Groups" value={groups} min={2} max={8} onChange={setGroups} />
              <SliderField label="Chars per group" value={groupLen} min={3} max={6} onChange={setGroupLen} />
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Separator</span>
                <select value={separator} onChange={(e) => setSeparator(e.target.value)} className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-white">
                  <option value="-">Hyphen (-)</option>
                  <option value=".">Dot (.)</option>
                  <option value="_">Underscore (_)</option>
                  <option value=" ">Space</option>
                </select>
              </label>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Uses random unambiguous lowercase letters and digits. No built-in dictionary wordlist is bundled.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={regenerate}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-zinc-950 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </button>
        </aside>

        <section className="space-y-4">
          <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Generated Secret (Volatile Memory Only)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMasked((m) => !m)}
                  aria-label={masked ? 'Show password' : 'Hide password'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200"
                >
                  {masked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white dark:bg-white dark:text-zinc-950"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] px-4 py-4">
              <p className="break-all font-mono text-lg sm:text-xl font-semibold tracking-wide text-zinc-950 dark:text-white select-all">
                {masked ? '•'.repeat(generated.value.length || 12) : generated.value}
              </p>
            </div>

            <p className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
              Entropy: <strong className="text-zinc-950 dark:text-white tabular-readout">{generated.entropyBits.toFixed(1)} bits</strong> (pool of {generated.poolSize} characters) — higher bits mean exponentially more guesses to brute-force.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Heuristic Strength Checker (Local Only)
              </h2>
              <span className="font-mono text-xs font-semibold text-zinc-950 dark:text-white">
                {strength.label}
              </span>
            </div>

            <input
              type="password"
              value={checkInput}
              onChange={(e) => setCheckInput(e.target.value)}
              autoComplete="off"
              placeholder="Optional: paste any password to check heuristically (never stored)"
              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-3 py-2 font-mono text-xs text-zinc-950 dark:text-white"
            />

            <div className="grid grid-cols-5 gap-1">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full ${
                    idx <= strength.score ? barColors[strength.score] : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                />
              ))}
            </div>

            {strength.hints.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-zinc-600 dark:text-zinc-400">
                {strength.hints.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}

            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Heuristic estimate only — does not use zxcvbn or check breached-password databases (no network calls).
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
