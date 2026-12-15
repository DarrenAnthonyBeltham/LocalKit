import type { KeywordAnalysis } from '../ats-resume/keywords';
import { ALL_SECTIONS, DEFAULT_VISIBLE_SECTIONS, type ResumeData } from '../ats-resume/types';
import {
  buildContactLine,
  defaultSignOffForTone,
  type CoverLetterData,
  type CoverLetterTone,
} from './types';

export interface StructuredDraft {
  opening: string;
  body: string;
  closing: string;
  signOff: string;
}

export function extractAchievementsFromResume(resume: ResumeData): string[] {
  const bullets: string[] = [];
  for (const exp of resume.experience) {
    for (const bullet of exp.bullets) {
      const clean = bullet.trim();
      if (clean && !bullets.includes(clean)) {
        bullets.push(clean);
      }
    }
  }
  for (const proj of resume.projects) {
    for (const bullet of proj.bullets) {
      const clean = bullet.trim();
      if (clean && !bullets.includes(clean)) {
        bullets.push(clean);
      }
    }
  }
  return bullets.slice(0, 8);
}

export function buildCandidateResumeData(
  letter: CoverLetterData,
  loadedResume: ResumeData | null
): ResumeData {
  const contact = buildContactLine(letter);
  if (loadedResume) {
    return {
      ...loadedResume,
      fullName: letter.fullName || loadedResume.fullName,
      contact: contact || loadedResume.contact,
      summary: letter.summary || loadedResume.summary,
      skills: letter.skills || loadedResume.skills,
    };
  }

  return {
    fullName: letter.fullName,
    contact,
    summary: letter.summary,
    experience:
      letter.targetRole.trim() || letter.achievements.length > 0
        ? [
            {
              id: 'cover-letter-candidate',
              role: letter.targetRole.trim(),
              company: '',
              location: letter.location.trim(),
              dateRange: '',
              bullets: letter.achievements,
            },
          ]
        : [],
    projects: [],
    education: [],
    skills: letter.skills,
    sectionOrder: [...ALL_SECTIONS],
    visibleSections: { ...DEFAULT_VISIBLE_SECTIONS },
  };
}

function formatSentenceClause(text: string): string {
  const clean = text.trim().replace(/[.]+$/, '');
  if (!clean) return '';
  return clean.charAt(0).toLowerCase() + clean.slice(1);
}

function getSkillsList(skillsRaw: string): string[] {
  return skillsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function generateStructuredDraft(
  letter: CoverLetterData,
  analysis: KeywordAnalysis | null,
  toneOverride?: CoverLetterTone
): StructuredDraft {
  const tone = toneOverride ?? letter.tone;
  const role = letter.targetRole.trim() || 'the open position';
  const company = letter.companyName.trim() || 'your team';
  const hasCompany = letter.companyName.trim().length > 0;
  const summaryClause = formatSentenceClause(letter.summary);

  const matchedLabels = analysis?.matched.map((item) => item.label) ?? [];
  const profileSkills = getSkillsList(letter.skills);
  const highlightSkills = (matchedLabels.length > 0 ? matchedLabels : profileSkills).slice(0, 6);
  const skillsPhrase =
    highlightSkills.length > 1
      ? `${highlightSkills.slice(0, -1).join(', ')}, and ${highlightSkills[highlightSkills.length - 1]}`
      : highlightSkills[0] ?? '';

  const topAchievements = letter.achievements
    .map((item) => formatSentenceClause(item))
    .filter(Boolean)
    .slice(0, 2);

  let opening = '';
  let body = '';
  let closing = '';

  if (tone === 'Formal') {
    opening = `I am writing to express my strong interest in the ${role} position${hasCompany ? ` at ${company}` : ''}. ${
      summaryClause
        ? `As a ${summaryClause}, I bring a disciplined track record of delivering dependable results aligned with your engineering standards.`
        : 'With a strong foundation in modern software delivery and cross-functional collaboration, I am eager to contribute to your organization.'
    }`;

    if (topAchievements.length >= 2) {
      body = `In my recent experience, I ${topAchievements[0]}, and I ${topAchievements[1]}.`;
    } else if (topAchievements.length === 1) {
      body = `Notably, I ${topAchievements[0]}.`;
    } else {
      body = `Throughout my career, I have prioritized measurable quality, clear technical documentation, and reliable execution across production systems.`;
    }

    if (skillsPhrase) {
      body += ` My background across ${skillsPhrase} equips me to make an immediate and sustained contribution to ${company}.`;
    }

    closing = `I welcome the opportunity to further discuss how my qualifications align with the ${role} role${hasCompany ? ` at ${company}` : ''}. Thank you for your time and consideration.`;
  } else if (tone === 'Startup') {
    opening = `I’m excited to throw my hat in the ring for the ${role} role${hasCompany ? ` at ${company}` : ''}. ${
      summaryClause
        ? `As a ${summaryClause}, I thrive in high-ownership environments where shipping fast and sweating the details both matter.`
        : 'I love turning ambiguous product problems into fast, intuitive software without unnecessary overhead.'
    }`;

    if (topAchievements.length >= 2) {
      body = `Most recently, I ${topAchievements[0]}—and ${topAchievements[1]}.`;
    } else if (topAchievements.length === 1) {
      body = `A recent highlight: I ${topAchievements[0]}.`;
    } else {
      body = `I work end-to-end across architecture, UX polish, and production reliability to help lean teams ship faster.`;
    }

    if (skillsPhrase) {
      body += ` With hands-on depth in ${skillsPhrase}, I can jump straight into your codebase and start delivering impact in week one.`;
    }

    closing = `Would love to chat about what ${company} is building next and how I can help push the ${role} roadmap forward.`;
  } else {
    opening = `I am applying for the ${role} role${hasCompany ? ` at ${company}` : ''}. ${
      summaryClause
        ? `As a ${summaryClause}, I focus on shipping maintainable, high-impact work.`
        : 'I bring practical experience delivering measurable product and engineering outcomes.'
    }`;

    if (topAchievements.length >= 2) {
      body = `In my recent work, I ${topAchievements[0]}, and ${topAchievements[1]}.`;
    } else if (topAchievements.length === 1) {
      body = `In my recent work, I ${topAchievements[0]}.`;
    } else {
      body = `My background focuses on clean architecture, pragmatic execution, and measurable improvements in speed and reliability.`;
    }

    if (skillsPhrase) {
      body += ` Across ${skillsPhrase}, I align technical decisions directly with product and customer outcomes.`;
    }

    closing = `I would welcome the chance to discuss how this experience fits ${hasCompany ? `${company}’s` : 'your'} ${role} priorities. Thank you for your consideration.`;
  }

  return {
    opening,
    body,
    closing,
    signOff: defaultSignOffForTone(tone),
  };
}

export function getLetterKeywordHits(
  letter: CoverLetterData,
  analysis: KeywordAnalysis | null
): Set<string> {
  const hits = new Set<string>();
  if (!analysis) return hits;
  const letterText = `${letter.opening} ${letter.body} ${letter.closing}`.toLowerCase();
  for (const item of [...analysis.matched, ...analysis.missing]) {
    if (letterText.includes(item.key.toLowerCase()) || letterText.includes(item.label.toLowerCase())) {
      hits.add(item.key);
    }
  }
  return hits;
}

export function buildSalutation(hiringManager: string, tone: CoverLetterTone): string {
  const recipient = hiringManager.trim() || 'Hiring Manager';
  if (tone === 'Startup') {
    return `Hi ${recipient},`;
  }
  return `Dear ${recipient},`;
}
