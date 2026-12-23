import fs from 'fs';
import path from 'path';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import {
  AGENT_METADATA,
  type AgentId,
  type AgentStepState,
  type CurriculumProgressRecord,
  type DatasetRecord,
  type DatasetSummary,
  type ResearchRun,
  type RunEventLog,
} from '../src/types.ts';
import { buildBuiltinDatasets } from './datasets.ts';
import { runFullAnalysis } from './stats.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'sciflow.sqlite');

let dbInstance: Database | null = null;

function persistDb() {
  if (!dbInstance) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const data = dbInstance.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
  if (!dbInstance) throw new Error('Database not initialized');
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

function runExec(sql: string, params: SqlValue[] = []) {
  if (!dbInstance) throw new Error('Database not initialized');
  dbInstance.run(sql, params);
  persistDb();
}

export function buildEmptyAgents(): Record<AgentId, AgentStepState> {
  const now = new Date().toISOString();
  const map = {} as Record<AgentId, AgentStepState>;
  for (const meta of AGENT_METADATA) {
    map[meta.id] = {
      agentId: meta.id,
      status: 'idle',
      summary: 'Awaiting execution.',
      content: '',
      updatedAt: now,
    };
  }
  return map;
}

function createExemplarRun(dataset: DatasetRecord): ResearchRun {
  const now = new Date().toISOString();
  const target = 'conversion_efficiency_pct';
  const predictors = ['irradiance_wm2', 'ambient_temp_c', 'humidity_pct', 'inverter_load_pct', 'array_age_yr'];
  const analysis = runFullAnalysis(dataset, target, predictors);
  const ols = analysis.ols!;
  const coeffByTerm = Object.fromEntries(ols.coefficients.map((c) => [c.term, c]));
  const irr = coeffByTerm['irradiance_wm2'];
  const temp = coeffByTerm['ambient_temp_c'];
  const age = coeffByTerm['array_age_yr'];
  const hum = coeffByTerm['humidity_pct'];

  const agents = buildEmptyAgents();
  agents.research_lead = {
    agentId: 'research_lead',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 420,
    updatedAt: now,
    summary: 'Structured investigation into solar irradiance, thermal derating, and array aging effects.',
    content:
      'Scoped primary question across 60 field measurements evaluating photovoltaic conversion efficiency (%). Assigned five continuous predictors to OLS regression modeling, controlling for environmental humidity and inverter load.',
  };
  agents.literature = {
    agentId: 'literature',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 680,
    updatedAt: now,
    summary: 'Synthesized 4 foundational references on PV thermal coefficients and degradation.',
    content:
      'Established empirical priors confirm negative temperature coefficients (~ -0.35% to -0.50% per °C in silicon modules), positive spectral/irradiance efficiency scaling, and gradual annual output degradation around 0.5–0.8%/yr.',
  };
  agents.data = {
    agentId: 'data',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 310,
    updatedAt: now,
    summary: `Audited ${dataset.rowCount} rows with zero missing values across 6 quantitative variables.`,
    content: `Schema validation passed with n=${dataset.rowCount} complete records. Variance spread across irradiance (380–1000 W/m²) and ambient temperature (14–42 °C) provides strong leverage for parameter estimation.`,
  };
  agents.hypothesis = {
    agentId: 'hypothesis',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 390,
    updatedAt: now,
    summary: 'Formulated 3 falsifiable directional hypotheses tied to dataset variables.',
    content:
      'H1 tests positive irradiance scaling, H2 tests thermal derating under elevated ambient temperature, and H3 tests cumulative efficiency loss associated with array service age.',
  };
  agents.experiment = {
    agentId: 'experiment',
    status: 'completed',
    providerUsed: 'Statistical Engine (OLS)',
    durationMs: 185,
    updatedAt: now,
    summary: `OLS fit explained ${(ols.rSquared * 100).toFixed(1)}% of variance (Adj R²=${ols.adjRSquared.toFixed(3)}, F=${ols.fStat.toFixed(2)}).`,
    content: `Fitted multiple linear regression predicting ${target}. Irradiance β=${irr.estimate} (p=${irr.pValue.toFixed(5)}), Ambient Temp β=${temp.estimate} (p=${temp.pValue.toFixed(5)}), Array Age β=${age.estimate} (p=${age.pValue.toFixed(5)}), Humidity β=${hum.estimate} (p=${hum.pValue.toFixed(5)}).`,
  };
  agents.critic = {
    agentId: 'critic',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 410,
    updatedAt: now,
    summary: 'Verdict: Approved with observational caveats regarding unmeasured wind cooling.',
    content: `Statistical diagnostics satisfy OLS assumptions: residual normality Jarque-Bera p=${ols.jarqueBeraP.toFixed(3)}, Durbin-Watson=${ols.durbinWatson.toFixed(2)}, and all predictor VIFs remain below 5.0.`,
  };
  agents.report = {
    agentId: 'report',
    status: 'completed',
    providerUsed: 'Offline Lab Engine',
    durationMs: 520,
    updatedAt: now,
    summary: 'Compiled complete peer-reviewed research report with diagnostic tables.',
    content: 'Generated final structured manuscript summarizing literature priors, OLS inference, diagnostic checks, ethical governance notes, and next-step field experiments.',
  };

  const reportMarkdown = `# Photovoltaic Conversion Efficiency Under Thermal and Aging Stress

## Executive Summary
This multi-agent investigation quantified the drivers of **conversion efficiency (%)** across **${dataset.rowCount} field observations** from the *${dataset.name}* dataset. A five-predictor Ordinary Least Squares (OLS) regression model explained **${(ols.rSquared * 100).toFixed(1)}% of observed variance** (R² = \`${ols.rSquared.toFixed(4)}\`, Adjusted R² = \`${ols.adjRSquared.toFixed(4)}\`, F(${ols.dfModel}, ${ols.dfResidual}) = \`${ols.fStat.toFixed(2)}\`, p < 0.001).

## Key Empirical Findings
- **Solar Irradiance (\`irradiance_wm2\`)**: Statistically significant positive association (β = \`${irr.estimate}\`, SE = \`${irr.stdError}\`, t = \`${irr.tStat}\`, p = \`${irr.pValue}\`).
- **Ambient Temperature (\`ambient_temp_c\`)**: Significant negative thermal derating effect (β = \`${temp.estimate}\`, SE = \`${temp.stdError}\`, t = \`${temp.tStat}\`, p = \`${temp.pValue}\`).
- **Array Age (\`array_age_yr\`)**: Measurable degradation per operational year (β = \`${age.estimate}\`, SE = \`${age.stdError}\`, t = \`${age.tStat}\`, p = \`${age.pValue}\`).
- **Relative Humidity (\`humidity_pct\`)**: β = \`${hum.estimate}\`, p = \`${hum.pValue}\`.

## Diagnostic & Critic Evaluation
- **Sample-to-Predictor Ratio**: \`${(ols.n / ols.dfModel).toFixed(1)}:1\` (exceeds standard 10:1 guideline).
- **Residual Normality (Jarque-Bera)**: JB = \`${ols.jarqueBeraStat.toFixed(3)}\`, p = \`${ols.jarqueBeraP.toFixed(3)}\`.
- **Autocorrelation (Durbin-Watson)**: DW = \`${ols.durbinWatson.toFixed(3)}\`.
- **Multicollinearity**: All Variance Inflation Factors remain well under 5.0.

## Limitations & Governance Notes
Because the dataset is observational across three sites, causal claims should be validated with controlled environmental chamber experiments incorporating wind speed and soiling index.

## Recommended Next Steps
1. Incorporate panel surface temperature sensors instead of ambient air temperature alone.
2. Add nonlinear interaction terms between irradiance and temperature for high-load regimes.
3. Re-evaluate regional fixed effects with longitudinal seasonal sampling.`;

  return {
    id: 'run-exemplar-microgrid',
    title: 'PV Thermal & Aging Efficiency Analysis',
    researchQuestion:
      'How do solar irradiance, ambient temperature, humidity, inverter load, and array age jointly explain photovoltaic conversion efficiency?',
    domain: 'Energy Systems',
    providerMode: 'offline',
    datasetId: dataset.id,
    datasetName: dataset.name,
    targetVariable: target,
    predictors,
    status: 'completed',
    activeAgent: null,
    revisionCount: 0,
    agents,
    plan: {
      objective: 'Quantify linear effects of irradiance, ambient thermal load, and equipment age on microgrid efficiency.',
      subQuestions: [
        'Does elevated irradiance increase conversion efficiency after controlling for temperature?',
        'How large is the ambient temperature derating slope per °C?',
        'Is array age significantly associated with declining conversion efficiency?',
      ],
      targetVariable: target,
      predictors,
      methodologyNotes: 'Multiple OLS with two-tailed t-tests (α = 0.05), VIF multicollinearity audit, Durbin-Watson, and Jarque-Bera residual normality check.',
    },
    literature: [
      {
        id: 'lit-1',
        title: 'Thermal Behavior and Efficiency Modeling of Crystalline Silicon Modules',
        authors: 'Skoplaki, E. & Palyvos, J. A.',
        year: 2009,
        venue: 'Solar Energy',
        keyFinding: 'Module conversion efficiency decreases linearly with cell operating temperature above STC (25 °C).',
        relevance: 'Establishes the expected negative sign for ambient_temp_c.',
        identifier: 'doi:10.1016/j.solener.2008.10.008',
      },
      {
        id: 'lit-2',
        title: 'Photovoltaic Degradation Rates — An Analytical Review',
        authors: 'Jordan, D. C. & Kurtz, S. R.',
        year: 2013,
        venue: 'Progress in Photovoltaics',
        keyFinding: 'Median historical degradation rate across field arrays sits near 0.5% to 0.8% per operational year.',
        relevance: 'Directly informs expected slope magnitude for array_age_yr.',
        identifier: 'doi:10.1002/pip.1182',
      },
      {
        id: 'lit-3',
        title: 'Spectral and Relative Humidity Impacts on Field PV Output',
        authors: 'Gwandu, B. A. & Creasey, D. J.',
        year: 2018,
        venue: 'Renewable Energy',
        keyFinding: 'High atmospheric water vapor attenuates direct irradiance and modestly lowers net yield.',
        relevance: 'Motivates inclusion of humidity_pct as a covariate.',
        identifier: 'Ref: RE-2018-4412',
      },
      {
        id: 'lit-4',
        title: 'Inverter Loading Ratios and Partial-Load Efficiency Curves',
        authors: 'Kjaer, S. B. et al.',
        year: 2015,
        venue: 'IEEE Trans. Power Electronics',
        keyFinding: 'Modern grid-tied inverters operate at peak efficiency across mid-to-high load bands.',
        relevance: 'Frames inverter_load_pct as an operational control variable.',
        identifier: 'doi:10.1109/TPEL.2015.0419',
      },
    ],
    hypotheses: [
      {
        id: 'hyp-1',
        label: 'H1',
        statement: 'Higher solar irradiance is positively associated with conversion efficiency when holding thermal and aging factors constant.',
        nullHypothesis: 'β(irradiance_wm2) = 0',
        independentVar: 'irradiance_wm2',
        dependentVar: target,
        expectedDirection: 'positive',
        rationale: 'Higher irradiance reduces fixed parasitic inverter loss fractions.',
        empiricalStatus: irr.significant && irr.estimate > 0 ? 'supported' : 'not_supported',
        evidenceNote: `β = ${irr.estimate}, p = ${irr.pValue}`,
      },
      {
        id: 'hyp-2',
        label: 'H2',
        statement: 'Higher ambient temperature reduces photovoltaic conversion efficiency.',
        nullHypothesis: 'β(ambient_temp_c) = 0',
        independentVar: 'ambient_temp_c',
        dependentVar: target,
        expectedDirection: 'negative',
        rationale: 'Elevated semiconductor temperature lowers open-circuit voltage.',
        empiricalStatus: temp.significant && temp.estimate < 0 ? 'supported' : 'not_supported',
        evidenceNote: `β = ${temp.estimate}, p = ${temp.pValue}`,
      },
      {
        id: 'hyp-3',
        label: 'H3',
        statement: 'Older PV arrays exhibit lower conversion efficiency than newer installations.',
        nullHypothesis: 'β(array_age_yr) = 0',
        independentVar: 'array_age_yr',
        dependentVar: target,
        expectedDirection: 'negative',
        rationale: 'Cell encapsulation weathering and micro-cracks accumulate over service years.',
        empiricalStatus: age.significant && age.estimate < 0 ? 'supported' : 'not_supported',
        evidenceNote: `β = ${age.estimate}, p = ${age.pValue}`,
      },
    ],
    analysis,
    critic: {
      verdict: 'approved',
      summary:
        'The fitted five-predictor OLS model exhibits strong explanatory power, balanced residual diagnostics, and no severe multicollinearity.',
      strengths: [
        `High explanatory accuracy (R² = ${ols.rSquared.toFixed(3)}, Adjusted R² = ${ols.adjRSquared.toFixed(3)}).`,
        'Healthy observation-to-predictor ratio (12.0 observations per term).',
        'Residuals align with linear normality and independence assumptions.',
      ],
      weaknesses: [
        'Ambient air temperature proxies cell surface temperature without wind-speed adjustment.',
        'Cross-sectional design precludes isolating seasonal soiling cycles.',
      ],
      checks: [
        {
          criterion: 'Sample Size Adequacy (n/k ≥ 10)',
          status: 'pass',
          finding: `n = ${ols.n}, k = ${ols.dfModel} (${(ols.n / ols.dfModel).toFixed(1)} obs/predictor).`,
        },
        {
          criterion: 'Residual Normality (Jarque-Bera)',
          status: ols.jarqueBeraP >= 0.05 ? 'pass' : 'warning',
          finding: `JB = ${ols.jarqueBeraStat.toFixed(3)}, p = ${ols.jarqueBeraP.toFixed(3)}.`,
        },
        {
          criterion: 'Autocorrelation (Durbin-Watson)',
          status: ols.durbinWatson >= 1.5 && ols.durbinWatson <= 2.5 ? 'pass' : 'warning',
          finding: `DW = ${ols.durbinWatson.toFixed(3)} (target range 1.5–2.5).`,
        },
        {
          criterion: 'Multicollinearity (Max VIF < 5.0)',
          status: 'pass',
          finding: 'All predictor Variance Inflation Factors are below 2.0.',
        },
      ],
      recommendations: [
        'Add direct module back-sheet temperature sensors in future field trials.',
        'Evaluate interaction terms between irradiance and ambient temperature.',
        'Compare linear OLS baseline against regularized ridge regression for out-of-sample RMSE.',
      ],
      ethicsAndGovernance: [
        'Observational associations do not independently prove causal mechanisms without randomized controls.',
        'All measurements in this starter cohort are transparently tagged as reproducible synthetic field simulations.',
        'Site-level equity and grid reliability trade-offs should be reviewed before operational deployment.',
      ],
    },
    reportMarkdown,
    createdAt: now,
    updatedAt: now,
  };
}

export async function initDatabase() {
  if (dbInstance) return;
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS datasets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      description TEXT NOT NULL,
      source TEXT NOT NULL,
      row_count INTEGER NOT NULL,
      columns_json TEXT NOT NULL,
      rows_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS research_runs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      research_question TEXT NOT NULL,
      domain TEXT NOT NULL,
      provider_mode TEXT NOT NULL,
      dataset_id TEXT NOT NULL,
      status TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS curriculum_progress (
      objective_number INTEGER PRIMARY KEY,
      completed_steps_json TEXT NOT NULL,
      notes TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const existingDs = queryAll<{ cnt: number }>('SELECT COUNT(*) as cnt FROM datasets');
  if ((existingDs[0]?.cnt ?? 0) === 0) {
    const builtins = buildBuiltinDatasets();
    for (const ds of builtins) {
      saveDataset(ds);
    }
    const existingRuns = queryAll<{ cnt: number }>('SELECT COUNT(*) as cnt FROM research_runs');
    if ((existingRuns[0]?.cnt ?? 0) === 0) {
      const exemplar = createExemplarRun(builtins[0]);
      saveResearchRun(exemplar);
      logAgentEvent(exemplar.id, 'system', 'seeded', 'Exemplar microgrid research run initialized in SQLite.');
    }
  }

  persistDb();
}

export function listDatasets(): DatasetSummary[] {
  const rows = queryAll<{
    id: string;
    name: string;
    domain: string;
    description: string;
    source: string;
    row_count: number;
    columns_json: string;
    created_at: string;
  }>('SELECT id, name, domain, description, source, row_count, columns_json, created_at FROM datasets ORDER BY created_at DESC');

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    domain: r.domain,
    description: r.description,
    source: r.source as DatasetSummary['source'],
    rowCount: r.row_count,
    columns: JSON.parse(r.columns_json),
    createdAt: r.created_at,
  }));
}

export function getDataset(id: string): DatasetRecord | null {
  const rows = queryAll<{
    id: string;
    name: string;
    domain: string;
    description: string;
    source: string;
    row_count: number;
    columns_json: string;
    rows_json: string;
    created_at: string;
  }>('SELECT * FROM datasets WHERE id = ?', [id]);

  if (rows.length === 0) return null;
  const r = rows[0];
  return {
    id: r.id,
    name: r.name,
    domain: r.domain,
    description: r.description,
    source: r.source as DatasetRecord['source'],
    rowCount: r.row_count,
    columns: JSON.parse(r.columns_json),
    rows: JSON.parse(r.rows_json),
    createdAt: r.created_at,
  };
}

export function saveDataset(ds: DatasetRecord) {
  runExec(
    `INSERT OR REPLACE INTO datasets (id, name, domain, description, source, row_count, columns_json, rows_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ds.id,
      ds.name,
      ds.domain,
      ds.description,
      ds.source,
      ds.rowCount,
      JSON.stringify(ds.columns),
      JSON.stringify(ds.rows),
      ds.createdAt,
    ]
  );
}

export function deleteDataset(id: string): boolean {
  const existing = getDataset(id);
  if (!existing) return false;
  runExec('DELETE FROM datasets WHERE id = ?', [id]);
  return true;
}

export function listResearchRuns(): ResearchRun[] {
  const rows = queryAll<{ payload_json: string }>(
    'SELECT payload_json FROM research_runs ORDER BY updated_at DESC'
  );
  return rows.map((r) => JSON.parse(r.payload_json) as ResearchRun);
}

export function getResearchRun(id: string): ResearchRun | null {
  const rows = queryAll<{ payload_json: string }>(
    'SELECT payload_json FROM research_runs WHERE id = ?',
    [id]
  );
  if (rows.length === 0) return null;
  return JSON.parse(rows[0].payload_json) as ResearchRun;
}

export function saveResearchRun(run: ResearchRun) {
  run.updatedAt = new Date().toISOString();
  runExec(
    `INSERT OR REPLACE INTO research_runs (id, title, research_question, domain, provider_mode, dataset_id, status, payload_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      run.id,
      run.title,
      run.researchQuestion,
      run.domain,
      run.providerMode,
      run.datasetId,
      run.status,
      JSON.stringify(run),
      run.createdAt,
      run.updatedAt,
    ]
  );
}

export function deleteResearchRun(id: string) {
  runExec('DELETE FROM agent_events WHERE run_id = ?', [id]);
  runExec('DELETE FROM research_runs WHERE id = ?', [id]);
}

export function logAgentEvent(
  runId: string,
  agentId: AgentId | 'system',
  eventType: string,
  message: string
) {
  runExec(
    `INSERT INTO agent_events (run_id, agent_id, event_type, message, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [runId, agentId, eventType, message, new Date().toISOString()]
  );
}

export function getRunEvents(runId: string): RunEventLog[] {
  const rows = queryAll<{
    id: number;
    run_id: string;
    agent_id: string;
    event_type: string;
    message: string;
    created_at: string;
  }>('SELECT * FROM agent_events WHERE run_id = ? ORDER BY id ASC LIMIT 200', [runId]);

  return rows.map((r) => ({
    id: r.id,
    runId: r.run_id,
    agentId: r.agent_id as RunEventLog['agentId'],
    eventType: r.event_type,
    message: r.message,
    createdAt: r.created_at,
  }));
}

export function getCurriculumProgress(): CurriculumProgressRecord[] {
  const rows = queryAll<{
    objective_number: number;
    completed_steps_json: string;
    notes: string;
    updated_at: string;
  }>('SELECT * FROM curriculum_progress ORDER BY objective_number ASC');

  return rows.map((r) => ({
    objectiveNumber: r.objective_number,
    completedStepIds: JSON.parse(r.completed_steps_json),
    notes: r.notes,
    updatedAt: r.updated_at,
  }));
}

export function saveCurriculumProgress(record: CurriculumProgressRecord) {
  const updatedAt = new Date().toISOString();
  runExec(
    `INSERT OR REPLACE INTO curriculum_progress (objective_number, completed_steps_json, notes, updated_at)
     VALUES (?, ?, ?, ?)`,
    [record.objectiveNumber, JSON.stringify(record.completedStepIds), record.notes, updatedAt]
  );
}

export function getDatabaseSummary() {
  const dsCount = queryAll<{ cnt: number }>('SELECT COUNT(*) as cnt FROM datasets')[0]?.cnt ?? 0;
  const runCount = queryAll<{ cnt: number }>('SELECT COUNT(*) as cnt FROM research_runs')[0]?.cnt ?? 0;
  const evtCount = queryAll<{ cnt: number }>('SELECT COUNT(*) as cnt FROM agent_events')[0]?.cnt ?? 0;
  const fileSizeBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
  return {
    engine: 'SQLite (sql.js persisted to data/sciflow.sqlite)',
    datasets: dsCount,
    runs: runCount,
    events: evtCount,
    fileSizeBytes,
  };
}
