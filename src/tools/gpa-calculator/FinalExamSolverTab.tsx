import { AlertCircle, CheckCircle2, Flame, Sparkles } from 'lucide-react';
import { SliderField } from '../../components/ui/StudioControls';
import {
  clampNumber,
  solveFinalExamScore,
  type FinalExamInput,
  type FinalFeasibility,
} from './types';

export interface FinalExamSolverTabProps {
  value: FinalExamInput;
  onChange: (next: FinalExamInput) => void;
}

function getFeasibilityBadgeStyle(feasibility: FinalFeasibility): string {
  if (feasibility === 'Achievable') {
    return 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300';
  }
  if (feasibility === 'Stretch') {
    return 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300';
  }
  return 'border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300';
}

function FeasibilityBadge({ feasibility }: { feasibility: FinalFeasibility }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${getFeasibilityBadgeStyle(feasibility)}`}
    >
      {feasibility === 'Achievable' && <CheckCircle2 className="h-3.5 w-3.5" />}
      {feasibility === 'Stretch' && <Flame className="h-3.5 w-3.5" />}
      {feasibility === 'Needs Extra Credit' && <AlertCircle className="h-3.5 w-3.5" />}
      <span>{feasibility}</span>
    </span>
  );
}

export default function FinalExamSolverTab({
  value,
  onChange,
}: FinalExamSolverTabProps) {
  const result = solveFinalExamScore(value);

  function updateField<K extends keyof FinalExamInput>(
    key: K,
    nextVal: FinalExamInput[K]
  ) {
    onChange({ ...value, [key]: nextVal });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
                What Do I Need on the Final?
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Solve the exact final exam score required to hit your target course grade.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="solver-current-grade"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Current Grade (Before Final)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="solver-current-grade"
                    type="number"
                    min={0}
                    max={150}
                    step={0.1}
                    value={value.currentGrade}
                    onChange={(e) =>
                      updateField(
                        'currentGrade',
                        clampNumber(Number(e.target.value), 0, 150)
                      )
                    }
                    className="w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    %
                  </span>
                </div>
              </div>
              <SliderField
                label="Adjust Current Grade"
                value={clampNumber(value.currentGrade, 0, 110)}
                min={0}
                max={110}
                step={0.5}
                unit="%"
                onChange={(next) => updateField('currentGrade', next)}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="solver-final-weight"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Final Exam Weight
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="solver-final-weight"
                    type="number"
                    min={0.5}
                    max={100}
                    step={0.5}
                    value={value.finalWeight}
                    onChange={(e) =>
                      updateField(
                        'finalWeight',
                        clampNumber(Number(e.target.value), 0, 100)
                      )
                    }
                    className="w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    %
                  </span>
                </div>
              </div>
              <SliderField
                label="Adjust Final Weight"
                value={clampNumber(value.finalWeight, 1, 100)}
                min={1}
                max={100}
                step={1}
                unit="%"
                onChange={(next) => updateField('finalWeight', next)}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="solver-desired-grade"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Desired Course Grade
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="solver-desired-grade"
                    type="number"
                    min={0}
                    max={120}
                    step={0.1}
                    value={value.desiredGrade}
                    onChange={(e) =>
                      updateField(
                        'desiredGrade',
                        clampNumber(Number(e.target.value), 0, 120)
                      )
                    }
                    className="w-20 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                  />
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    %
                  </span>
                </div>
              </div>
              <SliderField
                label="Adjust Desired Grade"
                value={clampNumber(value.desiredGrade, 50, 105)}
                min={50}
                max={105}
                step={0.5}
                unit="%"
                onChange={(next) => updateField('desiredGrade', next)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 lg:col-span-7">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5">
          {!result.isValid ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{result.validationError}</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Required Final Exam Score
                </span>
                <FeasibilityBadge feasibility={result.feasibility} />
              </div>

              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
                <div className="font-mono text-4xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white sm:text-5xl">
                  {result.requiredScore.toFixed(2)}%
                </div>

                <div className="text-right">
                  <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    Pre-Final Contribution
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-readout text-zinc-900 dark:text-zinc-100">
                    {result.currentContribution.toFixed(2)} pts /{' '}
                    {(100 - value.finalWeight).toFixed(1)} pts
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {result.alreadySecured ? (
                  <>
                    Target already secured. Even scoring 0% on the final leaves you at{' '}
                    <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {result.minPossibleGrade.toFixed(2)}%
                    </span>
                    .
                  </>
                ) : result.feasibility === 'Achievable' ? (
                  <>
                    You need{' '}
                    <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {result.requiredScore.toFixed(2)}%
                    </span>{' '}
                    on your{' '}
                    <span className="font-mono tabular-readout">
                      {value.finalWeight.toFixed(1)}%
                    </span>{' '}
                    final exam to finish with{' '}
                    <span className="font-mono tabular-readout">
                      {value.desiredGrade.toFixed(1)}%
                    </span>
                    .
                  </>
                ) : result.feasibility === 'Stretch' ? (
                  <>
                    High target: you need{' '}
                    <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {result.requiredScore.toFixed(2)}%
                    </span>{' '}
                    on the final (between 85% and 100%). Scoring 100% yields{' '}
                    <span className="font-mono tabular-readout">
                      {result.maxPossibleGrade.toFixed(2)}%
                    </span>
                    .
                  </>
                ) : (
                  <>
                    Exceeds 100% on the final exam. With a 100% score, your maximum possible course grade is{' '}
                    <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                      {result.maxPossibleGrade.toFixed(2)}%
                    </span>{' '}
                    without extra credit.
                  </>
                )}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Floor (0% Final)
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {result.minPossibleGrade.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Ceiling (100% Final)
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {result.maxPossibleGrade.toFixed(2)}%
                  </div>
                </div>
                <div className="col-span-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3 sm:col-span-1">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Delta from Current
                  </div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                    {result.requiredScore - value.currentGrade >= 0 ? '+' : ''}
                    {(result.requiredScore - value.currentGrade).toFixed(1)}%
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {result.isValid && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
                <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Target Score Scenarios
                </h3>
              </div>
              <span className="font-mono text-[10px] text-zinc-400">
                Click row to apply target
              </span>
            </div>

            <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
              {result.targets.map((row) => {
                const isSelected = Math.abs(row.targetGrade - value.desiredGrade) < 0.05;
                return (
                  <button
                    key={row.targetGrade}
                    type="button"
                    onClick={() => updateField('desiredGrade', row.targetGrade)}
                    className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-zinc-100 dark:bg-zinc-900'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                    }`}
                  >
                    <span className="font-mono font-medium tabular-readout text-zinc-900 dark:text-zinc-100">
                      Target {row.targetGrade}%
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {row.requiredScore.toFixed(1)}% needed
                      </span>
                      <FeasibilityBadge feasibility={row.feasibility} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
