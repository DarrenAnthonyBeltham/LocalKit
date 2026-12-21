import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  Lock,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { SegmentedControl } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { exportSummaryCardPng } from '../../lib/summaryCard';
import {
  deleteRecord,
  listRecords,
  saveRecord,
  type SavedRecord,
} from '../../lib/storage';
import CourseWeightedTab from './CourseWeightedTab';
import { buildGpaCsvBlob } from './csvExport';
import FinalExamSolverTab from './FinalExamSolverTab';
import GpaPlannerTab from './GpaPlannerTab';
import {
  calculateCourseWeightedGrade,
  calculateGpaAndTarget,
  createInitialState,
  createSampleSemesterState,
  normalizeGpaWorkbenchState,
  solveFinalExamScore,
  type GpaWorkbenchState,
  type WorkbenchTab,
} from './types';

const ACTIVE_DRAFT_ID = 'gpa-active-draft';

const TAB_OPTIONS: readonly { value: WorkbenchTab; label: string }[] = [
  { value: 'course-grade', label: 'Course Weighted Grade' },
  { value: 'final-solver', label: 'Final Exam Solver' },
  { value: 'gpa-planner', label: 'GPA & Target Planner' },
];

export default function GpaCalculatorWorkbench() {
  const [state, setState] = useState<GpaWorkbenchState>(createInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [savedSemesters, setSavedSemesters] = useState<SavedRecord[]>([]);
  const [snapshotName, setSnapshotName] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  function flashStatus(message: string) {
    setStatusMessage(message);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === message ? '' : prev));
    }, 4000);
  }

  useEffect(() => {
    let cancelled = false;
    setIsPro(getProStatus().isPro);

    const handleProChange = () => {
      setIsPro(getProStatus().isPro);
    };
    window.addEventListener('pro-status-changed', handleProChange);

    listRecords('grades')
      .then((records) => {
        if (cancelled) return;
        const draft = records.find((rec) => rec.id === ACTIVE_DRAFT_ID);
        if (draft) {
          setState(normalizeGpaWorkbenchState(draft.payload));
        }
        setSavedSemesters(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
        setHydrated(true);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMessage('Unable to read saved grade data from IndexedDB.');
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
      window.removeEventListener('pro-status-changed', handleProChange);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveRecord({
        id: ACTIVE_DRAFT_ID,
        category: 'grades',
        name: 'Active Grade & GPA Workspace',
        updatedAt: new Date().toISOString(),
        payload: state,
      }).catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [state, hydrated]);

  const courseResult = useMemo(
    () => calculateCourseWeightedGrade(state.categories),
    [state.categories]
  );

  const finalResult = useMemo(
    () => solveFinalExamScore(state.finalSolver),
    [state.finalSolver]
  );

  const gpaResult = useMemo(
    () => calculateGpaAndTarget(state.planner),
    [state.planner]
  );

  function handleLoadSampleSemester() {
    setState(createSampleSemesterState());
    setErrorMessage('');
    flashStatus('Loaded sample engineering semester & course data.');
  }

  function handleResetWorkspace() {
    setState(createInitialState());
    setErrorMessage('');
    flashStatus('Reset workspace to defaults.');
  }

  async function refreshSavedSemesters() {
    try {
      const records = await listRecords('grades');
      setSavedSemesters(records.filter((rec) => rec.id !== ACTIVE_DRAFT_ID));
    } catch {
      setErrorMessage('Failed to refresh saved semester history.');
    }
  }

  async function handleSaveSemester() {
    if (!isPro) {
      openProModal();
      return;
    }

    const label =
      snapshotName.trim() ||
      state.planner.semesterLabel.trim() ||
      `Semester ${savedSemesters.length + 1}`;
    const record: SavedRecord = {
      id: `semester-${crypto.randomUUID()}`,
      category: 'grades',
      name: label,
      updatedAt: new Date().toISOString(),
      payload: state,
    };

    try {
      await saveRecord(record);
      setSnapshotName('');
      await refreshSavedSemesters();
      flashStatus(`Saved "${label}" to multi-semester history.`);
    } catch {
      setErrorMessage('Unable to save semester snapshot to IndexedDB.');
    }
  }

  function handleLoadSemester(record: SavedRecord) {
    if (!isPro) {
      openProModal();
      return;
    }
    setState(normalizeGpaWorkbenchState(record.payload));
    setErrorMessage('');
    flashStatus(`Loaded "${record.name}".`);
  }

  async function handleDeleteSemester(id: string) {
    if (!isPro) {
      openProModal();
      return;
    }
    try {
      await deleteRecord(id);
      await refreshSavedSemesters();
      flashStatus('Removed saved semester snapshot.');
    } catch {
      setErrorMessage('Unable to delete semester snapshot.');
    }
  }

  async function handleExportPng() {
    if (!isPro) {
      openProModal();
      return;
    }
    const maxStr = gpaResult.scale.max.toFixed(gpaResult.scale.decimals);
    await exportSummaryCardPng({
      title: 'GPA & Grade Summary',
      subtitle: `${state.planner.semesterLabel || 'Current Semester'} • Scale: ${gpaResult.scale.label}`,
      badge: `${gpaResult.semesterGpa.toFixed(gpaResult.scale.decimals)} / ${maxStr}`,
      metrics: [
        { label: 'Semester GPA', value: gpaResult.semesterGpa.toFixed(gpaResult.scale.decimals), accent: 'positive' },
        { label: 'Cumulative GPA', value: gpaResult.projectedCumulativeGpa.toFixed(gpaResult.scale.decimals) },
        { label: 'Total Credits', value: String(gpaResult.cumulativeCredits) },
        { label: 'Course Grade', value: `${courseResult.normalizedGrade.toFixed(1)}% (${courseResult.estimatedLetter})` },
      ],
      rows: state.planner.courses.slice(0, 10).map((c) => ({
        left: c.name || 'Course',
        middle: `${c.credits} credits`,
        right: c.gradeMode === 'letter' ? c.letterGrade : String(c.numericGrade),
      })),
      filename: `localkit-gpa-${new Date().toISOString().slice(0, 10)}.png`,
    });
    flashStatus('Exported GPA PNG summary card.');
  }

  function handleExportCsv() {
    if (!isPro) {
      openProModal();
      return;
    }

    const blob = buildGpaCsvBlob(
      state,
      courseResult,
      finalResult,
      gpaResult,
      savedSemesters
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `localkit-gpa-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
    flashStatus('Exported Grade & GPA CSV report.');
  }

  return (
    <div className="workbench-canvas rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 p-3.5 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111113]/95 px-3.5 py-2.5 backdrop-blur-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            options={TAB_OPTIONS}
            value={state.activeTab}
            onChange={(tab) => setState((prev) => ({ ...prev, activeTab: tab }))}
            ariaLabel="Grade and GPA Solver Workbench Tabs"
            size="md"
            className="flex-wrap"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadSampleSemester}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Load Sample Semester</span>
          </button>

          <button
            type="button"
            onClick={handleResetWorkspace}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPng()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181B] px-3 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 hover:text-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
          >
            {!isPro && <Lock className="h-3.5 w-3.5" />}
            <span>PNG Card</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isPro ? <Download className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Export CSV</span>
            {!isPro && (
              <span className="rounded border border-zinc-700 dark:border-zinc-300 px-1 py-0.2 font-mono text-[9px] uppercase">
                Pro
              </span>
            )}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error"
            className="rounded p-0.5 hover:bg-rose-200/50 dark:hover:bg-rose-900/40"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-zinc-300/80 dark:border-zinc-700/80 bg-white dark:bg-[#111113] px-3.5 py-2 text-xs text-zinc-800 dark:text-zinc-200"
        >
          <span className="font-mono text-[11px]">{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss status"
            className="rounded p-0.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {state.activeTab === 'course-grade' && (
        <CourseWeightedTab
          courseName={state.courseName}
          categories={state.categories}
          onChangeCourseName={(courseName) =>
            setState((prev) => ({ ...prev, courseName }))
          }
          onChangeCategories={(categories) =>
            setState((prev) => ({ ...prev, categories }))
          }
          onSendToFinalSolver={(currentGrade, finalWeight) => {
            setState((prev) => ({
              ...prev,
              activeTab: 'final-solver',
              finalSolver: {
                ...prev.finalSolver,
                currentGrade,
                finalWeight,
              },
            }));
            flashStatus('Transferred pre-final average to Final Exam Solver.');
          }}
        />
      )}

      {state.activeTab === 'final-solver' && (
        <FinalExamSolverTab
          value={state.finalSolver}
          onChange={(finalSolver) =>
            setState((prev) => ({ ...prev, finalSolver }))
          }
        />
      )}

      {state.activeTab === 'gpa-planner' && (
        <GpaPlannerTab
          planner={state.planner}
          isPro={isPro}
          savedSemesters={savedSemesters}
          snapshotName={snapshotName}
          onChangeSnapshotName={setSnapshotName}
          onChangePlanner={(planner) =>
            setState((prev) => ({ ...prev, planner }))
          }
          onSaveSemester={handleSaveSemester}
          onLoadSemester={handleLoadSemester}
          onDeleteSemester={handleDeleteSemester}
          onOpenProModal={openProModal}
        />
      )}
    </div>
  );
}
