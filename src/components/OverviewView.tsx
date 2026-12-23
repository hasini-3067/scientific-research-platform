import { ArrowRight } from 'lucide-react';
import {
  AGENT_METADATA,
  type AppTab,
  type CurriculumObjective,
  type CurriculumProgressRecord,
  type DatasetSummary,
  type ResearchRun,
} from '../types.ts';

interface OverviewViewProps {
  datasets: DatasetSummary[];
  runs: ResearchRun[];
  objectives: CurriculumObjective[];
  progress: CurriculumProgressRecord[];
  geminiConfigured: boolean;
  onNavigate: (tab: AppTab) => void;
  onSelectRun: (runId: string) => void;
}

export function OverviewView({
  datasets,
  runs,
  objectives,
  progress,
  geminiConfigured,
  onNavigate,
  onSelectRun,
}: OverviewViewProps) {
  const completedSteps = progress.reduce((sum, p) => sum + p.completedStepIds.length, 0);
  const totalSteps = objectives.reduce((sum, o) => sum + o.steps.length, 0);
  const latestRun = runs[0];

  return (
    <div className="space-y-16">
      {/* Split 2-column Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch pt-4">
        <div className="lg:col-span-6 flex flex-col justify-between py-2">
          <div className="space-y-6">
            <p className="text-xs font-medium tracking-wide text-slate-500">
              Seven-agent collaboration · Statistical validation · SQLite persistence
            </p>
            <h1 className="text-4xl lg:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.1] text-balance">
              Automated scientific research from question to peer-reviewed report
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              SciFlow Lab coordinates seven specialized agents across literature synthesis,
              exploratory auditing, hypothesis design, OLS regression modeling, critical
              peer review, and structured report drafting in one transparent workflow.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-8">
            <button
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Agent Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate('curriculum')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Follow Curriculum
            </button>
            <span className="text-xs text-slate-500 font-mono">
              {geminiConfigured ? 'Live Gemini AI available' : 'Offline lab engine ready'}
            </span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-72 sm:h-80 lg:h-full min-h-[320px] rounded-md overflow-hidden border border-slate-200 bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50">
            <img
              src="/src/assets/images/hero_research_workbench_1798034705219.jpg"
              alt="Precision glass prisms and borosilicate laboratory vessels on gridded archival paper"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Full-width 4-column quantitative summary strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-8 py-8 border-y border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">Specialized agents</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">7</p>
          <p className="mt-1 text-xs text-slate-500">Lead through Report lifecycle</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Stored datasets</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {datasets.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Persisted in SQLite</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Completed runs</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {runs.filter((r) => r.status === 'completed').length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Full audit history retained</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Curriculum progress</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900">
            {completedSteps}
            <span className="text-base font-normal text-slate-400"> / {totalSteps}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Steps checked across 5 objectives</p>
        </div>
      </section>

      {/* Recent Study Spotlight */}
      {latestRun && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Latest saved investigation
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {latestRun.domain} · {latestRun.datasetName} ·{' '}
                {latestRun.providerMode === 'gemini' ? 'Live AI (Gemini)' : 'Offline Lab Engine'}
              </p>
            </div>
            <button
              onClick={() => onSelectRun(latestRun.id)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              Inspect full report
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-3">
              <h3 className="text-lg font-semibold text-slate-900">{latestRun.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{latestRun.researchQuestion}</p>
              {latestRun.critic && (
                <p className="text-sm text-slate-700 pt-2">
                  <span className="font-medium text-slate-900">Critic verdict:</span>{' '}
                  {latestRun.critic.verdict === 'approved'
                    ? 'Approved'
                    : latestRun.critic.verdict === 'cautionary'
                    ? 'Cautionary'
                    : 'Revision flagged'}{' '}
                  — {latestRun.critic.summary}
                </p>
              )}
            </div>
            {latestRun.analysis?.ols && (
              <div className="lg:col-span-4 grid grid-cols-2 gap-6 lg:border-l lg:border-slate-200 lg:pl-8">
                <div>
                  <p className="text-xs text-slate-500">Model R²</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {latestRun.analysis.ols.rSquared.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Adjusted R²</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {latestRun.analysis.ols.adjRSquared.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Observations</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {latestRun.analysis.ols.n}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">RMSE</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {latestRun.analysis.ols.rmse.toFixed(2)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7-Agent Architecture Roster */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Seven-agent collaboration pipeline
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Each specialist agent reads and enriches a shared research state before handing off to
              the next stage. Severe collinearity or sample-size issues loop back from Critic to Experiment.
            </p>
          </div>
          <button
            onClick={() => onNavigate('workspace')}
            className="text-sm font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            View workflow graph
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-200">
          {AGENT_METADATA.map((agent) => (
            <div
              key={agent.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 px-6 py-4 items-center hover:bg-slate-50 transition-colors"
            >
              <div className="md:col-span-3 flex items-baseline gap-3">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  0{agent.order}.
                </span>
                <span className="text-sm font-semibold text-slate-900">{agent.name}</span>
              </div>
              <p className="md:col-span-6 text-sm text-slate-600">{agent.role}</p>
              <div className="md:col-span-3 md:text-right text-xs text-slate-500">
                {agent.deliverable} · Objective {agent.curriculumObjective}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Curriculum Objectives Index */}
      <section className="space-y-6 pb-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Five-objective course curriculum
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Progress through each objective with interactive labs and inspectable Python, LangGraph,
            FastAPI, SQLite, and Docker blueprints.
          </p>
        </div>

        <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
          {objectives.map((obj) => {
            const done =
              progress.find((p) => p.objectiveNumber === obj.number)?.completedStepIds.length ?? 0;
            return (
              <div
                key={obj.number}
                className="py-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
              >
                <div className="lg:col-span-4 flex items-baseline gap-3">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    0{obj.number}.
                  </span>
                  <h3 className="text-sm font-semibold text-slate-900">{obj.title}</h3>
                </div>
                <div className="lg:col-span-6 space-y-1.5">
                  <p className="text-sm text-slate-600 leading-relaxed">{obj.description}</p>
                  <p className="text-xs text-slate-500">{obj.skills.join(' · ')}</p>
                </div>
                <div className="lg:col-span-2 lg:text-right flex lg:flex-col items-center lg:items-end justify-between gap-2">
                  <span className="font-mono text-xs tabular-nums text-slate-600">
                    {done} / {obj.steps.length} done
                  </span>
                  <button
                    onClick={() => onNavigate('curriculum')}
                    className="text-xs font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Open module
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
