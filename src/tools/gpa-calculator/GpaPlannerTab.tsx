import {
  AlertCircle,
  CheckCircle2,
  Flame,
  FolderOpen,
  Lock,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import type { SavedRecord } from '../../lib/storage';
import {
  calculateGpaAndTarget,
  clampNumber,
  convertPlannerScale,
  findClosestLetterForPoints,
  formatScaleValue,
  normalizeGpaWorkbenchState,
  type GpaPlannerInput,
  type GpaScaleId,
  type GradeInputMode,
  type SemesterCourse,
  type TargetBaselineMode,
  type TargetGpaFeasibility,
} from './types';

export interface GpaPlannerTabProps {
  planner: GpaPlannerInput;
  isPro: boolean;
  savedSemesters: SavedRecord[];
  snapshotName: string;
  onChangeSnapshotName: (name: string) => void;
  onChangePlanner: (next: GpaPlannerInput) => void;
  onSaveSemester: () => void;
  onLoadSemester: (record: SavedRecord) => void;
  onDeleteSemester: (id: string) => void;
  onOpenProModal: () => void;
}

const SCALE_OPTIONS: readonly { value: GpaScaleId; label: string }[] = [
  { value: '4.0', label: '4.0' },
  { value: '4.3', label: '4.3' },
  { value: '5.0', label: '5.0' },
  { value: '7.0', label: '7.0 AU' },
  { value: '10.0', label: '10.0' },
  { value: 'de-5', label: '1–5 DE' },
  { value: '100', label: '100%' },
];

const BASELINE_OPTIONS: readonly { value: TargetBaselineMode; label: string }[] = [
  { value: 'with-semester', label: 'After This Term' },
  { value: 'prior-only', label: 'From Prior Only' },
];

function getTargetBadgeClass(feasibility: TargetGpaFeasibility): string {
  if (feasibility === 'Already Met' || feasibility === 'Achievable') {
    return 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300';
  }
  if (feasibility === 'Stretch') {
    return 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300';
  }
  return 'border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300';
}

export default function GpaPlannerTab({
  planner,
  isPro,
  savedSemesters,
  snapshotName,
  onChangeSnapshotName,
  onChangePlanner,
  onSaveSemester,
  onLoadSemester,
  onDeleteSemester,
  onOpenProModal,
}: GpaPlannerTabProps) {
  const result = calculateGpaAndTarget(planner);
  const scaleMeta = result.scale;

  function updateCourse(id: string, patch: Partial<SemesterCourse>) {
    onChangePlanner({
      ...planner,
      courses: planner.courses.map((course) =>
        course.id === id ? { ...course, ...patch } : course
      ),
    });
  }

  function addCourse() {
    const defaultOpt = scaleMeta.options[1] ?? scaleMeta.options[0];
    onChangePlanner({
      ...planner,
      courses: [
        ...planner.courses,
        {
          id: crypto.randomUUID(),
          name: `Course ${planner.courses.length + 1}`,
          credits: 3,
          gradeMode: planner.scaleId === '100' ? 'numeric' : 'letter',
          letterGrade: defaultOpt.letter,
          numericGrade: defaultOpt.points,
        },
      ],
    });
  }

  function removeCourse(id: string) {
    onChangePlanner({
      ...planner,
      courses: planner.courses.filter((c) => c.id !== id),
    });
  }

  function handleScaleChange(nextScale: GpaScaleId) {
    onChangePlanner(convertPlannerScale(planner, nextScale));
  }

  const savedSummary = savedSemesters.reduce(
    (acc, record) => {
      const normalized = normalizeGpaWorkbenchState(record.payload);
      const calc = calculateGpaAndTarget(normalized.planner);
      const scaleFactor =
        calc.scale.max > 0 ? scaleMeta.max / calc.scale.max : 1;
      acc.totalCredits += calc.semesterCredits;
      acc.weightedPoints += calc.semesterQualityPoints * scaleFactor;
      return acc;
    },
    { totalCredits: 0, weightedPoints: 0 }
  );

  const historyAvgGpa =
    savedSummary.totalCredits > 0
      ? savedSummary.weightedPoints / savedSummary.totalCredits
      : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="semester-label-input"
                  className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400"
                >
                  Semester Label
                </label>
                <input
                  id="semester-label-input"
                  type="text"
                  value={planner.semesterLabel}
                  onChange={(e) =>
                    onChangePlanner({ ...planner, semesterLabel: e.target.value })
                  }
                  placeholder="e.g. Fall 2026"
                  className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-950 dark:text-white outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  Grading Scale
                </span>
                <SegmentedControl
                  options={SCALE_OPTIONS}
                  value={planner.scaleId}
                  onChange={handleScaleChange}
                  ariaLabel="Grading scale"
                  className="flex-wrap"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={addCourse}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 self-start rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 sm:self-end dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Course</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113]">
          <div className="hidden grid-cols-12 gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400 sm:grid">
            <div className="col-span-4">Course</div>
            <div className="col-span-2 text-right">Credits</div>
            <div className="col-span-3">Grade</div>
            <div className="col-span-2 text-right">Points</div>
            <div className="col-span-1 text-right">Del</div>
          </div>

          {planner.courses.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No courses added for this semester yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
              {planner.courses.map((course, idx) => {
                const resolved = result.resolvedCourses[idx];
                return (
                  <div
                    key={course.id}
                    className="grid grid-cols-1 gap-2.5 px-4 py-3 sm:grid-cols-12 sm:items-center sm:gap-2"
                  >
                    <div className="sm:col-span-4">
                      <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                        Course
                      </label>
                      <input
                        type="text"
                        aria-label={`Course ${idx + 1} name`}
                        value={course.name}
                        onChange={(e) =>
                          updateCourse(course.id, { name: e.target.value })
                        }
                        className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                      />
                    </div>

                    <div className="grid grid-cols-12 gap-2 sm:col-span-7 sm:items-center">
                      <div className="col-span-3 sm:col-span-3">
                        <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Credits
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          step={0.5}
                          aria-label={`${course.name || 'Course'} credits`}
                          value={course.credits}
                          onChange={(e) =>
                            updateCourse(course.id, {
                              credits: clampNumber(Number(e.target.value), 0, 30),
                            })
                          }
                          className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-6">
                        <label className="mb-1 block font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Grade ({course.gradeMode})
                        </label>
                        <div className="flex items-center gap-1">
                          {course.gradeMode === 'letter' ? (
                            <select
                              aria-label={`${course.name || 'Course'} letter grade`}
                              value={course.letterGrade}
                              onChange={(e) => {
                                const nextLetter = e.target.value;
                                const opt = scaleMeta.options.find(
                                  (o) => o.letter === nextLetter
                                );
                                updateCourse(course.id, {
                                  letterGrade: nextLetter,
                                  numericGrade: opt ? opt.points : course.numericGrade,
                                });
                              }}
                              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 font-mono text-xs text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                            >
                              {scaleMeta.options.map((opt) => (
                                <option key={opt.letter} value={opt.letter}>
                                  {opt.letter} ({formatScaleValue(opt.points, planner.scaleId)})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              max={scaleMeta.max}
                              step={planner.scaleId === '100' ? 0.5 : 0.05}
                              aria-label={`${course.name || 'Course'} numeric grade`}
                              value={course.numericGrade}
                              onChange={(e) => {
                                const nextVal = clampNumber(
                                  Number(e.target.value),
                                  0,
                                  scaleMeta.max
                                );
                                updateCourse(course.id, {
                                  numericGrade: nextVal,
                                  letterGrade: findClosestLetterForPoints(
                                    nextVal,
                                    planner.scaleId
                                  ),
                                });
                              }}
                              className="w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                            />
                          )}

                          <button
                            type="button"
                            title="Switch between letter and numeric grade"
                            onClick={() => {
                              const nextMode: GradeInputMode =
                                course.gradeMode === 'letter' ? 'numeric' : 'letter';
                              updateCourse(course.id, { gradeMode: nextMode });
                            }}
                            className="shrink-0 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-1.5 font-mono text-[10px] font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
                          >
                            {course.gradeMode === 'letter' ? '123' : 'ABC'}
                          </button>
                        </div>
                      </div>

                      <div className="col-span-3 flex flex-col justify-center text-right sm:col-span-3">
                        <span className="font-mono text-[10px] uppercase text-zinc-400 sm:hidden">
                          Points
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-readout text-zinc-900 dark:text-zinc-100">
                          {formatScaleValue(resolved?.points ?? 0, planner.scaleId)}
                        </span>
                        <span className="font-mono text-[10px] tabular-readout text-zinc-400">
                          {(resolved?.qualityPoints ?? 0).toFixed(1)} qp
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end sm:col-span-1">
                      <button
                        type="button"
                        onClick={() => removeCourse(course.id)}
                        aria-label={`Remove ${course.name || 'course'}`}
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

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                  Multi-Semester History
                </h3>
                <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                  {!isPro && <Lock className="h-2.5 w-2.5" />}
                  PRO
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Archive completed semesters in local IndexedDB to track multi-term averages.
              </p>
            </div>

            {savedSemesters.length > 0 && (
              <div className="rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1 font-mono text-[11px] tabular-readout text-zinc-700 dark:text-zinc-300">
                {savedSemesters.length} terms • {savedSummary.totalCredits.toFixed(1)} cr • Avg{' '}
                <strong className="text-zinc-950 dark:text-white">
                  {formatScaleValue(historyAvgGpa, planner.scaleId)}
                </strong>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={snapshotName}
              onChange={(e) => onChangeSnapshotName(e.target.value)}
              placeholder={planner.semesterLabel || 'Snapshot name (e.g. Spring 2026)'}
              className="flex-1 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] px-3 py-1.5 text-xs text-zinc-950 dark:text-white outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
            />
            <button
              type="button"
              onClick={onSaveSemester}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {isPro ? <Save className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              <span>Save Semester</span>
            </button>
          </div>

          {!isPro && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-[#09090B] px-3 py-2.5 text-xs">
              <span className="text-zinc-600 dark:text-zinc-400">
                Multi-semester history snapshots and CSV export unlock with LocalKit Pro.
              </span>
              <button
                type="button"
                onClick={onOpenProModal}
                className="font-mono text-[11px] font-semibold text-zinc-950 underline underline-offset-4 hover:text-zinc-700 dark:text-white dark:hover:text-zinc-300"
              >
                Unlock Pro
              </button>
            </div>
          )}

          {savedSemesters.length > 0 && (
            <div className="mt-3 divide-y divide-zinc-200/80 dark:divide-zinc-800/80 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
              {savedSemesters.map((record) => {
                const parsed = normalizeGpaWorkbenchState(record.payload);
                const snapResult = calculateGpaAndTarget(parsed.planner);
                return (
                  <div
                    key={record.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-950 dark:text-white">
                        {record.name}
                      </div>
                      <div className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                        {snapResult.scale.shortLabel} • {snapResult.semesterCredits.toFixed(1)} cr • GPA{' '}
                        {formatScaleValue(snapResult.semesterGpa, snapResult.scale.id)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLoadSemester(record)}
                        className="inline-flex h-7 items-center gap-1 rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
                      >
                        <FolderOpen className="h-3 w-3" />
                        <span>Load</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSemester(record.id)}
                        aria-label={`Delete ${record.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] text-zinc-400 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:hover:border-zinc-600 dark:hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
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
              Semester GPA
            </span>
            <span className="rounded border border-zinc-200/80 dark:border-zinc-800/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
              {scaleMeta.shortLabel}
            </span>
          </div>

          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
              {formatScaleValue(result.semesterGpa, planner.scaleId)}
            </span>
            <span className="font-mono text-xs text-zinc-400">
              / {formatScaleValue(scaleMeta.max, planner.scaleId)}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Term Credits
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                {result.semesterCredits.toFixed(1)}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Quality Points
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-readout text-zinc-950 dark:text-white">
                {result.semesterQualityPoints.toFixed(1)}
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Prior Cumulative Baseline
            </span>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prior-gpa-input"
                  className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Prior GPA
                </label>
                <input
                  id="prior-gpa-input"
                  type="number"
                  min={0}
                  max={scaleMeta.max}
                  step={planner.scaleId === '100' ? 0.5 : 0.01}
                  value={planner.priorGpa}
                  onChange={(e) =>
                    onChangePlanner({
                      ...planner,
                      priorGpa: clampNumber(
                        Number(e.target.value),
                        0,
                        scaleMeta.max
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>

              <div>
                <label
                  htmlFor="prior-credits-input"
                  className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                >
                  Completed Credits
                </label>
                <input
                  id="prior-credits-input"
                  type="number"
                  min={0}
                  max={400}
                  step={1}
                  value={planner.priorCredits}
                  onChange={(e) =>
                    onChangePlanner({
                      ...planner,
                      priorCredits: clampNumber(Number(e.target.value), 0, 400),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#09090B] px-3 py-2.5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Projected Cumulative
                </div>
                <div className="font-mono text-[11px] tabular-readout text-zinc-500 dark:text-zinc-400">
                  {result.cumulativeCredits.toFixed(1)} total credits
                </div>
              </div>
              <div className="font-mono text-xl font-semibold tabular-readout text-zinc-950 dark:text-white">
                {formatScaleValue(result.projectedCumulativeGpa, planner.scaleId)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#111113] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Target GPA Reverse Solver
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${getTargetBadgeClass(result.targetFeasibility)}`}
            >
              {(result.targetFeasibility === 'Already Met' ||
                result.targetFeasibility === 'Achievable') && (
                <CheckCircle2 className="h-3 w-3" />
              )}
              {result.targetFeasibility === 'Stretch' && (
                <Flame className="h-3 w-3" />
              )}
              {result.targetFeasibility === 'Exceeds Scale' && (
                <AlertCircle className="h-3 w-3" />
              )}
              <span>{result.targetFeasibility}</span>
            </span>
          </div>

          <div className="mt-3">
            <SegmentedControl
              options={BASELINE_OPTIONS}
              value={planner.targetBaseline}
              onChange={(mode) =>
                onChangePlanner({ ...planner, targetBaseline: mode })
              }
              ariaLabel="Target baseline"
              className="w-full"
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="target-gpa-input"
                className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
              >
                Target Cum. GPA
              </label>
              <input
                id="target-gpa-input"
                type="number"
                min={0}
                max={scaleMeta.max}
                step={planner.scaleId === '100' ? 0.5 : 0.01}
                value={planner.targetGpa}
                onChange={(e) =>
                  onChangePlanner({
                    ...planner,
                    targetGpa: clampNumber(
                      Number(e.target.value),
                      0,
                      scaleMeta.max
                    ),
                  })
                }
                className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
            </div>

            <div>
              <label
                htmlFor="remaining-credits-input"
                className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
              >
                Remaining Credits
              </label>
              <input
                id="remaining-credits-input"
                type="number"
                min={0}
                max={400}
                step={1}
                value={planner.remainingCredits}
                onChange={(e) =>
                  onChangePlanner({
                    ...planner,
                    remainingCredits: clampNumber(Number(e.target.value), 0, 400),
                  })
                }
                className="mt-1 w-full rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#09090B] px-2.5 py-1.5 text-right font-mono text-xs tabular-readout text-zinc-950 dark:text-zinc-100 outline-none focus:border-zinc-400 dark:focus:border-zinc-600"
              />
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#09090B] p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Required Avg GPA Across {planner.remainingCredits} Credits
            </div>
            {result.isTargetValid ? (
              <>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
                    {formatScaleValue(result.requiredRemainingGpa, planner.scaleId)}
                  </span>
                  <span className="font-mono text-xs text-zinc-400">
                    / {formatScaleValue(scaleMeta.max, planner.scaleId)}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {result.targetFeasibility === 'Already Met' ? (
                    <>
                      Your current baseline of{' '}
                      <span className="font-mono tabular-readout">
                        {formatScaleValue(result.baselineGpa, planner.scaleId)}
                      </span>{' '}
                      across{' '}
                      <span className="font-mono tabular-readout">
                        {result.baselineCredits.toFixed(1)}
                      </span>{' '}
                      credits already meets your target.
                    </>
                  ) : result.targetFeasibility === 'Exceeds Scale' ? (
                    <>
                      Exceeds maximum scale value ({formatScaleValue(scaleMeta.max, planner.scaleId)}). Add more remaining credits or lower the target GPA.
                    </>
                  ) : (
                    <>
                      Average{' '}
                      <span className="font-mono font-semibold tabular-readout text-zinc-950 dark:text-white">
                        {formatScaleValue(result.requiredRemainingGpa, planner.scaleId)}
                      </span>{' '}
                      over your next {planner.remainingCredits} credits to graduate at{' '}
                      <span className="font-mono tabular-readout">
                        {formatScaleValue(planner.targetGpa, planner.scaleId)}
                      </span>
                      .
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                Enter remaining credits greater than 0 to solve required GPA.
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
