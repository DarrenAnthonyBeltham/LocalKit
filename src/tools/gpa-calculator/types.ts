export type WorkbenchTab = 'course-grade' | 'final-solver' | 'gpa-planner';

export type GpaScaleId = '4.0' | '4.3' | '5.0' | '7.0' | '10.0' | 'de-5' | '100';

export type GradeInputMode = 'letter' | 'numeric';

export type TargetBaselineMode = 'with-semester' | 'prior-only';

export type FinalFeasibility = 'Achievable' | 'Stretch' | 'Needs Extra Credit';

export type TargetGpaFeasibility =
  | 'Already Met'
  | 'Achievable'
  | 'Stretch'
  | 'Exceeds Scale';

export interface GradeOption {
  letter: string;
  points: number;
}

export interface GpaScaleMeta {
  id: GpaScaleId;
  label: string;
  shortLabel: string;
  min?: number;
  max: number;
  inverted?: boolean;
  decimals: number;
  options: readonly GradeOption[];
}

export const GPA_SCALES: Record<GpaScaleId, GpaScaleMeta> = {
  '4.0': {
    id: '4.0',
    label: '4.0 Standard (A–F)',
    shortLabel: '4.0',
    max: 4.0,
    decimals: 2,
    options: [
      { letter: 'A+', points: 4.0 },
      { letter: 'A', points: 4.0 },
      { letter: 'A-', points: 3.7 },
      { letter: 'B+', points: 3.3 },
      { letter: 'B', points: 3.0 },
      { letter: 'B-', points: 2.7 },
      { letter: 'C+', points: 2.3 },
      { letter: 'C', points: 2.0 },
      { letter: 'C-', points: 1.7 },
      { letter: 'D+', points: 1.3 },
      { letter: 'D', points: 1.0 },
      { letter: 'F', points: 0.0 },
    ],
  },
  '4.3': {
    id: '4.3',
    label: '4.3 Scale',
    shortLabel: '4.3',
    max: 4.3,
    decimals: 2,
    options: [
      { letter: 'A+', points: 4.3 },
      { letter: 'A', points: 4.0 },
      { letter: 'A-', points: 3.7 },
      { letter: 'B+', points: 3.3 },
      { letter: 'B', points: 3.0 },
      { letter: 'B-', points: 2.7 },
      { letter: 'C+', points: 2.3 },
      { letter: 'C', points: 2.0 },
      { letter: 'C-', points: 1.7 },
      { letter: 'D+', points: 1.3 },
      { letter: 'D', points: 1.0 },
      { letter: 'D-', points: 0.7 },
      { letter: 'F', points: 0.0 },
    ],
  },
  '5.0': {
    id: '5.0',
    label: '5.0 Scale',
    shortLabel: '5.0',
    max: 5.0,
    decimals: 2,
    options: [
      { letter: 'A+', points: 5.0 },
      { letter: 'A', points: 4.5 },
      { letter: 'B+', points: 4.0 },
      { letter: 'B', points: 3.5 },
      { letter: 'C+', points: 3.0 },
      { letter: 'C', points: 2.5 },
      { letter: 'D', points: 2.0 },
      { letter: 'F', points: 0.0 },
    ],
  },
  '7.0': {
    id: '7.0',
    label: '7.0 Scale (AU)',
    shortLabel: '7.0 AU',
    max: 7.0,
    decimals: 2,
    options: [
      { letter: 'HD (7)', points: 7.0 },
      { letter: 'D (6)', points: 6.0 },
      { letter: 'C (5)', points: 5.0 },
      { letter: 'P (4)', points: 4.0 },
      { letter: 'F (0)', points: 0.0 },
    ],
  },
  '10.0': {
    id: '10.0',
    label: '10.0 Scale (Global)',
    shortLabel: '10.0',
    max: 10.0,
    decimals: 2,
    options: [
      { letter: '10 / O', points: 10.0 },
      { letter: '9 / A+', points: 9.0 },
      { letter: '8 / A', points: 8.0 },
      { letter: '7 / B+', points: 7.0 },
      { letter: '6 / B', points: 6.0 },
      { letter: '5 / C', points: 5.0 },
      { letter: '4 / P', points: 4.0 },
      { letter: '0 / F', points: 0.0 },
    ],
  },
  'de-5': {
    id: 'de-5',
    label: '1.0–5.0 Inverted (DE / AT)',
    shortLabel: '1–5 DE',
    min: 1.0,
    max: 5.0,
    inverted: true,
    decimals: 2,
    options: [
      { letter: '1.0 (Very Good)', points: 1.0 },
      { letter: '1.3', points: 1.3 },
      { letter: '1.7', points: 1.7 },
      { letter: '2.0 (Good)', points: 2.0 },
      { letter: '2.3', points: 2.3 },
      { letter: '2.7', points: 2.7 },
      { letter: '3.0 (Satisfactory)', points: 3.0 },
      { letter: '3.3', points: 3.3 },
      { letter: '3.7', points: 3.7 },
      { letter: '4.0 (Pass)', points: 4.0 },
      { letter: '5.0 (Fail)', points: 5.0 },
    ],
  },
  '100': {
    id: '100',
    label: '100% Scale',
    shortLabel: '100%',
    max: 100,
    decimals: 1,
    options: [
      { letter: 'A+', points: 97 },
      { letter: 'A', points: 94 },
      { letter: 'A-', points: 91 },
      { letter: 'B+', points: 88 },
      { letter: 'B', points: 84 },
      { letter: 'B-', points: 81 },
      { letter: 'C+', points: 78 },
      { letter: 'C', points: 74 },
      { letter: 'C-', points: 71 },
      { letter: 'D', points: 65 },
      { letter: 'F', points: 50 },
    ],
  },
};

export interface AssessmentCategory {
  id: string;
  name: string;
  weight: number;
  score: number;
}

export interface CourseWeightedResult {
  totalWeight: number;
  weightDelta: number;
  isWeightExact: boolean;
  weightedTotal: number;
  normalizedGrade: number;
  estimatedLetter: string;
  contributions: Array<{
    id: string;
    name: string;
    weight: number;
    score: number;
    contribution: number;
    shareOfEarned: number;
  }>;
}

export interface FinalExamInput {
  currentGrade: number;
  finalWeight: number;
  desiredGrade: number;
}

export interface FinalExamResult {
  isValid: boolean;
  validationError: string;
  requiredScore: number;
  feasibility: FinalFeasibility;
  alreadySecured: boolean;
  maxPossibleGrade: number;
  minPossibleGrade: number;
  currentContribution: number;
  targets: Array<{
    targetGrade: number;
    requiredScore: number;
    feasibility: FinalFeasibility;
  }>;
}

export interface SemesterCourse {
  id: string;
  name: string;
  credits: number;
  gradeMode: GradeInputMode;
  letterGrade: string;
  numericGrade: number;
}

export interface GpaPlannerInput {
  semesterLabel: string;
  scaleId: GpaScaleId;
  courses: SemesterCourse[];
  priorGpa: number;
  priorCredits: number;
  targetGpa: number;
  remainingCredits: number;
  targetBaseline: TargetBaselineMode;
}

export interface GpaPlannerResult {
  scale: GpaScaleMeta;
  semesterCredits: number;
  semesterQualityPoints: number;
  semesterGpa: number;
  cumulativeCredits: number;
  cumulativeQualityPoints: number;
  projectedCumulativeGpa: number;
  baselineCredits: number;
  baselineGpa: number;
  requiredRemainingGpa: number;
  targetFeasibility: TargetGpaFeasibility;
  isTargetValid: boolean;
  resolvedCourses: Array<{
    id: string;
    points: number;
    qualityPoints: number;
  }>;
}

export interface GpaWorkbenchState {
  activeTab: WorkbenchTab;
  courseName: string;
  categories: AssessmentCategory[];
  finalSolver: FinalExamInput;
  planner: GpaPlannerInput;
}

export function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function percentageToLetter(pct: number): string {
  if (pct >= 93) return 'A';
  if (pct >= 90) return 'A-';
  if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B';
  if (pct >= 80) return 'B-';
  if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C';
  if (pct >= 70) return 'C-';
  if (pct >= 67) return 'D+';
  if (pct >= 60) return 'D';
  return 'F';
}

export function formatScaleValue(value: number, scaleId: GpaScaleId): string {
  const meta = GPA_SCALES[scaleId];
  return Number.isFinite(value) ? value.toFixed(meta.decimals) : (0).toFixed(meta.decimals);
}

export function resolveCourseGradePoints(
  course: SemesterCourse,
  scaleId: GpaScaleId
): number {
  const scale = GPA_SCALES[scaleId];
  const minVal = scale.min ?? 0;
  if (course.gradeMode === 'numeric') {
    return clampNumber(course.numericGrade, minVal, scale.max);
  }
  const match = scale.options.find((opt) => opt.letter === course.letterGrade);
  if (match) {
    return match.points;
  }
  return clampNumber(course.numericGrade, minVal, scale.max);
}

export function findClosestLetterForPoints(
  points: number,
  scaleId: GpaScaleId
): string {
  const scale = GPA_SCALES[scaleId];
  let best = scale.options[0];
  let bestDiff = Math.abs(points - best.points);
  for (const opt of scale.options) {
    const diff = Math.abs(points - opt.points);
    if (diff < bestDiff) {
      best = opt;
      bestDiff = diff;
    }
  }
  return best.letter;
}

export function convertPlannerScale(
  planner: GpaPlannerInput,
  nextScaleId: GpaScaleId
): GpaPlannerInput {
  if (planner.scaleId === nextScaleId) return planner;
  const oldMeta = GPA_SCALES[planner.scaleId];
  const nextMeta = GPA_SCALES[nextScaleId];
  const oldMin = oldMeta.min ?? 0;
  const oldSpan = Math.max(0.0001, oldMeta.max - oldMin);
  const nextMin = nextMeta.min ?? 0;
  const nextSpan = nextMeta.max - nextMin;
  const roundTo = Math.pow(10, nextMeta.decimals);
  const scaleVal = (v: number) => {
    const rawNorm = clampNumber((v - oldMin) / oldSpan, 0, 1);
    const quality = oldMeta.inverted ? 1 - rawNorm : rawNorm;
    const mapped = nextMeta.inverted
      ? nextMeta.max - quality * nextSpan
      : nextMin + quality * nextSpan;
    return clampNumber(Math.round(mapped * roundTo) / roundTo, nextMin, nextMeta.max);
  };

  return {
    ...planner,
    scaleId: nextScaleId,
    priorGpa: scaleVal(planner.priorGpa),
    targetGpa: scaleVal(planner.targetGpa),
    courses: planner.courses.map((course) => {
      const currentPoints = resolveCourseGradePoints(course, planner.scaleId);
      const nextPoints = scaleVal(currentPoints);
      const exactLetterMatch = nextMeta.options.find(
        (opt) => opt.letter === course.letterGrade
      );
      const nextLetter = exactLetterMatch
        ? exactLetterMatch.letter
        : findClosestLetterForPoints(nextPoints, nextScaleId);
      return {
        ...course,
        letterGrade: nextLetter,
        numericGrade: nextPoints,
      };
    }),
  };
}

export function calculateCourseWeightedGrade(
  categories: AssessmentCategory[]
): CourseWeightedResult {
  let totalWeight = 0;
  let weightedTotal = 0;

  const rawContributions = categories.map((cat) => {
    const weight = Math.max(0, Number.isFinite(cat.weight) ? cat.weight : 0);
    const score = clampNumber(cat.score, 0, 200);
    const contribution = (weight * score) / 100;
    totalWeight += weight;
    weightedTotal += contribution;
    return {
      id: cat.id,
      name: cat.name,
      weight,
      score,
      contribution,
    };
  });

  const weightDelta = 100 - totalWeight;
  const isWeightExact = Math.abs(weightDelta) < 0.05;
  const normalizedGrade = totalWeight > 0 ? (weightedTotal / totalWeight) * 100 : 0;
  const gradeForLetter = isWeightExact ? weightedTotal : normalizedGrade;

  return {
    totalWeight,
    weightDelta,
    isWeightExact,
    weightedTotal,
    normalizedGrade,
    estimatedLetter: percentageToLetter(gradeForLetter),
    contributions: rawContributions.map((item) => ({
      ...item,
      shareOfEarned:
        weightedTotal > 0 ? (item.contribution / weightedTotal) * 100 : 0,
    })),
  };
}

export function classifyFinalFeasibility(requiredScore: number): FinalFeasibility {
  if (requiredScore <= 85) return 'Achievable';
  if (requiredScore <= 100) return 'Stretch';
  return 'Needs Extra Credit';
}

export function solveFinalExamScore(input: FinalExamInput): FinalExamResult {
  const current = clampNumber(input.currentGrade, 0, 200);
  const weight = Number.isFinite(input.finalWeight) ? input.finalWeight : 0;
  const desired = clampNumber(input.desiredGrade, 0, 200);

  if (weight <= 0 || weight > 100) {
    return {
      isValid: false,
      validationError: 'Final exam weight must be between 0.1% and 100%.',
      requiredScore: 0,
      feasibility: 'Achievable',
      alreadySecured: false,
      maxPossibleGrade: current,
      minPossibleGrade: current,
      currentContribution: current,
      targets: [],
    };
  }

  const w = weight / 100;
  const currentContribution = current * (1 - w);
  const requiredScore = (desired - currentContribution) / w;
  const maxPossibleGrade = currentContribution + 100 * w;
  const minPossibleGrade = currentContribution;
  const alreadySecured = requiredScore <= 0;

  const targetGrades = [70, 75, 80, 85, 90, 95];
  const targets = targetGrades.map((targetGrade) => {
    const req = (targetGrade - currentContribution) / w;
    return {
      targetGrade,
      requiredScore: req,
      feasibility: classifyFinalFeasibility(req),
    };
  });

  return {
    isValid: true,
    validationError: '',
    requiredScore,
    feasibility: classifyFinalFeasibility(requiredScore),
    alreadySecured,
    maxPossibleGrade,
    minPossibleGrade,
    currentContribution,
    targets,
  };
}

export function calculateGpaAndTarget(planner: GpaPlannerInput): GpaPlannerResult {
  const scale = GPA_SCALES[planner.scaleId];
  let semesterCredits = 0;
  let semesterQualityPoints = 0;

  const resolvedCourses = planner.courses.map((course) => {
    const credits = Math.max(0, Number.isFinite(course.credits) ? course.credits : 0);
    const points = resolveCourseGradePoints(course, planner.scaleId);
    const qualityPoints = credits * points;
    semesterCredits += credits;
    semesterQualityPoints += qualityPoints;
    return {
      id: course.id,
      points,
      qualityPoints,
    };
  });

  const semesterGpa =
    semesterCredits > 0 ? semesterQualityPoints / semesterCredits : 0;

  const priorCredits = Math.max(
    0,
    Number.isFinite(planner.priorCredits) ? planner.priorCredits : 0
  );
  const minVal = scale.min ?? 0;
  const priorGpa = clampNumber(planner.priorGpa, minVal, scale.max);
  const priorPoints = priorCredits * priorGpa;

  const cumulativeCredits = priorCredits + semesterCredits;
  const cumulativeQualityPoints = priorPoints + semesterQualityPoints;
  const projectedCumulativeGpa =
    cumulativeCredits > 0 ? cumulativeQualityPoints / cumulativeCredits : 0;

  const baselineCredits =
    planner.targetBaseline === 'with-semester' ? cumulativeCredits : priorCredits;
  const baselinePoints =
    planner.targetBaseline === 'with-semester' ? cumulativeQualityPoints : priorPoints;
  const baselineGpa =
    baselineCredits > 0 ? baselinePoints / baselineCredits : 0;

  const remainingCredits = Math.max(
    0,
    Number.isFinite(planner.remainingCredits) ? planner.remainingCredits : 0
  );
  const targetGpa = clampNumber(planner.targetGpa, minVal, scale.max);
  const isTargetValid = remainingCredits > 0;

  const requiredRemainingGpa = isTargetValid
    ? (targetGpa * (baselineCredits + remainingCredits) - baselinePoints) /
      remainingCredits
    : 0;

  let targetFeasibility: TargetGpaFeasibility = 'Achievable';
  if (scale.inverted) {
    if (requiredRemainingGpa >= scale.max) {
      targetFeasibility = 'Already Met';
    } else if (requiredRemainingGpa >= minVal + (scale.max - minVal) * 0.15) {
      targetFeasibility = 'Achievable';
    } else if (requiredRemainingGpa >= minVal - 0.0001) {
      targetFeasibility = 'Stretch';
    } else {
      targetFeasibility = 'Exceeds Scale';
    }
  } else {
    if (requiredRemainingGpa <= 0) {
      targetFeasibility = 'Already Met';
    } else if (requiredRemainingGpa <= scale.max * 0.875) {
      targetFeasibility = 'Achievable';
    } else if (requiredRemainingGpa <= scale.max + 0.0001) {
      targetFeasibility = 'Stretch';
    } else {
      targetFeasibility = 'Exceeds Scale';
    }
  }

  return {
    scale,
    semesterCredits,
    semesterQualityPoints,
    semesterGpa,
    cumulativeCredits,
    cumulativeQualityPoints,
    projectedCumulativeGpa,
    baselineCredits,
    baselineGpa,
    requiredRemainingGpa,
    targetFeasibility,
    isTargetValid,
    resolvedCourses,
  };
}

export function createInitialState(): GpaWorkbenchState {
  return {
    activeTab: 'course-grade',
    courseName: 'CS 301 — Algorithms & Data Structures',
    categories: [
      { id: 'cat-assign', name: 'Assignments', weight: 25, score: 91 },
      { id: 'cat-lab', name: 'Lab Exercises', weight: 15, score: 94 },
      { id: 'cat-midterm', name: 'Midterm Exam', weight: 25, score: 84 },
      { id: 'cat-final', name: 'Final Exam', weight: 35, score: 88 },
    ],
    finalSolver: {
      currentGrade: 88.4,
      finalWeight: 35,
      desiredGrade: 90,
    },
    planner: {
      semesterLabel: 'Current Semester',
      scaleId: '4.0',
      courses: [
        {
          id: 'crs-1',
          name: 'Algorithms & Data Structures',
          credits: 4,
          gradeMode: 'letter',
          letterGrade: 'A-',
          numericGrade: 3.7,
        },
        {
          id: 'crs-2',
          name: 'Operating Systems',
          credits: 3,
          gradeMode: 'letter',
          letterGrade: 'B+',
          numericGrade: 3.3,
        },
        {
          id: 'crs-3',
          name: 'Linear Algebra',
          credits: 3,
          gradeMode: 'letter',
          letterGrade: 'A',
          numericGrade: 4.0,
        },
        {
          id: 'crs-4',
          name: 'Technical Communication',
          credits: 2,
          gradeMode: 'letter',
          letterGrade: 'A',
          numericGrade: 4.0,
        },
      ],
      priorGpa: 3.52,
      priorCredits: 48,
      targetGpa: 3.65,
      remainingCredits: 18,
      targetBaseline: 'with-semester',
    },
  };
}

export function createSampleSemesterState(): GpaWorkbenchState {
  return {
    activeTab: 'gpa-planner',
    courseName: 'ENG 240 — Applied Thermodynamics',
    categories: [
      { id: crypto.randomUUID(), name: 'Problem Sets', weight: 20, score: 92 },
      { id: crypto.randomUUID(), name: 'Lab Reports', weight: 20, score: 89 },
      { id: crypto.randomUUID(), name: 'Midterm Exam', weight: 25, score: 81 },
      { id: crypto.randomUUID(), name: 'Final Exam', weight: 35, score: 86 },
    ],
    finalSolver: {
      currentGrade: 86.7,
      finalWeight: 35,
      desiredGrade: 90,
    },
    planner: {
      semesterLabel: 'Fall 2026 — Engineering Core',
      scaleId: '4.0',
      courses: [
        {
          id: crypto.randomUUID(),
          name: 'Applied Thermodynamics',
          credits: 4,
          gradeMode: 'letter',
          letterGrade: 'B+',
          numericGrade: 3.3,
        },
        {
          id: crypto.randomUUID(),
          name: 'Differential Equations',
          credits: 4,
          gradeMode: 'letter',
          letterGrade: 'A-',
          numericGrade: 3.7,
        },
        {
          id: crypto.randomUUID(),
          name: 'Fluid Mechanics',
          credits: 3,
          gradeMode: 'letter',
          letterGrade: 'A',
          numericGrade: 4.0,
        },
        {
          id: crypto.randomUUID(),
          name: 'Materials Science',
          credits: 3,
          gradeMode: 'letter',
          letterGrade: 'AB',
          numericGrade: 3.5,
        },
        {
          id: crypto.randomUUID(),
          name: 'Engineering Ethics',
          credits: 2,
          gradeMode: 'letter',
          letterGrade: 'A',
          numericGrade: 4.0,
        },
      ],
      priorGpa: 3.48,
      priorCredits: 64,
      targetGpa: 3.65,
      remainingCredits: 24,
      targetBaseline: 'with-semester',
    },
  };
}

export function normalizeGpaWorkbenchState(raw: unknown): GpaWorkbenchState {
  const fallback = createInitialState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<GpaWorkbenchState>;

  const activeTab: WorkbenchTab =
    obj.activeTab === 'course-grade' ||
    obj.activeTab === 'final-solver' ||
    obj.activeTab === 'gpa-planner'
      ? obj.activeTab
      : fallback.activeTab;

  const courseName =
    typeof obj.courseName === 'string' && obj.courseName.trim()
      ? obj.courseName
      : fallback.courseName;

  const categories: AssessmentCategory[] = Array.isArray(obj.categories)
    ? obj.categories.map((cat, idx) => ({
        id: typeof cat?.id === 'string' && cat.id ? cat.id : `cat-${idx}`,
        name: typeof cat?.name === 'string' ? cat.name : `Category ${idx + 1}`,
        weight: clampNumber(Number(cat?.weight ?? 0), 0, 200),
        score: clampNumber(Number(cat?.score ?? 0), 0, 200),
      }))
    : fallback.categories;

  const rawSolver = obj.finalSolver;
  const finalSolver: FinalExamInput = {
    currentGrade: clampNumber(
      Number(rawSolver?.currentGrade ?? fallback.finalSolver.currentGrade),
      0,
      200
    ),
    finalWeight: clampNumber(
      Number(rawSolver?.finalWeight ?? fallback.finalSolver.finalWeight),
      0,
      100
    ),
    desiredGrade: clampNumber(
      Number(rawSolver?.desiredGrade ?? fallback.finalSolver.desiredGrade),
      0,
      200
    ),
  };

  const rawPlanner = obj.planner;
  const scaleId: GpaScaleId =
    rawPlanner?.scaleId && rawPlanner.scaleId in GPA_SCALES
      ? (rawPlanner.scaleId as GpaScaleId)
      : fallback.planner.scaleId;
  const scaleMin = GPA_SCALES[scaleId].min ?? 0;
  const scaleMax = GPA_SCALES[scaleId].max;

  const courses: SemesterCourse[] = Array.isArray(rawPlanner?.courses)
    ? rawPlanner.courses.map((course, idx) => {
        const gradeMode: GradeInputMode =
          course?.gradeMode === 'numeric' ? 'numeric' : 'letter';
        const numericGrade = clampNumber(
          Number(course?.numericGrade ?? scaleMax * 0.8),
          scaleMin,
          scaleMax
        );
        const rawLetter =
          typeof course?.letterGrade === 'string' ? course.letterGrade : '';
        const letterExists = GPA_SCALES[scaleId].options.some(
          (o) => o.letter === rawLetter
        );
        return {
          id: typeof course?.id === 'string' && course.id ? course.id : `crs-${idx}`,
          name:
            typeof course?.name === 'string'
              ? course.name
              : `Course ${idx + 1}`,
          credits: clampNumber(Number(course?.credits ?? 3), 0, 30),
          gradeMode,
          letterGrade: letterExists
            ? rawLetter
            : findClosestLetterForPoints(numericGrade, scaleId),
          numericGrade,
        };
      })
    : fallback.planner.courses;

  const planner: GpaPlannerInput = {
    semesterLabel:
      typeof rawPlanner?.semesterLabel === 'string'
        ? rawPlanner.semesterLabel
        : fallback.planner.semesterLabel,
    scaleId,
    courses,
    priorGpa: clampNumber(
      Number(rawPlanner?.priorGpa ?? fallback.planner.priorGpa),
      scaleMin,
      scaleMax
    ),
    priorCredits: clampNumber(
      Number(rawPlanner?.priorCredits ?? fallback.planner.priorCredits),
      0,
      400
    ),
    targetGpa: clampNumber(
      Number(rawPlanner?.targetGpa ?? fallback.planner.targetGpa),
      scaleMin,
      scaleMax
    ),
    remainingCredits: clampNumber(
      Number(rawPlanner?.remainingCredits ?? fallback.planner.remainingCredits),
      0,
      400
    ),
    targetBaseline:
      rawPlanner?.targetBaseline === 'prior-only'
        ? 'prior-only'
        : 'with-semester',
  };

  return {
    activeTab,
    courseName,
    categories,
    finalSolver,
    planner,
  };
}
