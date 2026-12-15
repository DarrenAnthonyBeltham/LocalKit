import type { SavedRecord } from '../../lib/storage';
import {
  calculateCourseWeightedGrade,
  calculateGpaAndTarget,
  formatScaleValue,
  normalizeGpaWorkbenchState,
  solveFinalExamScore,
  type CourseWeightedResult,
  type FinalExamResult,
  type GpaPlannerResult,
  type GpaWorkbenchState,
} from './types';

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildGpaCsvBlob(
  state: GpaWorkbenchState,
  courseResult: CourseWeightedResult,
  finalResult: FinalExamResult,
  gpaResult: GpaPlannerResult,
  savedSemesters: SavedRecord[]
): Blob {
  const rows: string[][] = [
    ['LocalKit Grade & GPA Solver Export'],
    ['Exported At', new Date().toISOString()],
    [],
    ['1. Course Weighted Grade'],
    ['Course Name', state.courseName || 'Untitled Course'],
    ['Total Weight (%)', courseResult.totalWeight.toFixed(1)],
    ['Weighted Total (%)', courseResult.weightedTotal.toFixed(2)],
    ['Normalized Average (%)', courseResult.normalizedGrade.toFixed(2)],
    ['Estimated Letter', courseResult.estimatedLetter],
    ['Category', 'Weight (%)', 'Score (%)', 'Weighted Contribution (%)'],
    ...courseResult.contributions.map((item) => [
      item.name || 'Category',
      item.weight.toFixed(1),
      item.score.toFixed(1),
      item.contribution.toFixed(2),
    ]),
    [],
    ['2. Final Exam Solver'],
    ['Current Grade (%)', state.finalSolver.currentGrade.toFixed(2)],
    ['Final Exam Weight (%)', state.finalSolver.finalWeight.toFixed(1)],
    ['Desired Course Grade (%)', state.finalSolver.desiredGrade.toFixed(2)],
    [
      'Required Final Score (%)',
      finalResult.isValid ? finalResult.requiredScore.toFixed(2) : 'Invalid weight',
    ],
    ['Feasibility', finalResult.isValid ? finalResult.feasibility : 'N/A'],
    [],
    ['3. GPA & Target Planner'],
    ['Semester Label', state.planner.semesterLabel || 'Current Semester'],
    ['Scale', gpaResult.scale.label],
    ['Semester Credits', gpaResult.semesterCredits.toFixed(1)],
    ['Semester GPA', formatScaleValue(gpaResult.semesterGpa, gpaResult.scale.id)],
    ['Prior Credits', state.planner.priorCredits.toFixed(1)],
    ['Prior Cumulative GPA', formatScaleValue(state.planner.priorGpa, gpaResult.scale.id)],
    ['Projected Cumulative Credits', gpaResult.cumulativeCredits.toFixed(1)],
    [
      'Projected Cumulative GPA',
      formatScaleValue(gpaResult.projectedCumulativeGpa, gpaResult.scale.id),
    ],
    ['Target Cumulative GPA', formatScaleValue(state.planner.targetGpa, gpaResult.scale.id)],
    ['Remaining Credits', state.planner.remainingCredits.toFixed(1)],
    [
      'Required Avg GPA (Remaining)',
      gpaResult.isTargetValid
        ? formatScaleValue(gpaResult.requiredRemainingGpa, gpaResult.scale.id)
        : 'N/A',
    ],
    ['Target Feasibility', gpaResult.targetFeasibility],
    [],
    ['Course', 'Credits', 'Input Mode', 'Grade Input', 'Grade Points', 'Quality Points'],
    ...state.planner.courses.map((course, idx) => {
      const resolved = gpaResult.resolvedCourses[idx];
      return [
        course.name || 'Course',
        course.credits.toFixed(1),
        course.gradeMode,
        course.gradeMode === 'letter'
          ? course.letterGrade
          : formatScaleValue(course.numericGrade, gpaResult.scale.id),
        formatScaleValue(resolved?.points ?? 0, gpaResult.scale.id),
        (resolved?.qualityPoints ?? 0).toFixed(2),
      ];
    }),
  ];

  if (savedSemesters.length > 0) {
    rows.push([]);
    rows.push(['4. Saved Multi-Semester History']);
    rows.push(['Snapshot Name', 'Updated At', 'Scale', 'Semester Credits', 'Semester GPA']);
    for (const record of savedSemesters) {
      const normalized = normalizeGpaWorkbenchState(record.payload);
      const calc = calculateGpaAndTarget(normalized.planner);
      const courseCalc = calculateCourseWeightedGrade(normalized.categories);
      const finalCalc = solveFinalExamScore(normalized.finalSolver);
      rows.push([
        record.name,
        record.updatedAt,
        calc.scale.shortLabel,
        calc.semesterCredits.toFixed(1),
        formatScaleValue(calc.semesterGpa, calc.scale.id),
        `Weighted: ${courseCalc.weightedTotal.toFixed(1)}%`,
        finalCalc.isValid ? `Final Req: ${finalCalc.requiredScore.toFixed(1)}%` : '',
      ]);
    }
  }

  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const bytes = new TextEncoder().encode(csv);
  return new Blob([new Uint8Array(bytes)], { type: 'text/csv;charset=utf-8' });
}
