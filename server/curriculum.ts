import type { CurriculumObjective } from '../src/types.ts';

export const CURRICULUM_OBJECTIVES: CurriculumObjective[] = [
  {
    number: 1,
    title: 'Understand Agentic AI Architecture',
    description:
      'Explain the fundamental concepts of Agentic AI, specialized AI agents, LLM integration, LangGraph orchestration, and the three-tier application architecture used in scientific research automation.',
    skills: [
      'Generative AI',
      'Large Language Models (LLMs)',
      'AI Solution Design',
      'Problem Solving',
      'Critical Thinking',
    ],
    steps: [
      {
        id: 'obj1-1',
        label: 'Inspect the 7-agent collaboration topology',
        detail: 'Open the Workspace graph to examine sequential handoffs and the Critic-to-Experiment revision edge.',
        targetTab: 'workspace',
      },
      {
        id: 'obj1-2',
        label: 'Compare Live AI vs Offline Fallback architecture',
        detail: 'Review how provider abstraction routes prompts to server-side LLM APIs while supporting deterministic fallback.',
        targetTab: 'workspace',
      },
      {
        id: 'obj1-3',
        label: 'Study three-tier request flow',
        detail: 'Inspect the reference architecture blueprint below separating Presentation, Orchestration API, and Persistence.',
        targetTab: 'curriculum',
      },
    ],
    referenceFile: {
      filename: 'architecture.py',
      language: 'python',
      description: 'Shared TypedDict research state schema for three-tier LangGraph scientific orchestration.',
      code: `from typing import TypedDict, List, Optional, Dict, Any

class ResearchState(TypedDict):
    run_id: str
    research_question: str
    domain: str
    dataset_id: str
    plan: Optional[Dict[str, Any]]
    literature: List[Dict[str, Any]]
    data_profile: Optional[Dict[str, Any]]
    hypotheses: List[Dict[str, Any]]
    experiment_results: Optional[Dict[str, Any]]
    critic_review: Optional[Dict[str, Any]]
    revision_count: int
    final_report_md: str`,
    },
  },
  {
    number: 2,
    title: 'Develop Scientific Data Processing Capabilities',
    description:
      'Apply Python programming, pandas, NumPy, SciPy, and statsmodels to retrieve scientific literature, process uploaded datasets, perform descriptive statistics, calculate correlations, and execute OLS regression analysis.',
    skills: [
      'Prompt Engineering',
      'Generative AI',
      'Natural Language Processing (NLP)',
      'Critical Thinking',
    ],
    steps: [
      {
        id: 'obj2-1',
        label: 'Audit descriptive statistics and outliers',
        detail: 'Visit Data Lab and inspect mean, median, IQR, skewness, kurtosis, and Tukey fence outlier counts.',
        targetTab: 'data',
      },
      {
        id: 'obj2-2',
        label: 'Execute a multiple OLS regression model',
        detail: 'Choose a dependent target variable and predictors to compute coefficients, t-statistics, p-values, VIF, and R².',
        targetTab: 'data',
      },
      {
        id: 'obj2-3',
        label: 'Upload or generate a custom research dataset',
        detail: 'Import a CSV file or synthesize a controlled dataset with configurable noise σ.',
        targetTab: 'data',
      },
    ],
    referenceFile: {
      filename: 'stats_engine.py',
      language: 'python',
      description: 'Reference pandas, SciPy, and statsmodels pipeline matching the live TypeScript analytics engine.',
      code: `import pandas as pd
import numpy as np
from scipy import stats
import statsmodels.api as sm
from statsmodels.stats.outliers_influence import variance_inflation_factor

def run_ols_analysis(df: pd.DataFrame, target: str, predictors: list[str]) -> dict:
    clean = df[[target] + predictors].dropna()
    X = sm.add_constant(clean[predictors])
    y = clean[target]
    model = sm.OLS(y, X).fit()

    vifs = {
        col: float(variance_inflation_factor(X.values, idx))
        for idx, col in enumerate(X.columns) if col != "const"
    }
    jb_stat, jb_p = stats.jarque_bera(model.resid)

    return {
        "r_squared": float(model.rsquared),
        "adj_r_squared": float(model.rsquared_adj),
        "f_stat": float(model.fvalue),
        "f_p_value": float(model.f_pvalue),
        "jarque_bera_p": float(jb_p),
        "vifs": vifs,
        "summary": model.summary().as_text(),
    }`,
    },
  },
  {
    number: 3,
    title: 'Design and Implement Collaborative AI Agents',
    description:
      'Design and implement seven specialized AI agents using LLM integration, shared research states, structured outputs, and LangGraph workflows to automate the complete scientific research lifecycle.',
    skills: [
      'Google Cloud Platform (GCP)',
      'Vertex AI',
      'Cloud Computing',
      'Python Programming',
      'Machine Learning',
    ],
    steps: [
      {
        id: 'obj3-1',
        label: 'Launch an end-to-end 7-agent research run',
        detail: 'Use the Workspace runner to execute Lead → Literature → Data → Hypothesis → Experiment → Critic → Report.',
        targetTab: 'workspace',
      },
      {
        id: 'obj3-2',
        label: 'Inspect each agent structured output node',
        detail: 'Click individual nodes in the React Flow graph to inspect outputs, duration, and handoff state.',
        targetTab: 'workspace',
      },
      {
        id: 'obj3-3',
        label: 'Review LangGraph conditional routing',
        detail: 'Examine the Critic Agent conditional edge that triggers revisions when statistical quality flags arise.',
        targetTab: 'curriculum',
      },
    ],
    referenceFile: {
      filename: 'graph.py',
      language: 'python',
      description: 'LangGraph StateGraph wiring all seven specialized research agents with conditional Critic routing.',
      code: `from langgraph.graph import StateGraph, END
from agents import (
    research_lead_node, literature_node, data_node,
    hypothesis_node, experiment_node, critic_node, report_node,
)

def should_revise(state) -> str:
    verdict = (state.get("critic_review") or {}).get("verdict")
    if verdict == "revise" and state.get("revision_count", 0) < 1:
        return "experiment"
    return "report"

workflow = StateGraph(ResearchState)
workflow.add_node("research_lead", research_lead_node)
workflow.add_node("literature", literature_node)
workflow.add_node("data", data_node)
workflow.add_node("hypothesis", hypothesis_node)
workflow.add_node("experiment", experiment_node)
workflow.add_node("critic", critic_node)
workflow.add_node("report", report_node)

workflow.set_entry_point("research_lead")
workflow.add_edge("research_lead", "literature")
workflow.add_edge("literature", "data")
workflow.add_edge("data", "hypothesis")
workflow.add_edge("hypothesis", "experiment")
workflow.add_edge("experiment", "critic")
workflow.add_conditional_edges("critic", should_revise, {
    "experiment": "experiment",
    "report": "report",
})
workflow.add_edge("report", END)
research_app = workflow.compile()`,
    },
  },
  {
    number: 4,
    title: 'Evaluate Research Findings and Statistical Results',
    description:
      'Evaluate experimental results, statistical significance, literature alignment, research methodology, and model reliability through the Critic Agent, identifying weaknesses and recommending necessary revisions.',
    skills: [
      'AI Ethics and Governance',
      'Generative AI',
      'Critical Thinking',
      'Communication',
    ],
    steps: [
      {
        id: 'obj4-1',
        label: 'Inspect Critic Agent methodological checklist',
        detail: 'Check sample size adequacy, VIF multicollinearity, Jarque-Bera normality, and Durbin-Watson autocorrelation.',
        targetTab: 'reports',
      },
      {
        id: 'obj4-2',
        label: 'Verify ethics and governance audit notes',
        detail: 'Review bias, synthetic/observational caveats, and correlation-vs-causation warnings inside the generated report.',
        targetTab: 'reports',
      },
      {
        id: 'obj4-3',
        label: 'Check residual diagnostic visualizations',
        detail: 'Inspect Residuals vs Fitted and Actual vs Predicted charts in Data Lab to verify homoscedasticity.',
        targetTab: 'data',
      },
    ],
    referenceFile: {
      filename: 'critic_rubric.py',
      language: 'python',
      description: 'Structured evaluation rubric combining statistical diagnostics with governance checks.',
      code: `def evaluate_ols_rigor(ols_result: dict) -> list[dict]:
    checks = []
    n = ols_result["n"]
    k = len(ols_result["predictors"])

    checks.append({
        "criterion": "Sample size per predictor (n/k >= 10)",
        "status": "pass" if n / max(k, 1) >= 10 else "warning",
        "finding": f"n={n}, k={k} ({n / max(k, 1):.1f} observations per predictor)"
    })
    checks.append({
        "criterion": "Residual normality (Jarque-Bera p >= 0.05)",
        "status": "pass" if ols_result["jarque_bera_p"] >= 0.05 else "warning",
        "finding": f"JB p-value = {ols_result['jarque_bera_p']:.4f}"
    })
    max_vif = max((c["vif"] or 1) for c in ols_result["coefficients"])
    checks.append({
        "criterion": "Multicollinearity (max VIF < 5.0)",
        "status": "pass" if max_vif < 5 else "revise",
        "finding": f"Maximum VIF = {max_vif:.2f}"
    })
    return checks`,
    },
  },
  {
    number: 5,
    title: 'Develop and Deploy an Integrated Research Platform',
    description:
      'Construct a full-stack scientific research platform by integrating the Next.js frontend, FastAPI backend, SQLite database, SSE streaming, statistical visualization, and Docker-based backend containerization.',
    skills: [
      'Full-Stack Integration',
      'SSE Streaming',
      'SQLite Persistence',
      'Data Visualization',
      'Containerization (Docker)',
    ],
    steps: [
      {
        id: 'obj5-1',
        label: 'Observe real-time SSE agent streaming',
        detail: 'Run a research pipeline in Workspace and watch the live Server-Sent Event log stream step by step.',
        targetTab: 'workspace',
      },
      {
        id: 'obj5-2',
        label: 'Verify SQLite record persistence',
        detail: 'Inspect saved runs, datasets, and curriculum checklists persisted to SQLite in Reports.',
        targetTab: 'reports',
      },
      {
        id: 'obj5-3',
        label: 'Export the research report and Docker blueprint',
        detail: 'Download the Markdown report or copy the production Dockerfile for backend deployment.',
        targetTab: 'reports',
      },
    ],
    referenceFile: {
      filename: 'Dockerfile',
      language: 'dockerfile',
      description: 'Containerized FastAPI + LangGraph + SQLite backend deployment specification.',
      code: `FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
RUN mkdir -p /app/data

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
    },
  },
];
