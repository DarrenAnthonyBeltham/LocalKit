import type { ContractAnalysis } from './types';

function formatSeverityLabel(severity: 'high' | 'medium' | 'review'): string {
  if (severity === 'high') return 'HIGH';
  if (severity === 'medium') return 'MEDIUM';
  return 'REVIEW';
}

export function buildRedlineMarkdownReport(
  analysis: ContractAnalysis,
  documentTitle: string,
  checkedIds: ReadonlySet<string>
): string {
  const lines: string[] = [];
  const safeTitle = documentTitle.trim() || 'Contract & NDA Review';
  const generatedAt = new Date().toISOString().slice(0, 10);

  lines.push(`# Contract & NDA Redline Checklist — ${safeTitle}`);
  lines.push('');
  lines.push('> Automated local keyword checklist — not legal advice.');
  lines.push('');
  lines.push(`- **Generated:** ${generatedAt}`);
  lines.push(`- **Risk Index:** ${analysis.riskScore}/100 (${analysis.riskLabel})`);
  lines.push(
    `- **Flagged Categories:** ${analysis.flaggedCategories} of ${analysis.totalCategories}`
  );
  lines.push(
    `- **Total Signals:** ${analysis.totalMatches} (High: ${analysis.highCount}, Medium: ${analysis.mediumCount}, Review: ${analysis.reviewCount})`
  );
  lines.push(`- **Document Size:** ${analysis.wordCount.toLocaleString()} words`);
  lines.push('');

  const flagged = analysis.categories.filter((cat) => cat.status === 'flagged');
  const clear = analysis.categories.filter((cat) => cat.status === 'clear');

  lines.push('## Flagged Clauses & Negotiation Checklist');
  lines.push('');

  if (flagged.length === 0) {
    lines.push('No risk patterns matched the current ruleset.');
    lines.push('');
  } else {
    for (const category of flagged) {
      const doneMark = checkedIds.has(category.ruleId) ? 'x' : ' ';
      lines.push(
        `### [${doneMark}] [${formatSeverityLabel(category.severity)}] ${category.title} (${category.matches.length} ${category.matches.length === 1 ? 'match' : 'matches'})`
      );
      lines.push('');
      lines.push(category.summary);
      lines.push('');
      lines.push('**Matched Excerpts:**');
      for (const match of category.matches) {
        lines.push(`- Line ${match.lineNumber} (\`${match.matchedText}\`): "${match.clauseExcerpt}"`);
      }
      lines.push('');
      lines.push('**Negotiation Questions:**');
      for (const question of category.checklistQuestions) {
        lines.push(`- [ ] ${question}`);
      }
      lines.push('');
      lines.push(`**Suggested Redline Direction:** ${category.suggestedRedline}`);
      lines.push('');
    }
  }

  if (clear.length > 0) {
    lines.push('## Clear Categories (No Keyword Signals Detected)');
    lines.push('');
    for (const category of clear) {
      const doneMark = checkedIds.has(category.ruleId) ? 'x' : ' ';
      lines.push(`- [${doneMark}] ${category.title}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function downloadMarkdownFile(markdown: string, documentTitle: string): void {
  const slug = (documentTitle || 'contract-redline-checklist')
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const filename = `${slug || 'contract'}-redline-checklist.md`;
  const encoded = new TextEncoder().encode(markdown);
  const blob = new Blob([new Uint8Array(encoded)], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
