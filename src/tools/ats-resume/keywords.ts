import { flattenResumeText, type ResumeData } from './types';

export interface KeywordItem {
  key: string;
  label: string;
  count: number;
}

export interface KeywordAnalysis {
  score: number;
  matched: KeywordItem[];
  missing: KeywordItem[];
  total: number;
}

const SHORT_TECH_KEYWORDS = new Set([
  'ai',
  'ml',
  'go',
  'c#',
  'c++',
  'sql',
  'aws',
  'gcp',
  'css',
  'git',
  'api',
  'ci',
  'cd',
  'ui',
  'ux',
  'qa',
  'php',
  'vue',
  'seo',
  'ssr',
  'jwt',
  'orm',
  'dom',
  'npm',
  'ios',
  'k8s',
  'etl',
  'nlp',
  'llm',
  'rag',
  'sdk',
  'cli',
  'tdd',
  'bdd',
  'ddd',
  'xml',
  'svg',
  'pwa',
  'cdn',
  'dns',
  'tls',
  'ssl',
  'ssh',
  'tcp',
  'udp',
  'rpc',
  'ipc',
  'erp',
  'crm',
  'sap',
  'sre',
  'iac',
  'vpc',
  'iam',
  'eks',
  'ecs',
  'rds',
  'sns',
  'sqs',
  's3',
  '.net',
]);

const CANONICAL_LABELS: Record<string, string> = {
  ai: 'AI',
  ml: 'ML',
  sql: 'SQL',
  aws: 'AWS',
  gcp: 'GCP',
  css: 'CSS',
  html: 'HTML',
  api: 'API',
  apis: 'APIs',
  rest: 'REST',
  grpc: 'gRPC',
  graphql: 'GraphQL',
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  react: 'React',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  vue: 'Vue',
  astro: 'Astro',
  tailwind: 'Tailwind',
  docker: 'Docker',
  kubernetes: 'Kubernetes',
  k8s: 'K8s',
  postgresql: 'PostgreSQL',
  postgres: 'Postgres',
  mongodb: 'MongoDB',
  redis: 'Redis',
  python: 'Python',
  java: 'Java',
  golang: 'Golang',
  rust: 'Rust',
  'c++': 'C++',
  'c#': 'C#',
  '.net': '.NET',
  'ci/cd': 'CI/CD',
  ui: 'UI',
  ux: 'UX',
  qa: 'QA',
  seo: 'SEO',
  ssr: 'SSR',
  jwt: 'JWT',
  sdk: 'SDK',
  cli: 'CLI',
  llm: 'LLM',
  nlp: 'NLP',
  rag: 'RAG',
  sre: 'SRE',
  pwa: 'PWA',
  wasm: 'WASM',
  webassembly: 'WebAssembly',
  cloudflare: 'Cloudflare',
  indexeddb: 'IndexedDB',
  vitest: 'Vitest',
  playwright: 'Playwright',
  jest: 'Jest',
  cypress: 'Cypress',
  figma: 'Figma',
  terraform: 'Terraform',
  linux: 'Linux',
  agile: 'Agile',
  scrum: 'Scrum',
  saas: 'SaaS',
  git: 'Git',
  github: 'GitHub',
  gitlab: 'GitLab',
};

const STOP_WORDS = new Set([
  'with',
  'that',
  'this',
  'from',
  'have',
  'will',
  'your',
  'about',
  'their',
  'which',
  'into',
  'more',
  'also',
  'must',
  'such',
  'both',
  'make',
  'help',
  'good',
  'best',
  'join',
  'been',
  'being',
  'were',
  'what',
  'when',
  'where',
  'while',
  'other',
  'than',
  'then',
  'them',
  'they',
  'these',
  'those',
  'very',
  'just',
  'over',
  'some',
  'only',
  'most',
  'each',
  'through',
  'across',
  'within',
  'using',
  'based',
  'including',
  'between',
  'under',
  'above',
  'after',
  'before',
  'during',
  'without',
  'well',
  'high',
  'great',
  'strong',
  'ability',
  'skills',
  'skill',
  'years',
  'year',
  'work',
  'working',
  'works',
  'team',
  'teams',
  'experience',
  'experienced',
  'role',
  'position',
  'company',
  'looking',
  'seeking',
  'ideal',
  'candidate',
  'candidates',
  'requirements',
  'required',
  'responsibilities',
  'qualifications',
  'preferred',
  'minimum',
  'plus',
  'bonus',
  'benefits',
  'salary',
  'compensation',
  'remote',
  'hybrid',
  'onsite',
  'full',
  'time',
  'part',
  'equal',
  'opportunity',
  'employer',
  'apply',
  'application',
  'build',
  'building',
  'develop',
  'developing',
  'development',
  'create',
  'creating',
  'deliver',
  'delivering',
  'ensure',
  'drive',
  'driving',
  'support',
  'supporting',
  'collaborate',
  'collaborating',
  'cross',
  'functional',
  'fast',
  'paced',
  'environment',
  'culture',
  'people',
  'customers',
  'customer',
  'users',
  'user',
  'products',
  'product',
  'business',
  'solutions',
  'solution',
  'projects',
  'project',
  'new',
  'our',
  'you',
  'and',
  'the',
  'for',
  'are',
  'but',
  'not',
  'all',
  'can',
  'had',
  'her',
  'was',
  'one',
  'out',
  'day',
  'get',
  'has',
  'him',
  'his',
  'how',
  'its',
  'may',
  'now',
  'see',
  'two',
  'way',
  'who',
  'should',
  'would',
  'could',
  'like',
  'need',
  'needs',
  'want',
  'take',
  'know',
  'knowledge',
  'understanding',
  'familiarity',
  'proficiency',
  'proficient',
  'excellent',
  'communication',
  'written',
  'verbal',
  'problem',
  'solving',
  'detail',
  'oriented',
  'self',
  'motivated',
  'degree',
  'bachelor',
  'master',
  'related',
  'field',
  'equivalent',
  'hands',
  'proven',
  'track',
  'record',
  'passion',
  'passionate',
  'impact',
  'growth',
  'mission',
  'values',
  'world',
  'global',
  'modern',
  'complex',
  'multiple',
  'various',
  'level',
  'senior',
  'junior',
  'staff',
  'lead',
  'engineer',
  'engineering',
  'developer',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isKeywordInText(normalizedText: string, keyword: string): boolean {
  const escaped = escapeRegex(keyword);
  const pattern = new RegExp(`(^|[^a-z0-9+#.])(${escaped})(?=$|[^a-z0-9+#.]|\\.(?=$|[^a-z0-9]))`, 'i');
  return pattern.test(normalizedText);
}

function cleanToken(raw: string): string {
  return raw.replace(/^[^a-z0-9.#]+|[^a-z0-9+#]+$/gi, '');
}

function formatDisplayLabel(key: string, originalSample: string): string {
  const canonical = CANONICAL_LABELS[key];
  if (canonical) return canonical;
  if (/[A-Z]/.test(originalSample)) {
    return originalSample;
  }
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function analyzeJobMatch(resume: ResumeData, jobDesc: string): KeywordAnalysis | null {
  const trimmed = jobDesc.trim();
  if (!trimmed) return null;

  const rawTokens = trimmed
    .replace(/[,;:()[\]{}"'!?]/g, ' ')
    .split(/\s+/)
    .map(cleanToken)
    .filter((token) => token.length > 0);

  const counts = new Map<string, { count: number; sample: string }>();

  for (const token of rawTokens) {
    const key = token.toLowerCase();
    if (/^\d+$/.test(key)) continue;
    if (STOP_WORDS.has(key)) continue;
    const isShortAllowed = SHORT_TECH_KEYWORDS.has(key);
    if (!isShortAllowed && key.length < 4) continue;

    const existing = counts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(key, { count: 1, sample: token });
    }
  }

  const ranked: KeywordItem[] = Array.from(counts.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      return a[0].localeCompare(b[0]);
    })
    .slice(0, 20)
    .map(([key, meta]) => ({
      key,
      label: formatDisplayLabel(key, meta.sample),
      count: meta.count,
    }));

  if (ranked.length === 0) {
    return { score: 0, matched: [], missing: [], total: 0 };
  }

  const resumeText = flattenResumeText(resume);
  const matched: KeywordItem[] = [];
  const missing: KeywordItem[] = [];

  for (const item of ranked) {
    if (isKeywordInText(resumeText, item.key)) {
      matched.push(item);
    } else {
      missing.push(item);
    }
  }

  const score = Math.round((matched.length / ranked.length) * 100);
  return {
    score,
    matched,
    missing,
    total: ranked.length,
  };
}

export function appendSkillToResume(currentSkills: string, skillLabel: string): string {
  const normalizedTarget = skillLabel.trim().toLowerCase();
  if (!normalizedTarget) return currentSkills;

  const existingItems = currentSkills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const alreadyExists = existingItems.some((s) => s.toLowerCase() === normalizedTarget);
  if (alreadyExists) return currentSkills;

  return [...existingItems, skillLabel.trim()].join(', ');
}
