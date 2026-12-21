export type RiskSeverity = 'high' | 'medium' | 'review';

export type ContractDocType = 'contract-nda' | 'lease-tenancy';

export type BuiltInRuleId =
  | 'broad-ip'
  | 'non-compete'
  | 'unlimited-liability'
  | 'auto-renewal'
  | 'extended-payment'
  | 'unilateral-termination'
  | 'perpetual-confidentiality'
  | 'unfavorable-jurisdiction';

export type LeaseRuleId =
  | 'lease-security-deposit'
  | 'lease-rent-increase'
  | 'lease-early-termination'
  | 'lease-maintenance-repairs'
  | 'lease-subletting-guests'
  | 'lease-late-fees'
  | 'lease-auto-renewal'
  | 'lease-condition-report'
  | 'lease-utilities'
  | 'lease-jurisdiction';

export interface CustomKeywordRule {
  id: string;
  title: string;
  keyword: string;
  severity: RiskSeverity;
  question: string;
}

export interface RiskRuleDefinition {
  id: string;
  title: string;
  severity: RiskSeverity;
  summary: string;
  checklistQuestions: readonly string[];
  suggestedRedline: string;
  isCustom?: boolean;
}

export interface ClauseMatch {
  id: string;
  ruleId: string;
  title: string;
  severity: RiskSeverity;
  matchedText: string;
  startIndex: number;
  endIndex: number;
  clauseExcerpt: string;
  lineNumber: number;
  checklistQuestions: readonly string[];
  suggestedRedline: string;
  isCustom?: boolean;
}

export interface HighlightSegment {
  id: string;
  text: string;
  isHighlight: boolean;
  primaryMatchId?: string;
  matchIds: readonly string[];
  severity?: RiskSeverity;
  titles: readonly string[];
}

export interface CategorySummary {
  ruleId: string;
  title: string;
  severity: RiskSeverity;
  summary: string;
  status: 'flagged' | 'clear';
  matches: ClauseMatch[];
  checklistQuestions: readonly string[];
  suggestedRedline: string;
  isCustom?: boolean;
}

export interface ContractAnalysis {
  riskScore: number;
  riskLabel: 'Clean' | 'Low Risk' | 'Moderate Risk' | 'Elevated Risk' | 'High Risk';
  highCount: number;
  mediumCount: number;
  reviewCount: number;
  totalMatches: number;
  flaggedCategories: number;
  totalCategories: number;
  categories: CategorySummary[];
  matches: ClauseMatch[];
  segments: HighlightSegment[];
  wordCount: number;
  charCount: number;
}
