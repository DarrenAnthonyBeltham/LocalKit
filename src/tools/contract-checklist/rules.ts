import type {
  CategorySummary,
  ClauseMatch,
  ContractAnalysis,
  ContractDocType,
  CustomKeywordRule,
  HighlightSegment,
  RiskRuleDefinition,
  RiskSeverity,
} from './types';

interface InternalRule extends RiskRuleDefinition {
  patterns: RegExp[];
}

const BUILTIN_RULES: readonly InternalRule[] = [
  {
    id: 'broad-ip',
    title: 'Broad IP / Work-for-Hire Assignment',
    severity: 'high',
    summary:
      'Transfers ownership of deliverables, background tools, or future inventions on broad or irrevocable terms.',
    patterns: [
      /\bwork\s+(?:made\s+)?for\s+hire\b/gi,
      /\ball\s+right,\s*title,?\s+and\s+interest\b/gi,
      /\birrevocably\s+assigns?\b/gi,
      /\ball\s+intellectual\s+property\b/gi,
      /\b(?:prior\s+inventions?|background\s+ip)\b/gi,
      /\bmoral\s+rights\b/gi,
      /\bpresent\s+and\s+future\s+inventions?\b/gi,
      /\bworldwide,?\s+(?:on\s+a\s+)?perpetual,?\s+royalty-?free\b/gi,
    ],
    checklistQuestions: [
      'Does this assign pre-existing tools, templates, libraries, or portfolio code built before this contract?',
      'Are inventions created on your own time using your own equipment explicitly carved out?',
      'Can you retain ownership of reusable Background IP and grant a non-exclusive license instead?',
    ],
    suggestedRedline:
      'Limit IP assignment strictly to bespoke Deliverables paid for in full, and expressly carve out Contractor Background IP and general know-how.',
  },
  {
    id: 'non-compete',
    title: 'Non-Compete / Non-Solicitation',
    severity: 'high',
    summary:
      'Restricts working with competing clients, industries, or contacts during and after the engagement.',
    patterns: [
      /\bnon-?compete\b/gi,
      /\bcovenant\s+not\s+to\s+compete\b/gi,
      /\bshall\s+not\s+(?:directly\s+or\s+indirectly\s+)?compete\b/gi,
      /\bcompetitive\s+services\b/gi,
      /\bsimilar\s+or\s+competing\s+business\b/gi,
      /\bnon-?solicitation\b/gi,
      /\b(?:shall\s+not\s+solicit|refrain\s+from\s+soliciting)\b/gi,
      /\brestraint\s+of\s+trade\b/gi,
    ],
    checklistQuestions: [
      'Does the restriction block you from earning a living in your primary skill or industry?',
      'Are the duration (e.g., 12–24 months) and geographic scope reasonable or lawful where you live?',
      'Can non-solicitation be narrowed strictly to named client personnel you directly worked with?',
    ],
    suggestedRedline:
      'Strike broad industry non-compete restrictions for independent contractors; limit any non-solicitation solely to active poaching of named personnel for 6–12 months.',
  },
  {
    id: 'unlimited-liability',
    title: 'Unlimited Liability / Indemnification',
    severity: 'high',
    summary:
      'Exposes you to uncapped financial damages, consequential losses, or one-sided indemnification.',
    patterns: [
      /\bunlimited\s+liability\b/gi,
      /\bwaives?\s+any\s+cap\s+on\s+liability\b/gi,
      /\bindemnify,?\s+defend,?\s+and\s+hold\s+harmless\b/gi,
      /\bany\s+and\s+all\s+claims\b/gi,
      /\bregardless\s+of\s+fault\b/gi,
      /\bsolely\s+liable\s+for\s+all\s+damages\b/gi,
      /\bconsequential,?\s+incidental,?\s+(?:or\s+)?indirect\s+damages\b/gi,
    ],
    checklistQuestions: [
      'Is your maximum liability capped at fees actually received under the contract (e.g., past 3–12 months)?',
      'Is indemnification mutual and tied to proven breach or negligence rather than "regardless of fault"?',
      'Are lost profits, indirect, and consequential damages mutually excluded?',
    ],
    suggestedRedline:
      'Cap total aggregate liability at fees actually paid in the preceding 12 months, exclude consequential damages for both parties, and make indemnity mutual.',
  },
  {
    id: 'auto-renewal',
    title: 'Auto-Renewal / Lock-In',
    severity: 'medium',
    summary:
      'Automatically extends the contract term unless strict advance notice is delivered before a deadline.',
    patterns: [
      /\bautomatically\s+renew(?:s|ed|al)?\b/gi,
      /\bauto-?renewal\b/gi,
      /\bsuccessive\s+(?:one-?year|annual|12-?month|renewal)\s+terms?\b/gi,
      /\bunless\s+written\s+notice\s+is\s+given\s+at\s+least\s+\d+\s+days\b/gi,
      /\bminimum\s+commitment\b/gi,
      /\bevergreen\b/gi,
      /\birrevocable\s+term\b/gi,
    ],
    checklistQuestions: [
      'How far in advance (30, 60, or 90 days) must you send written notice to prevent automatic renewal?',
      'Are rates locked in across renewal periods without an inflation or scope adjustment clause?',
      'Can you change automatic renewal to mutual written opt-in renewal?',
    ],
    suggestedRedline:
      'Replace automatic renewal with mutual written renewal (or reduce cancellation notice window to 15–30 days prior to expiration).',
  },
  {
    id: 'extended-payment',
    title: 'Extended Payment Terms (Net 45/60/90)',
    severity: 'medium',
    summary:
      'Delays invoice payment beyond standard 15–30 day cycles or ties payment to third-party collections.',
    patterns: [
      /\bnet[\s-]*(?:45|60|75|90|120)\b/gi,
      /\bwithin\s+(?:forty-?five|sixty|seventy-?five|ninety|45|60|75|90|120)\s+(?:\(\d+\)\s+)?(?:calendar\s+|business\s+)?days\b/gi,
      /\bpay[-\s]+when[-\s]+paid\b/gi,
      /\bpay[-\s]+if[-\s]+paid\b/gi,
      /\bconditioned\s+upon\s+receipt\s+of\s+funds\b/gi,
    ],
    checklistQuestions: [
      'Are you comfortable extending 45–90+ days of credit while covering your own operating costs upfront?',
      'Is your payment contingent on the client collecting from their end customer?',
      'Does the contract include a late-payment interest rate and right to pause work on overdue invoices?',
    ],
    suggestedRedline:
      'Set payment terms to Net 15 or Net 30 from invoice delivery, remove pay-when-paid conditions, and add 1.5%/month late interest plus suspension rights.',
  },
  {
    id: 'unilateral-termination',
    title: 'Unilateral Termination Without Notice',
    severity: 'medium',
    summary:
      'Allows one party to end the agreement immediately without notice or withhold pay for work in progress.',
    patterns: [
      /\bterminate\s+(?:this\s+agreement\s+|or\s+any\s+statement\s+of\s+work\s+)*(?:at\s+any\s+time\s+)?without\s+(?:prior\s+)?notice\b/gi,
      /\bimmediate\s+termination\b/gi,
      /\bterminate\s+for\s+convenience\b/gi,
      /\bin\s+(?:client'?s|company'?s)\s+sole\s+discretion\b/gi,
      /\bno\s+obligation\s+to\s+pay\s+for\s+work\s+in\s+progress\b/gi,
      /\bforfeit\s+all\s+unpaid\b/gi,
    ],
    checklistQuestions: [
      'Can the client cancel mid-sprint with zero notice and refuse to pay for hours already worked?',
      'Do you have an equal right to terminate for convenience with 14–30 days written notice?',
      'Are all completed milestones, logged hours, and non-cancellable expenses payable upon termination?',
    ],
    suggestedRedline:
      'Require 14–30 days written notice for termination without cause, make termination rights mutual, and mandate payment for all work performed through termination.',
  },
  {
    id: 'perpetual-confidentiality',
    title: 'Perpetual Confidentiality',
    severity: 'review',
    summary:
      'Extends NDA obligations indefinitely without a standard expiration window or carve-outs.',
    patterns: [
      /\bperpetual\s+confidentiality\b/gi,
      /\bin\s+perpetuity\b/gi,
      /\bsurvive\s+termination\s+indefinitely\b/gi,
      /\bconfidentiality\s+obligations?\s+shall\s+survive\s+(?:indefinitely|forever|in\s+perpetuity)\b/gi,
      /\bwithout\s+expiration\b/gi,
      /\ball\s+information\s+disclosed\b/gi,
    ],
    checklistQuestions: [
      'Do confidentiality restrictions apply forever even to ordinary business notes rather than trade secrets?',
      'Are standard exclusions included for public information, prior knowledge, and independent development?',
      'Is general confidential information limited to a 2–5 year survival period post-termination?',
    ],
    suggestedRedline:
      'Cap confidentiality survival at 3 years after termination (with trade secrets protected while legally secret) and include standard public-domain carve-outs.',
  },
  {
    id: 'unfavorable-jurisdiction',
    title: 'Unfavorable Jurisdiction / Arbitration',
    severity: 'review',
    summary:
      'Forces disputes into a distant venue, mandatory arbitration, jury waiver, or fee-shifting rules.',
    patterns: [
      /\bexclusive\s+jurisdiction\b/gi,
      /\bbinding\s+arbitration\b/gi,
      /\bmandatory\s+arbitration\b/gi,
      /\bvenue\s+shall\s+lie\s+exclusively\b/gi,
      /\bwaive\s+(?:any\s+)?right\s+to\s+(?:a\s+)?jury\s+trial\b/gi,
      /\bclass\s+action\s+waiver\b/gi,
      /\bgoverned\s+by\s+the\s+laws\s+of\b/gi,
      /\bprevailing\s+party\s+entitled\s+to\s+recover\s+(?:reasonable\s+)?attorneys'?\s+fees\b/gi,
    ],
    checklistQuestions: [
      'Would resolving an unpaid invoice require traveling out of state or out of country?',
      'Does mandatory arbitration block low-cost small claims court for fee collection?',
      'Can remote video hearings or a mutually convenient neutral venue be specified?',
    ],
    suggestedRedline:
      'Preserve small-claims court jurisdiction for unpaid fee claims, permit remote arbitration hearings, and confirm mutual prevailing-party fee recovery.',
  },
];

const SEVERITY_PRIORITY: Record<RiskSeverity, number> = {
  high: 3,
  medium: 2,
  review: 1,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCustomPattern(keyword: string): RegExp | null {
  const parts = keyword
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (parts.length === 0) return null;
  const source = parts
    .map((part) => {
      const escaped = escapeRegExp(part).replace(/\s+/g, '\\s+');
      const startsWord = /^[A-Za-z0-9]/.test(part);
      const endsWord = /[A-Za-z0-9]$/.test(part);
      return `${startsWord ? '\\b' : ''}${escaped}${endsWord ? '\\b' : ''}`;
    })
    .join('|');
  return new RegExp(`(?:${source})`, 'gi');
}

function computeLineNumber(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function extractClauseExcerpt(text: string, start: number, end: number): string {
  const lineStart = Math.max(0, text.lastIndexOf('\n', start - 1) + 1);
  const nextBreak = text.indexOf('\n', end);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;
  const rawParagraph = text.slice(lineStart, lineEnd).replace(/\s+/g, ' ').trim();
  if (rawParagraph.length <= 240) {
    return rawParagraph;
  }
  const windowStart = Math.max(0, start - 90);
  const windowEnd = Math.min(text.length, end + 130);
  const snippet = text.slice(windowStart, windowEnd).replace(/\s+/g, ' ').trim();
  const prefix = windowStart > 0 ? '...' : '';
  const suffix = windowEnd < text.length ? '...' : '';
  return `${prefix}${snippet}${suffix}`;
}

function findRuleMatches(text: string, rule: InternalRule): ClauseMatch[] {
  const rawRanges: { start: number; end: number; matchedText: string }[] = [];

  for (const pattern of rule.patterns) {
    const cloned = new RegExp(pattern.source, pattern.flags);
    let execResult: RegExpExecArray | null = cloned.exec(text);
    while (execResult !== null) {
      const matchedText = execResult[0];
      if (matchedText.length === 0) {
        cloned.lastIndex += 1;
        execResult = cloned.exec(text);
        continue;
      }
      const start = execResult.index;
      const end = start + matchedText.length;
      const overlaps = rawRanges.some(
        (existing) => start < existing.end && end > existing.start
      );
      if (!overlaps) {
        rawRanges.push({ start, end, matchedText });
      }
      execResult = cloned.exec(text);
    }
  }

  rawRanges.sort((a, b) => a.start - b.start);

  return rawRanges.map((range, idx) => ({
    id: `${rule.id}-${idx + 1}`,
    ruleId: rule.id,
    title: rule.title,
    severity: rule.severity,
    matchedText: range.matchedText,
    startIndex: range.start,
    endIndex: range.end,
    clauseExcerpt: extractClauseExcerpt(text, range.start, range.end),
    lineNumber: computeLineNumber(text, range.start),
    checklistQuestions: rule.checklistQuestions,
    suggestedRedline: rule.suggestedRedline,
    isCustom: rule.isCustom,
  }));
}

function buildHighlightSegments(text: string, matches: ClauseMatch[]): HighlightSegment[] {
  if (!text) return [];
  if (matches.length === 0) {
    return [
      {
        id: 'seg-0',
        text,
        isHighlight: false,
        matchIds: [],
        titles: [],
      },
    ];
  }

  const boundaries = new Set<number>([0, text.length]);
  for (const match of matches) {
    boundaries.add(match.startIndex);
    boundaries.add(match.endIndex);
  }

  const points = Array.from(boundaries).sort((a, b) => a - b);
  const segments: HighlightSegment[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const segStart = points[i];
    const segEnd = points[i + 1];
    if (segStart === undefined || segEnd === undefined || segEnd <= segStart) continue;

    const sliceText = text.slice(segStart, segEnd);
    const activeMatches = matches.filter(
      (match) => match.startIndex <= segStart && match.endIndex >= segEnd
    );

    if (activeMatches.length === 0) {
      const previous = segments[segments.length - 1];
      if (previous && !previous.isHighlight) {
        previous.text += sliceText;
      } else {
        segments.push({
          id: `seg-${segments.length}`,
          text: sliceText,
          isHighlight: false,
          matchIds: [],
          titles: [],
        });
      }
      continue;
    }

    const sortedActive = [...activeMatches].sort(
      (a, b) =>
        SEVERITY_PRIORITY[b.severity] - SEVERITY_PRIORITY[a.severity] ||
        a.startIndex - b.startIndex
    );

    const primary = sortedActive[0];
    if (!primary) continue;

    segments.push({
      id: `seg-${segments.length}`,
      text: sliceText,
      isHighlight: true,
      primaryMatchId: primary.id,
      matchIds: sortedActive.map((item) => item.id),
      severity: primary.severity,
      titles: Array.from(new Set(sortedActive.map((item) => item.title))),
    });
  }

  return segments;
}

function computeRiskScore(categories: CategorySummary[]): number {
  let points = 0;
  for (const category of categories) {
    if (category.status === 'clear') continue;
    const base =
      category.severity === 'high' ? 18 : category.severity === 'medium' ? 11 : 6;
    const extraMatches = Math.min(3, Math.max(0, category.matches.length - 1));
    points += base + extraMatches * 2;
  }
  return Math.min(100, points);
}

function getRiskLabel(
  score: number,
  totalMatches: number
): ContractAnalysis['riskLabel'] {
  if (totalMatches === 0) return 'Clean';
  if (score >= 70) return 'High Risk';
  if (score >= 45) return 'Elevated Risk';
  if (score >= 20) return 'Moderate Risk';
  return 'Low Risk';
}

const LEASE_RULES: readonly InternalRule[] = [
  {
    id: 'lease-security-deposit',
    title: 'Security Deposit Terms',
    severity: 'high',
    summary:
      'Governs deposit amount, permissible deductions (check wear-and-tear language), and refund timelines.',
    patterns: [
      /\bsecurity\s+deposit\b/gi,
      /\bordinary\s+wear\s+and\s+tear\b/gi,
      /\bnon-?refundable\s+deposit\b/gi,
      /\bdeductions?\s+may\s+cover\b/gi,
      /\bdeposit\s+forfeit/gi,
    ],
    checklistQuestions: [
      'Are normal wear and tear explicitly excluded from deposit deductions?',
      'Does the refund window comply with local statutory deadlines (often 14–30 days)?',
      'Is an itemized written statement required before any deduction?',
    ],
    suggestedRedline:
      'Exclude normal wear and tear, require an itemized written receipt for deductions, and specify return within your local legal deadline.',
  },
  {
    id: 'lease-rent-increase',
    title: 'Rent Increase / Escalation',
    severity: 'high',
    summary:
      'Allows periodic rent hikes or uncapped adjustments during renewal or mid-term.',
    patterns: [
      /\brent\s+increase\b/gi,
      /\bescalation\s+clause\b/gi,
      /\badjust\s+rent\b/gi,
      /\bannual\s+increase\b/gi,
      /\bmarket\s+rate\s+adjustment\b/gi,
    ],
    checklistQuestions: [
      'Is rent fixed for the entire initial lease term?',
      'Is there a percentage cap and mandatory advance notice before any increase?',
      'Can you decline a renewal increase without penalty?',
    ],
    suggestedRedline:
      'Keep base rent fixed through the initial term and require at least 60 days written notice with an agreed cap for renewals.',
  },
  {
    id: 'lease-early-termination',
    title: 'Notice Period & Early Termination',
    severity: 'high',
    summary:
      'Sets exit penalties, notice windows, or break-lease liabilities if you need to leave early.',
    patterns: [
      /\bearly\s+termination\b/gi,
      /\bbreak\s+(?:the\s+)?lease\b/gi,
      /\btermination\s+fee\b/gi,
      /\b(?:30|60|90)\s+days\s+written\s+notice\b/gi,
      /\bliquidated\s+damages\b/gi,
    ],
    checklistQuestions: [
      'How many months of penalty apply if you relocate for work or family?',
      'Is there a duty for the landlord to mitigate damages by re-letting the unit?',
      'What notice window is required for normal non-renewal at lease end?',
    ],
    suggestedRedline:
      'Cap any break-lease fee clearly (or waive once a qualified replacement tenant moves in) and confirm notice periods are mutual.',
  },
  {
    id: 'lease-maintenance-repairs',
    title: 'Maintenance & Repair Responsibilities',
    severity: 'medium',
    summary:
      'Shifts major appliance, HVAC, plumbing, or structural repair costs onto the tenant.',
    patterns: [
      /\bpay\s+for\s+all\s+repairs\b/gi,
      /\bstructural\s+repairs?\b/gi,
      /\bhvac\s+servicing\b/gi,
      /\bmaintenance\s+and\s+repairs?\b/gi,
      /\bat\s+tenant'?s\s+(?:sole\s+)?expense\b/gi,
    ],
    checklistQuestions: [
      'Are structural, roof, plumbing, electrical, and major appliance failures strictly the landlord responsibility?',
      'Is there a clear emergency repair contact and response SLA (e.g., 24–48 hours for heat/water)?',
    ],
    suggestedRedline:
      'Assign structural, utility-line, and major appliance repairs (not caused by tenant negligence) solely to the landlord.',
  },
  {
    id: 'lease-subletting-guests',
    title: 'Subletting & Guest Restrictions',
    severity: 'medium',
    summary:
      'Restricts roommates, sublets, or overnight guest stays beyond short visits.',
    patterns: [
      /\bsublet(?:ting)?\b/gi,
      /\bshort-?term\s+rental\b/gi,
      /\bovernight\s+guests?\b/gi,
      /\bno\s+assignment\b/gi,
    ],
    checklistQuestions: [
      'Can landlord consent to a qualified subtenant be withheld unreasonably?',
      'Are guest stay limits practical for visiting family or partners?',
    ],
    suggestedRedline:
      'State that consent for a qualified subtenant will not be unreasonably withheld and clarify reasonable overnight guest allowances.',
  },
  {
    id: 'lease-late-fees',
    title: 'Late Fees & Penalties',
    severity: 'medium',
    summary:
      'Imposes steep daily, weekly, or percentage penalties with short or zero grace periods.',
    patterns: [
      /\blate\s+fee\b/gi,
      /\bgrace\s+period\b/gi,
      /\bpenalty\s+of\b/gi,
      /\bbounced\s+check\b/gi,
    ],
    checklistQuestions: [
      'Is there a grace period (commonly 3–5 days) covering bank holidays or weekends?',
      'Is the fee capped at a reasonable flat amount allowed under local law?',
    ],
    suggestedRedline:
      'Include a 5-day grace period and cap late fees at a single reasonable flat amount rather than compounding weekly interest.',
  },
  {
    id: 'lease-auto-renewal',
    title: 'Renewal / Auto-Renewal',
    severity: 'medium',
    summary:
      'Automatically locks tenants into another full year unless advance notice is sent.',
    patterns: [
      /\bautomatically\s+renew(?:s|ed|al)?\b/gi,
      /\bauto-?renewal\b/gi,
      /\bsuccessive\s+(?:one-?year|annual|12-?month|renewal)\s+terms?\b/gi,
      /\bmonth-?to-?month\b/gi,
    ],
    checklistQuestions: [
      'Does the lease convert cleanly to month-to-month after the first year, or lock you in for another 12 months?',
      'What exact calendar date must your non-renewal notice be sent?',
    ],
    suggestedRedline:
      'Convert the tenancy to month-to-month after expiration unless both parties sign a written renewal.',
  },
  {
    id: 'lease-condition-report',
    title: 'Inventory / Condition Report',
    severity: 'review',
    summary:
      'Sets strict deadlines for documenting pre-existing damage at move-in.',
    patterns: [
      /\bcondition\s+report\b/gi,
      /\binventory\s+checklist\b/gi,
      /\bmove-?in\s+inspection\b/gi,
      /\bperfect\s+condition\b/gi,
    ],
    checklistQuestions: [
      'Do you have at least 7 days (not just 48 hours) to inspect and photograph defects?',
      'Will both parties sign and retain copies of timestamped move-in photos?',
    ],
    suggestedRedline:
      'Allow 7 calendar days after move-in to submit documented photos and notes to the condition report.',
  },
  {
    id: 'lease-utilities',
    title: 'Utilities Responsibility',
    severity: 'review',
    summary:
      'Lists which utilities, trash, water, sewage, or HOA fees fall on the tenant.',
    patterns: [
      /\bresponsib(?:le|ility)\s+for\s+(?:all\s+)?utilities\b/gi,
      /\belectricity,?\s+water\b/gi,
      /\btrash\s+removal\b/gi,
      /\bsewage\b/gi,
      /\bhoa\s+fees?\b/gi,
    ],
    checklistQuestions: [
      'Are shared meters separated clearly so you are not paying for common areas or neighboring units?',
      'Are municipal water, trash, and HOA assessments explicitly allocated?',
    ],
    suggestedRedline:
      'Enumerate exact tenant-paid individually metered utilities and specify landlord responsibility for HOA and building-wide charges.',
  },
  {
    id: 'lease-jurisdiction',
    title: 'Dispute / Legal Jurisdiction',
    severity: 'review',
    summary:
      'Forces tenancy disputes into binding arbitration, distant venues, or jury waivers.',
    patterns: [
      /\bbinding\s+arbitration\b/gi,
      /\bjury\s+trial\s+waiver\b/gi,
      /\bgoverned\s+by\s+the\s+laws\s+of\b/gi,
      /\bexclusive\s+jurisdiction\b/gi,
      /\bvenue\s+shall\s+lie\b/gi,
    ],
    checklistQuestions: [
      'Is the governing law set to where the property is physically located?',
      'Are local housing court and small-claims remedies preserved?',
    ],
    suggestedRedline:
      'Set governing law and venue to the property location and preserve statutory tenant rights and small-claims access.',
  },
];

export function analyzeContractText(
  text: string,
  customRules: readonly CustomKeywordRule[] = [],
  docType: ContractDocType = 'contract-nda'
): ContractAnalysis {
  const normalizedCustom: InternalRule[] = [];
  for (const custom of customRules) {
    const pattern = buildCustomPattern(custom.keyword);
    if (!pattern) continue;
    normalizedCustom.push({
      id: `custom-${custom.id}`,
      title: custom.title.trim() || custom.keyword.trim(),
      severity: custom.severity,
      summary: `Custom keyword watch: "${custom.keyword.trim()}"`,
      patterns: [pattern],
      checklistQuestions: [
        custom.question.trim() ||
          `Verify how "${custom.keyword.trim()}" affects your scope, liability, or exit rights.`,
      ],
      suggestedRedline: `Review occurrences of "${custom.keyword.trim()}" and negotiate written clarification if ambiguous.`,
      isCustom: true,
    });
  }

  const baseRules = docType === 'lease-tenancy' ? LEASE_RULES : BUILTIN_RULES;
  const allRules = [...baseRules, ...normalizedCustom];
  const categories: CategorySummary[] = [];
  const allMatches: ClauseMatch[] = [];

  for (const rule of allRules) {
    const ruleMatches = text.trim().length > 0 ? findRuleMatches(text, rule) : [];
    allMatches.push(...ruleMatches);
    categories.push({
      ruleId: rule.id,
      title: rule.title,
      severity: rule.severity,
      summary: rule.summary,
      status: ruleMatches.length > 0 ? 'flagged' : 'clear',
      matches: ruleMatches,
      checklistQuestions: rule.checklistQuestions,
      suggestedRedline: rule.suggestedRedline,
      isCustom: rule.isCustom,
    });
  }

  allMatches.sort((a, b) => a.startIndex - b.startIndex);

  const highCount = categories.reduce(
    (sum, cat) => (cat.severity === 'high' ? sum + cat.matches.length : sum),
    0
  );
  const mediumCount = categories.reduce(
    (sum, cat) => (cat.severity === 'medium' ? sum + cat.matches.length : sum),
    0
  );
  const reviewCount = categories.reduce(
    (sum, cat) => (cat.severity === 'review' ? sum + cat.matches.length : sum),
    0
  );
  const flaggedCategories = categories.filter((cat) => cat.status === 'flagged').length;
  const riskScore = text.trim().length > 0 ? computeRiskScore(categories) : 0;
  const trimmed = text.trim();
  const wordCount = trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;

  return {
    riskScore,
    riskLabel: getRiskLabel(riskScore, allMatches.length),
    highCount,
    mediumCount,
    reviewCount,
    totalMatches: allMatches.length,
    flaggedCategories,
    totalCategories: categories.length,
    categories,
    matches: allMatches,
    segments: buildHighlightSegments(text, allMatches),
    wordCount,
    charCount: text.length,
  };
}
