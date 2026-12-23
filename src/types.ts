export type AgentId =
  | 'research_lead'
  | 'literature'
  | 'data'
  | 'hypothesis'
  | 'experiment'
  | 'critic'
  | 'report';

export type AgentStatus = 'idle' | 'running' | 'completed' | 'revised' | 'error';

export type ProviderMode = 'gemini' | 'offline';

export type RunStatus = 'idle' | 'running' | 'completed' | 'failed';

export interface AgentMeta {
  id: AgentId;
  order: number;
  name: string;
  shortName: string;
  role: string;
  curriculumObjective: number;
  deliverable: string;
}

export const AGENT_METADATA: AgentMeta[] = [
  {
    id: 'research_lead',
    order: 1,
    name: 'Research Lead Agent',
    shortName: 'Lead',
    role: 'Decomposes the question into structured investigation goals and coordinates execution across the six specialist agents.',
    curriculumObjective: 1,
    deliverable: 'Investigation plan & scope',
  },
  {
    id: 'literature',
    order: 2,
    name: 'Literature Agent',
    shortName: 'Literature',
    role: 'Surveys foundational studies, synthesizes established mechanisms, and surfaces open empirical gaps.',
    curriculumObjective: 2,
    deliverable: 'Evidence synthesis table',
  },
  {
    id: 'data',
    order: 3,
    name: 'Data Agent',
    shortName: 'Data',
    role: 'Audits schemas, missingness, distributions, outliers, and variable suitability for parametric modeling.',
    curriculumObjective: 2,
    deliverable: 'Data quality & descriptives',
  },
  {
    id: 'hypothesis',
    order: 4,
    name: 'Hypothesis Agent',
    shortName: 'Hypothesis',
    role: 'Formulates falsifiable null and alternative hypotheses tied directly to measured dataset variables.',
    curriculumObjective: 3,
    deliverable: 'Testable hypotheses (H0/H1)',
  },
  {
    id: 'experiment',
    order: 5,
    name: 'Experiment Agent',
    shortName: 'Experiment',
    role: 'Executes Pearson/Spearman correlations, multiple OLS regression, VIF checks, and residual normality diagnostics.',
    curriculumObjective: 2,
    deliverable: 'OLS & inference results',
  },
  {
    id: 'critic',
    order: 6,
    name: 'Critic Agent',
    shortName: 'Critic',
    role: 'Audits statistical validity, assumption violations, literature alignment, governance risks, and revision needs.',
    curriculumObjective: 4,
    deliverable: 'Peer-review audit & verdict',
  },
  {
    id: 'report',
    order: 7,
    name: 'Report Agent',
    shortName: 'Report',
    role: 'Compiles findings, tables, critic response, limitations, and recommendations into a structured research manuscript.',
    curriculumObjective: 5,
    deliverable: 'Structured research report',
  },
];

export interface AgentStepState {
  agentId: AgentId;
  status: AgentStatus;
  summary: string;
  content: string;
  providerUsed?: string;
  durationMs?: number;
  updatedAt: string;
  error?: string;
}

export interface DatasetColumn {
  name: string;
  type: 'number' | 'category';
  unit?: string;
}

export type DatasetRow = Record<string, string | number | null>;

export interface DatasetRecord {
  id: string;
  name: string;
  domain: string;
  description: string;
  source: 'builtin' | 'uploaded' | 'generated';
  rowCount: number;
  columns: DatasetColumn[];
  rows: DatasetRow[];
  createdAt: string;
}

export interface DatasetSummary {
  id: string;
  name: string;
  domain: string;
  description: string;
  source: 'builtin' | 'uploaded' | 'generated';
  rowCount: number;
  columns: DatasetColumn[];
  createdAt: string;
}

export interface DescriptiveStat {
  column: string;
  n: number;
  missing: number;
  mean: number;
  std: number;
  variance: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  iqr: number;
  skewness: number;
  kurtosis: number;
  outlierCount: number;
}

export interface CorrelationPair {
  varA: string;
  varB: string;
  pearsonR: number;
  pearsonP: number;
  spearmanRho: number;
  spearmanP: number;
  n: number;
}

export interface CorrelationMatrix {
  columns: string[];
  pearson: number[][];
  pearsonP: number[][];
  spearman: number[][];
  strongestPairs: CorrelationPair[];
}

export interface OLSCoefficient {
  term: string;
  estimate: number;
  stdError: number;
  tStat: number;
  pValue: number;
  ci95Low: number;
  ci95High: number;
  vif: number | null;
  significant: boolean;
}

export interface OLSResult {
  target: string;
  predictors: string[];
  n: number;
  dfModel: number;
  dfResidual: number;
  rSquared: number;
  adjRSquared: number;
  fStat: number;
  fPValue: number;
  rmse: number;
  mae: number;
  aic: number;
  bic: number;
  durbinWatson: number;
  jarqueBeraStat: number;
  jarqueBeraP: number;
  coefficients: OLSCoefficient[];
  fitted: number[];
  observed: number[];
  residuals: number[];
  rowIndices: number[];
}

export interface HistogramBin {
  label: string;
  low: number;
  high: number;
  count: number;
}

export interface AnalysisBundle {
  datasetId: string;
  datasetName: string;
  rowCount: number;
  numericColumns: string[];
  categoricalColumns: string[];
  descriptives: DescriptiveStat[];
  correlations: CorrelationMatrix;
  ols: OLSResult | null;
  histograms: Record<string, HistogramBin[]>;
}

export interface LiteratureEntry {
  id: string;
  title: string;
  authors: string;
  year: number;
  venue: string;
  keyFinding: string;
  relevance: string;
  identifier: string;
}

export interface HypothesisEntry {
  id: string;
  label: string;
  statement: string;
  nullHypothesis: string;
  independentVar: string;
  dependentVar: string;
  expectedDirection: 'positive' | 'negative' | 'nonlinear' | 'difference';
  rationale: string;
  empiricalStatus?: 'supported' | 'not_supported' | 'mixed';
  evidenceNote?: string;
}

export interface MethodologicalCheck {
  criterion: string;
  status: 'pass' | 'warning' | 'revise';
  finding: string;
}

export interface CriticEvaluation {
  verdict: 'approved' | 'revise' | 'cautionary';
  summary: string;
  strengths: string[];
  weaknesses: string[];
  checks: MethodologicalCheck[];
  recommendations: string[];
  ethicsAndGovernance: string[];
}

export interface ResearchPlan {
  objective: string;
  subQuestions: string[];
  targetVariable: string;
  predictors: string[];
  methodologyNotes: string;
}

export interface ResearchRun {
  id: string;
  title: string;
  researchQuestion: string;
  domain: string;
  providerMode: ProviderMode;
  datasetId: string;
  datasetName: string;
  targetVariable: string;
  predictors: string[];
  status: RunStatus;
  activeAgent: AgentId | null;
  revisionCount: number;
  agents: Record<AgentId, AgentStepState>;
  plan: ResearchPlan | null;
  literature: LiteratureEntry[];
  hypotheses: HypothesisEntry[];
  analysis: AnalysisBundle | null;
  critic: CriticEvaluation | null;
  reportMarkdown: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RunEventLog {
  id: number;
  runId: string;
  agentId: AgentId | 'system';
  eventType: string;
  message: string;
  createdAt: string;
}

export interface CurriculumObjective {
  number: number;
  title: string;
  description: string;
  skills: string[];
  steps: { id: string; label: string; detail: string; targetTab: string }[];
  referenceFile: {
    filename: string;
    language: string;
    description: string;
    code: string;
  };
}

export interface CurriculumProgressRecord {
  objectiveNumber: number;
  completedStepIds: string[];
  notes: string;
  updatedAt: string;
}

export type AppTab = 'overview' | 'workspace' | 'data' | 'reports' | 'curriculum';
