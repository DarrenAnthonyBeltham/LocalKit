import { AlertTriangle, ArrowRight, CheckCircle2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  calculateCourseWeightedGrade,
  clampNumber,
  type AssessmentCategory,
} from './types';

export interface CourseWeightedTabProps {
  courseName: string;
  categories: AssessmentCategory[];
  onChangeCourseName: (name: string) => void;
  onChangeCategories: (categories: AssessmentCategory[]) => void;
  onSendToFinalSolver: (currentGrade: number, finalWeight: number) => void;
}

const PRESET_CHIPS = ['Assignments', 'Midterm', 'Lab', 'Final', 'Quiz', 'Project'] as const;

export default function CourseWeightedTab({
  courseName,
  categories,
  onChangeCourseName,
  onChangeCategories,
  onSendToFinalSolver,
}: CourseWeightedTabProps) {
  const result = calculateCourseWeightedGrade(categories);

  function updateCategory(id: string, patch: Partial<AssessmentCategory>) {
    onChangeCategories(
      categories.map((cat) => (cat.id === id ? { ...cat, ...patch } : cat))
    );
  }

  function addCategory(name = 'New Assessment') {
    const remaining = Math.max(0, Math.round((100 - result.totalWeight) * 10) / 10);
    onChangeCategories([
      ...categories,
      {
        id: crypto.randomUUID(),
        name,
        weight: remaining > 0 ? remaining : 10,
        score: 85,
      },
    ]);
  }

  function removeCategory(id: string) {
    onChangeCategories(categories.filter((cat) => cat.id !== id));
  }

  function normalizeWeightsTo100() {
    if (result.totalWeight <= 0) return;
    const factor = 100 / result.totalWeight;
    const scaled = categories.map((cat) => ({
      ...cat,
      weight: Math.round(cat.weight * factor * 10) / 10,
    }));
    const sum = scaled.reduce((acc, item) => acc + item.weight, 0);
    if (scaled.length > 0 && Math.abs(sum - 100) >= 0.05) {
      scaled[scaled.length - 1] = {
        ...scaled[scaled.length - 1],
        weight: Math.max(
          0,
          Math.round((scaled[scaled.length - 1].weight + (100 - sum)) * 10) / 10
        ),
      };
    }
    onChangeCategories(scaled);
  }

  function resetToStandardCourse() {
    onChangeCategories([
      { id: crypto.randomUUID(), name: 'Assignments', weight: 25, score: 90 },
      { id: crypto.randomUUID(), name: 'Lab', weight: 15, score: 92 },
      { id: crypto.randomUUID(), name: 'Midterm', weight: 25, score: 84 },
      { id: crypto.randomUUID(), name: 'Final', weight: 35, score: 88 },
    ]);
  }

  function handleTransferToSolver() {
    const finalCat = categories.find((cat) =>
      cat.name.toLowerCase().includes('final')
    );
    const nonFinalCats = finalCat
      ? categories.filter((cat) => cat.id !== finalCat.id)
      : categories;
    const nonFinalCalc = calculateCourseWeightedGrade(nonFinalCats);
    const targetWeight = finalCat
      ? clampNumber(finalCat.weight, 1, 100)
      : result.weightDelta > 0
        ? clampNumber(result.weightDelta, 1, 100)
        : 30;
    const preFinalAvg =
      nonFinalCalc.totalWeight > 0
        ? Math.round(nonFinalCalc.normalizedGrade * 100) / 100
        : Math.round(result.normalizedGrade * 100) / 100;
    onSendToFinalSolver(preFinalAvg, targetWeight);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1">
              <label
                htmlFor="course-weighted-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400"
              >
                Course Title
              </label>
              <input
                id="course-weighted-name"
                type="text"
                value={courseName}
                onChange={(e) => onChangeCourseName(e.target.value)}
                placeholder="e.g. CS 301 — Algorithms"
                className="mt-1.5 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-1.5 text-sm font-medium text-zinc-950 dark:text-white outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetToStandardCourse}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Weights</span>
              </button>
              <button
                type="button"
                onClick={() => addCategory()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Quick Add:
            </span>
            {PRESET_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => addCategory(chip)}
                className="rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2 py-0.5 font-mono text-[11px] text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                +{chip}
              </button>
            ))}
          </div>
        </div>

        {!result.isWeightExact && (
          <div
            role="status"
            className="flex flex-col gap-2.5 rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="text-xs">
                <p className="font-semibold text-amber-950 dark:text-amber-200">
                  Category weights sum to{' '}
                  <span className="font-mono tabular-readout">
                    {result.totalWeight.toFixed(1)}%
                  </span>{' '}
                  (expected 100.0%)
                </p>
                <p className="mt-0.5 text-amber-800/90 dark:text-amber-300/85">
                  {result.weightDelta > 0
                    ? `${result.weightDelta.toFixed(1)}% remaining unallocated. Normalized average reflects your graded work so far.`
                    : `${Math.abs(result.weightDelta).toFixed(1)}% over 100%. Reduce weights or normalize proportionally.`}
                </p>
              </div>
            </div>
            {result.totalWeight > 0 && (
              <button
                type="button"
                onClick={normalizeWeightsTo100}
                className="inline-flex h-7 shrink-0 items-center justify-center rounded-md border border-amber-400/70 dark:border-amber-500/50 bg-white dark:bg-[#111113] px-2.5 font-mono text-[11px] font-medium text-amber-900 dark:text-amber-200 transition-colors hover:bg-amber-100 dark:hover:bg-amber-950/50"
              >
                Normalize to 100%
              </button>
            )}
          </div>
        )}

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
          <div className="hidden grid-cols-12 gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400 sm:grid">
            <div className="col-span-5">Assessment Category</div>
            <div className="col-span-2 text-right">Weight %</div>
            <div className="col-span-2 text-right">Score %</div>
            <div className="col-span-2 text-right">Weighted</div>
            <div className="col-span-1 text-right">Del</div>
          </div>

          {categories.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No assessment categories yet. Click Add Category to begin.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {categories.map((cat, idx) => {
                const contribution = result.contributions[idx]?.contribution ?? 0;
                return (
                  <div
                    key={cat.id}
                    className="grid grid-cols-1 gap-2.5 px-4 py-3 sm:grid-cols-12 sm:items-center sm:gap-2"
                  >
                    <div className="sm:col-span-5">
                      <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                        Category
                      </label>
                      <input
                        type="text"
                        aria-label={`Category ${idx + 1} name`}
                        value={cat.name}
                        onChange={(e) =>
                          updateCategory(cat.id, { name: e.target.value })
                        }
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:col-span-6 sm:grid-cols-6 sm:items-center">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Weight %
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          step={0.5}
                          aria-label={`${cat.name || 'Category'} weight percentage`}
                          value={cat.weight}
                          onChange={(e) =>
                            updateCategory(cat.id, {
                              weight: clampNumber(Number(e.target.value), 0, 200),
                            })
                          }
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Score %
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          step={0.1}
                          aria-label={`${cat.name || 'Category'} score percentage`}
                          value={cat.score}
                          onChange={(e) =>
                            updateCategory(cat.id, {
                              score: clampNumber(Number(e.target.value), 0, 200),
                            })
                          }
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                        />
                      </div>

                      <div className="flex flex-col justify-center sm:col-span-2 sm:text-right">
                        <span className="font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Weighted
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-readout text-zinc-900 dark:text-zinc-100">
                          +{contribution.toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeCategory(cat.id)}
                        aria-label={`Remove ${cat.name || 'category'}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-zinc-400 transition-colors hover:border-zinc-200 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:border-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <aside className="space-y-4 lg:col-span-4">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Live Weighted Total
            </span>
            {result.isWeightExact ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                100% Balanced
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                {result.totalWeight.toFixed(1)}% Sum
              </span>
            )}
          </div>

          <div className="mt-3 flex items-baseline justify-between gap-3">
            <div className="font-mono text-4xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
              {result.weightedTotal.toFixed(2)}%
            </div>
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-1.5 text-center">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Letter
              </div>
              <div className="font-mono text-lg font-semibold tabular-readout text-zinc-950 dark:text-white">
                {result.estimatedLetter}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Normalized Avg
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                {result.normalizedGrade.toFixed(2)}%
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Allocated Weight
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                {result.totalWeight.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              <span>Earned Points Breakdown</span>
              <span className="tabular-readout">{result.weightedTotal.toFixed(1)} / 100</span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100 dark:bg-zinc-900">
              {result.contributions.map((item, idx) => {
                const widthPct = Math.max(0, Math.min(100, item.contribution));
                if (widthPct <= 0) return null;
                const shades = [
                  'bg-zinc-950 dark:bg-white',
                  'bg-zinc-700 dark:bg-zinc-300',
                  'bg-zinc-500 dark:bg-zinc-500',
                  'bg-zinc-400 dark:bg-zinc-600',
                  'bg-zinc-300 dark:bg-zinc-700',
                ];
                return (
                  <div
                    key={item.id}
                    style={{ width: `${widthPct}%` }}
                    title={`${item.name}: +${item.contribution.toFixed(2)}%`}
                    className={`h-full transition-[width] duration-150 ${shades[idx % shades.length]}`}
                  />
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleTransferToSolver}
            className="mt-5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 text-xs font-medium text-zinc-900 transition-colors hover:border-zinc-400 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-900"
          >
            <span>Send Pre-Final Avg to Exam Solver</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>
    </div>
  );
}
