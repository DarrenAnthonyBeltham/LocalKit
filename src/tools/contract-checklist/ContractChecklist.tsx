import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  FileWarning,
  Loader2,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DropOverlay, InspectorSection, SegmentedControl } from '../../components/ui/StudioControls';
import { getProStatus, openProModal } from '../../lib/license';
import { consumeHandoffPayloads } from '../../lib/transfer';
import DocumentStage, {
  type DocumentViewMode,
  type ScrollRequest,
} from './DocumentStage';
import { buildRedlineMarkdownReport, downloadMarkdownFile } from './exporter';
import { extractTextFromPdfFile } from './pdfExtractor';
import { analyzeContractText } from './rules';
import { SAMPLE_CONTRACT_TITLE, SAMPLE_FREELANCE_MSA } from './sampleContract';
import { SAMPLE_LEASE_TEXT, SAMPLE_LEASE_TITLE } from './sampleLease';
import type { CategorySummary, ContractDocType, CustomKeywordRule, RiskSeverity } from './types';

const CUSTOM_RULES_STORAGE_KEY = 'localkit_contract_custom_rules';

type ChecklistFilter = 'all' | 'flagged' | 'high' | 'medium' | 'review';

function loadSavedCustomRules(): CustomKeywordRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomKeywordRule =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as CustomKeywordRule).id === 'string' &&
        typeof (item as CustomKeywordRule).keyword === 'string'
    );
  } catch {
    return [];
  }
}

function getSeverityBadgeClass(severity: RiskSeverity, isClear: boolean): string {
  if (isClear) {
    return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400';
  }
  if (severity === 'high') {
    return 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  if (severity === 'medium') {
    return 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300';
  }
  return 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
}

function getSeverityLabel(severity: RiskSeverity): string {
  if (severity === 'high') return 'High';
  if (severity === 'medium') return 'Medium';
  return 'Review';
}

function getRiskMeterStyle(score: number, totalMatches: number): {
  barClass: string;
  textClass: string;
} {
  if (totalMatches === 0) {
    return {
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-400',
    };
  }
  if (score >= 70) {
    return {
      barClass: 'bg-rose-500',
      textClass: 'text-rose-700 dark:text-rose-400',
    };
  }
  if (score >= 45) {
    return {
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    barClass: 'bg-indigo-600 dark:bg-indigo-500',
    textClass: 'text-indigo-700 dark:text-indigo-400',
  };
}

export default function ContractChecklist() {
  const [isPro, setIsPro] = useState(false);
  const [docType, setDocType] = useState<ContractDocType>('contract-nda');
  const [contractText, setContractText] = useState('');
  const [documentTitle, setDocumentTitle] = useState('Pasted Contract');
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<DocumentViewMode>('annotated');
  const [filter, setFilter] = useState<ChecklistFilter>('all');
  const [expandedRuleIds, setExpandedRuleIds] = useState<Set<string>>(() => new Set());
  const [checkedRuleIds, setCheckedRuleIds] = useState<Set<string>>(() => new Set());
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [scrollRequest, setScrollRequest] = useState<ScrollRequest | null>(null);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [customRules, setCustomRules] = useState<CustomKeywordRule[]>([]);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleKeyword, setNewRuleKeyword] = useState('');
  const [newRuleSeverity, setNewRuleSeverity] = useState<RiskSeverity>('medium');
  const [newRuleQuestion, setNewRuleQuestion] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const categoryRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    setIsPro(getProStatus().isPro);
    setCustomRules(loadSavedCustomRules());

    void consumeHandoffPayloads('offer-to-contract')
      .then((handoffs) => {
        const latest = handoffs[handoffs.length - 1];
        if (!latest) return;
        const p = latest.payload;
        setDocType('contract-nda');
        setDocumentTitle(`${p.company || 'Company'} — ${p.roleTitle || 'Offer'} Contract`);
        setStatusMessage(
          `Ready to review offer from ${p.company || 'Company'} (${p.roleTitle || 'Role'}${p.salaryRange ? `, ${p.salaryRange}` : ''}). Paste or upload the contract PDF below.`
        );
      })
      .catch(() => {});

    const handleProChange = () => {
      setIsPro(getProStatus().isPro);
    };
    window.addEventListener('pro-status-changed', handleProChange);
    return () => window.removeEventListener('pro-status-changed', handleProChange);
  }, []);

  const activeCustomRules = isPro ? customRules : [];

  const analysis = useMemo(
    () => analyzeContractText(contractText, activeCustomRules, docType),
    [contractText, activeCustomRules, docType]
  );

  const hasText = contractText.trim().length > 0;

  const visibleCategories = useMemo(() => {
    return analysis.categories.filter((category) => {
      if (filter === 'all') return true;
      if (filter === 'flagged') return category.status === 'flagged';
      return category.severity === filter && category.status === 'flagged';
    });
  }, [analysis.categories, filter]);

  function persistCustomRules(next: CustomKeywordRule[]) {
    setCustomRules(next);
    try {
      localStorage.setItem(CUSTOM_RULES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      setErrorMessage('Unable to save custom keyword rules to browser storage.');
    }
  }

  function handleLoadSample() {
    setErrorMessage(null);
    if (docType === 'lease-tenancy') {
      setContractText(SAMPLE_LEASE_TEXT);
      setDocumentTitle(SAMPLE_LEASE_TITLE);
      setExpandedRuleIds(new Set(['lease-security-deposit']));
      setStatusMessage('Sample residential lease loaded and scanned locally.');
    } else {
      setContractText(SAMPLE_FREELANCE_MSA);
      setDocumentTitle(SAMPLE_CONTRACT_TITLE);
      setExpandedRuleIds(new Set(['broad-ip']));
      setStatusMessage('Sample Freelance MSA loaded and scanned locally.');
    }
    setPageCount(null);
    setViewMode('annotated');
    setActiveMatchId(null);
    setCheckedRuleIds(new Set());
  }

  function handleClear() {
    setContractText('');
    setDocumentTitle('Pasted Contract');
    setPageCount(null);
    setActiveMatchId(null);
    setExpandedRuleIds(new Set());
    setCheckedRuleIds(new Set());
    setErrorMessage(null);
    setStatusMessage(null);
  }

  async function processIncomingFiles(files: File[]) {
    const file = files[0];
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);

    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const isPlainText =
      file.type.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.md');

    if (!isPdf && !isPlainText) {
      setErrorMessage(
        `Unsupported file type "${file.name}". Drop a .pdf or .txt contract, or paste text directly.`
      );
      return;
    }

    if (isPlainText) {
      try {
        const text = await file.text();
        if (!text.trim()) {
          setErrorMessage(`"${file.name}" does not contain any readable text.`);
          return;
        }
        setContractText(text);
        setDocumentTitle(file.name);
        setPageCount(null);
        setViewMode('annotated');
        setActiveMatchId(null);
        setCheckedRuleIds(new Set());
        setStatusMessage(`Loaded "${file.name}" locally.`);
      } catch {
        setErrorMessage(`Unable to read "${file.name}".`);
      }
      return;
    }

    setIsExtractingPdf(true);
    try {
      const result = await extractTextFromPdfFile(file);
      setContractText(result.text);
      setDocumentTitle(file.name);
      setPageCount(result.pageCount);
      setViewMode('annotated');
      setActiveMatchId(null);
      setCheckedRuleIds(new Set());
      const firstAnalysis = analyzeContractText(result.text, activeCustomRules, docType);
      const firstFlagged = firstAnalysis.categories.find((c) => c.status === 'flagged');
      setExpandedRuleIds(firstFlagged ? new Set([firstFlagged.ruleId]) : new Set());
      setStatusMessage(
        `Extracted ${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'} from "${file.name}" locally.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to extract text from this PDF file.'
      );
    } finally {
      setIsExtractingPdf(false);
    }
  }

  function handleFlagClick(ruleId: string, matchId: string) {
    setActiveMatchId(matchId);
    setViewMode('annotated');
    setExpandedRuleIds((prev) => {
      const next = new Set(prev);
      next.add(ruleId);
      return next;
    });
    setScrollRequest((prev) => ({
      matchId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }

  function handleDocumentMatchClick(matchId: string) {
    const match = analysis.matches.find((item) => item.id === matchId);
    if (!match) return;
    setActiveMatchId(matchId);
    setExpandedRuleIds((prev) => {
      const next = new Set(prev);
      next.add(match.ruleId);
      return next;
    });
    const categoryNode = categoryRefs.current.get(match.ruleId);
    if (categoryNode) {
      categoryNode.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function toggleExpandedCategory(ruleId: string) {
    setExpandedRuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) {
        next.delete(ruleId);
      } else {
        next.add(ruleId);
      }
      return next;
    });
  }

  function toggleCheckedCategory(ruleId: string) {
    setCheckedRuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) {
        next.delete(ruleId);
      } else {
        next.add(ruleId);
      }
      return next;
    });
  }

  function handleAddCustomRule(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isPro) {
      openProModal();
      return;
    }
    const keyword = newRuleKeyword.trim();
    if (!keyword) {
      setErrorMessage('Enter at least one keyword or phrase for your custom rule.');
      return;
    }
    const created: CustomKeywordRule = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: newRuleTitle.trim() || `Custom: ${keyword}`,
      keyword,
      severity: newRuleSeverity,
      question:
        newRuleQuestion.trim() ||
        `Does "${keyword}" create an unintended restriction, cost, or obligation?`,
    };
    persistCustomRules([...customRules, created]);
    setNewRuleTitle('');
    setNewRuleKeyword('');
    setNewRuleQuestion('');
    setErrorMessage(null);
    setStatusMessage(`Added custom keyword rule "${created.title}".`);
  }

  function handleDeleteCustomRule(id: string) {
    if (!isPro) {
      openProModal();
      return;
    }
    persistCustomRules(customRules.filter((rule) => rule.id !== id));
  }

  function handleExportMarkdown() {
    if (!isPro) {
      openProModal();
      return;
    }
    if (!hasText) {
      setErrorMessage('Load or paste a contract before exporting a Redline Checklist.');
      return;
    }
    const markdown = buildRedlineMarkdownReport(
      analysis,
      documentTitle,
      checkedRuleIds
    );
    downloadMarkdownFile(markdown, documentTitle);
    setStatusMessage('Exported Markdown (.md) Redline Checklist.');
  }

  function handlePrintChecklist() {
    if (!isPro) {
      openProModal();
      return;
    }
    if (!hasText) {
      setErrorMessage('Load or paste a contract before printing a Redline Checklist.');
      return;
    }
    window.print();
  }

  const meterTone = getRiskMeterStyle(analysis.riskScore, analysis.totalMatches);

  return (
    <>
      <div className="no-print space-y-4">
        <DropOverlay
          onDropFiles={(files) => {
            void processIncomingFiles(files);
          }}
          title="Drop contract PDF to scan locally"
          subtitle="Text is extracted in your browser via pdfjs-dist • 0B uploaded"
          acceptLabel="PDF or TXT • 100% client-side"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf,.txt,text/plain"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length > 0) {
              void processIncomingFiles(files);
            }
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800/80 dark:bg-[#111113]">
          <div className="flex items-start gap-2.5 sm:items-center">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 sm:mt-0 dark:text-zinc-400" />
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Automated local keyword checklist — not legal advice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<ContractDocType>
              value={docType}
              onChange={(next) => {
                setDocType(next);
                setActiveMatchId(null);
                setCheckedRuleIds(new Set());
                setExpandedRuleIds(new Set());
              }}
              ariaLabel="Document rule set"
              options={[
                { value: 'contract-nda', label: 'Contract & NDA (8)' },
                { value: 'lease-tenancy', label: 'Lease & Tenancy (10)' },
              ]}
            />
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800/80 dark:bg-[#18181B] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{docType === 'lease-tenancy' ? 'Load Sample Lease' : 'Load Sample Freelance MSA'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isExtractingPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {isExtractingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{isExtractingPdf ? 'Scanning PDF...' : 'Upload PDF'}</span>
            </button>

            {hasText && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="flex-1 leading-relaxed">{errorMessage}</div>
          </div>
        )}

        {statusMessage && !errorMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-2 text-xs text-zinc-700 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-300"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{statusMessage}</span>
            </span>
          </div>
        )}

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <aside
            aria-label="Risk summary and interactive checklist"
            className="w-full min-w-0 overflow-hidden rounded-xl border border-zinc-200/80 bg-white lg:w-[440px] lg:shrink-0 xl:w-[468px] dark:border-zinc-800/80 dark:bg-[#111113]"
          >
            <div className="border-b border-zinc-200/80 px-4 py-3.5 dark:border-zinc-800/80">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                    Risk Summary Meter
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-semibold tracking-tight tabular-readout text-zinc-950 dark:text-white">
                      {hasText ? analysis.riskScore : 0}
                    </span>
                    <span className="font-mono text-xs text-zinc-400 dark:text-zinc-500">
                      / 100
                    </span>
                    <span className={`text-xs font-semibold ${hasText ? meterTone.textClass : 'text-zinc-500 dark:text-zinc-400'}`}>
                      {hasText ? analysis.riskLabel : 'Awaiting Contract'}
                    </span>
                  </div>
                </div>

                <span className="rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] tabular-readout text-zinc-600 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400">
                  {analysis.flaggedCategories}/{analysis.totalCategories} flagged
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                <div
                  className={`h-full transition-all duration-300 ${hasText ? meterTone.barClass : 'bg-zinc-300 dark:bg-zinc-700'}`}
                  style={{ width: `${hasText ? Math.max(analysis.totalMatches > 0 ? 6 : 0, analysis.riskScore) : 0}%` }}
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800/80 dark:bg-[#09090B]">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    High
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-readout text-rose-600 dark:text-rose-400">
                    {analysis.highCount}
                  </div>
                </div>
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800/80 dark:bg-[#09090B]">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Medium
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-readout text-amber-600 dark:text-amber-400">
                    {analysis.mediumCount}
                  </div>
                </div>
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-2.5 py-1.5 dark:border-zinc-800/80 dark:bg-[#09090B]">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Review
                  </div>
                  <div className="font-mono text-sm font-semibold tabular-readout text-indigo-600 dark:text-indigo-400">
                    {analysis.reviewCount}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'All (8+)'],
                    ['flagged', 'Flagged'],
                    ['high', 'High'],
                    ['medium', 'Medium'],
                    ['review', 'Review'],
                  ] as const
                ).map(([key, label]) => {
                  const active = filter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`h-6 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200/80 bg-white text-zinc-600 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="max-h-[54vh] divide-y divide-zinc-200/80 overflow-y-auto dark:divide-zinc-800/80">
              {visibleCategories.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No categories match this filter.
                </div>
              ) : (
                visibleCategories.map((category: CategorySummary) => {
                  const isFlagged = category.status === 'flagged';
                  const isExpanded = expandedRuleIds.has(category.ruleId);
                  const isChecked = checkedRuleIds.has(category.ruleId);

                  return (
                    <article
                      key={category.ruleId}
                      ref={(el) => {
                        if (el) {
                          categoryRefs.current.set(category.ruleId, el);
                        } else {
                          categoryRefs.current.delete(category.ruleId);
                        }
                      }}
                      className="px-4 py-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          aria-label={`Mark ${category.title} as reviewed`}
                          onClick={() => toggleCheckedCategory(category.ruleId)}
                          className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                            isChecked
                              ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                              : 'border-zinc-300 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-[#09090B]'
                          }`}
                        >
                          {isChecked && <Check className="h-3 w-3" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpandedCategory(category.ruleId)}
                            className="flex w-full items-start justify-between gap-2 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center rounded border px-1.5 py-0.2 font-mono text-[10px] font-semibold uppercase ${getSeverityBadgeClass(
                                    category.severity,
                                    hasText && !isFlagged
                                  )}`}
                                >
                                  {hasText && !isFlagged
                                    ? 'Clear'
                                    : getSeverityLabel(category.severity)}
                                </span>
                                {category.isCustom && (
                                  <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.2 font-mono text-[10px] text-zinc-500 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-400">
                                    Custom
                                  </span>
                                )}
                                <span className="font-mono text-[10px] tabular-readout text-zinc-500 dark:text-zinc-400">
                                  {category.matches.length}{' '}
                                  {category.matches.length === 1 ? 'signal' : 'signals'}
                                </span>
                              </div>
                              <h3
                                className={`mt-1 text-xs font-semibold leading-snug ${
                                  isChecked
                                    ? 'text-zinc-400 line-through dark:text-zinc-500'
                                    : 'text-zinc-950 dark:text-white'
                                }`}
                              >
                                {category.title}
                              </h3>
                            </div>

                            <ChevronDown
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isFlagged && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {category.matches.map((match) => {
                                const isActive = activeMatchId === match.id;
                                return (
                                  <button
                                    key={match.id}
                                    type="button"
                                    onClick={() =>
                                      handleFlagClick(category.ruleId, match.id)
                                    }
                                    className={`inline-flex max-w-full items-center gap-1 rounded border px-2 py-0.5 text-left font-mono text-[10px] transition-colors ${
                                      isActive
                                        ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                                        : 'border-zinc-200/80 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white'
                                    }`}
                                  >
                                    <span className="truncate max-w-[180px]">
                                      &ldquo;{match.matchedText}&rdquo;
                                    </span>
                                    <span className="opacity-70">L{match.lineNumber}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {isExpanded && (
                            <div className="mt-2.5 space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs dark:border-zinc-800/80 dark:bg-[#09090B]">
                              <p className="text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                                {category.summary}
                              </p>

                              <div>
                                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  Negotiation Checklist Questions
                                </div>
                                <ul className="mt-1 space-y-1">
                                  {category.checklistQuestions.map((question, qIdx) => (
                                    <li
                                      key={qIdx}
                                      className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200"
                                    >
                                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                                      <span>{question}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="border-t border-zinc-200/80 pt-2 dark:border-zinc-800/80">
                                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  Suggested Redline
                                </span>
                                <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                                  {category.suggestedRedline}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            <div className="border-t border-zinc-200/80 dark:border-zinc-800/80">
              <InspectorSection
                title="Custom Keyword Rules"
                badge={isPro ? `${customRules.length} active` : 'Pro'}
                defaultOpen={false}
              >
                {!isPro ? (
                  <div className="space-y-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800/80 dark:bg-[#09090B]">
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Add custom deal-breaker keywords (e.g., exclusivity, kill fee, source escrow) with severity tags and negotiation prompts.
                    </p>
                    <button
                      type="button"
                      onClick={openProModal}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Unlock Custom Keyword Rules</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <form onSubmit={handleAddCustomRule} className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={newRuleTitle}
                          onChange={(e) => setNewRuleTitle(e.target.value)}
                          placeholder="Rule title (e.g. Exclusivity)"
                          aria-label="Custom rule title"
                          className="h-8 rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                        />
                        <select
                          value={newRuleSeverity}
                          onChange={(e) =>
                            setNewRuleSeverity(e.target.value as RiskSeverity)
                          }
                          aria-label="Custom rule severity"
                          className="h-8 rounded-md border border-zinc-200/80 bg-white px-2 text-xs text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                        >
                          <option value="high">High Severity</option>
                          <option value="medium">Medium Severity</option>
                          <option value="review">Review</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={newRuleKeyword}
                        onChange={(e) => setNewRuleKeyword(e.target.value)}
                        placeholder="Keywords (comma-separated, e.g. exclusive, kill fee)"
                        aria-label="Custom rule keywords"
                        className="h-8 w-full rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                      <input
                        type="text"
                        value={newRuleQuestion}
                        onChange={(e) => setNewRuleQuestion(e.target.value)}
                        placeholder="Checklist question (optional)"
                        aria-label="Custom checklist question"
                        className="h-8 w-full rounded-md border border-zinc-200/80 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800/80 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                      <button
                        type="submit"
                        className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-indigo-600 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Keyword Rule</span>
                      </button>
                    </form>

                    {customRules.length > 0 && (
                      <ul className="space-y-1.5">
                        {customRules.map((rule) => (
                          <li
                            key={rule.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-zinc-200/80 bg-zinc-50 px-2.5 py-1.5 text-xs dark:border-zinc-800/80 dark:bg-[#09090B]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                {rule.title}
                              </div>
                              <div className="truncate font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                                {rule.keyword} • {getSeverityLabel(rule.severity)}
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`Delete ${rule.title}`}
                              onClick={() => handleDeleteCustomRule(rule.id)}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-400 transition-colors hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </InspectorSection>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200/80 bg-zinc-50/60 px-4 py-3 dark:border-zinc-800/80 dark:bg-[#09090B]/60">
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-200/80 bg-white px-3 text-xs font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800/80 dark:bg-[#111113] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:text-white"
              >
                {isPro ? (
                  <Download className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                )}
                <span>Export .md</span>
              </button>

              <button
                type="button"
                onClick={handlePrintChecklist}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-zinc-950 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {isPro ? (
                  <Printer className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>Print Checklist</span>
              </button>
            </div>
          </aside>

          <DocumentStage
            contractText={contractText}
            documentTitle={documentTitle}
            pageCount={pageCount}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onTextChange={(nextText) => {
              if (!contractText.trim() && nextText.trim()) {
                setViewMode('edit');
              }
              setContractText(nextText);
              if (!nextText.trim()) {
                setPageCount(null);
              }
            }}
            onLoadSample={handleLoadSample}
            onTriggerPdfUpload={() => fileInputRef.current?.click()}
            segments={analysis.segments}
            matches={analysis.matches}
            wordCount={analysis.wordCount}
            activeMatchId={activeMatchId}
            scrollRequest={scrollRequest}
            onSelectMatch={handleDocumentMatchClick}
            isExtractingPdf={isExtractingPdf}
          />
        </div>
      </div>

      <section className="hidden print:block print-only-container text-black">
        <div className="border-b border-zinc-300 pb-3">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-xl font-bold tracking-tight">
              Contract &amp; NDA Redline Checklist
            </h1>
            <span className="font-mono text-xs text-zinc-600">
              LocalKit • 100% Local Analysis
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-600">
            Document: {documentTitle} • Risk Index: {analysis.riskScore}/100 ({analysis.riskLabel}) •{' '}
            {analysis.flaggedCategories}/{analysis.totalCategories} categories flagged
          </p>
          <p className="mt-1 text-[11px] font-medium text-zinc-700">
            Automated local keyword checklist — not legal advice.
          </p>
        </div>

        <div className="mt-4 space-y-4">
          {analysis.categories.map((category) => (
            <div
              key={category.ruleId}
              className="avoid-break rounded border border-zinc-300 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {checkedRuleIds.has(category.ruleId) ? '[x] ' : '[ ] '}
                  {category.title}
                </h2>
                <span className="font-mono text-[11px] uppercase">
                  {category.status === 'clear'
                    ? 'CLEAR'
                    : `${getSeverityLabel(category.severity)} (${category.matches.length})`}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-700">{category.summary}</p>
              {category.matches.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-zinc-200 pt-2">
                  {category.matches.map((match) => (
                    <p key={match.id} className="font-mono text-[11px] text-zinc-800">
                      Line {match.lineNumber} ({match.matchedText}): &ldquo;{match.clauseExcerpt}&rdquo;
                    </p>
                  ))}
                </div>
              )}
              <div className="mt-2 border-t border-zinc-200 pt-2">
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-zinc-800">
                  {category.checklistQuestions.map((question, idx) => (
                    <li key={idx}>{question}</li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs font-medium text-zinc-900">
                  Redline Direction: {category.suggestedRedline}
                </p>
              </div>
            </div>
          ))}
        </div>

        {!hasText && (
          <div className="mt-6 flex items-center gap-2 text-xs text-zinc-600">
            <FileWarning className="h-4 w-4" />
            <span>No contract text loaded.</span>
          </div>
        )}
      </section>
    </>
  );
}
