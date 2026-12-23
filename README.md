# SciFlow Lab — AI-Powered Scientific Research Automation Platform

An end-to-end multi-agent scientific research automation and collaboration platform built around seven specialized AI agents, interactive workflow visualization, real statistical modeling, Server-Sent Events (SSE) streaming, local SQLite persistence, and optional Firebase Firestore cloud sync with Google Sign-In.

## Live Frontend URL

- **Shared App URL:** https://ais-pre-57qysbw33u2xqvpbgujcb7-934435830053.asia-southeast1.run.app

## Overview

Traditional scientific research requires coordinating literature reviews, data preparation, hypothesis formulation, statistical experiments, peer review, and report drafting across separate tools. **SciFlow Lab** unifies these stages inside a single interactive web workstation powered by seven collaborating agents:

1. **Research Lead Agent** — Decomposes the research question into a structured plan and assigns the target variable and predictors.
2. **Literature Agent** — Synthesizes foundational domain references and empirical priors.
3. **Data Agent** — Profiles schema completeness, missing values, distributions, skewness, kurtosis, and Tukey IQR outliers.
4. **Hypothesis Agent** — Formulates falsifiable null (`H0`) and alternative (`H1`) hypotheses tied directly to dataset columns.
5. **Experiment Agent** — Computes descriptive statistics, Pearson/Spearman correlations, multiple OLS regression (with standard errors, t-statistics, exact p-values, 95% confidence intervals, VIF, Durbin-Watson, and Jarque-Bera residual normality).
6. **Critic Agent** — Audits statistical validity, assumption checks, literature alignment, and AI ethics/governance notes, triggering an automated conditional revision loop back to the **Experiment Agent** when severe collinearity or small sample-size flags occur.
7. **Report Agent** — Compiles findings, tables, critic evaluation, limitations, and recommendations into an exportable Markdown research report.

## Course Curriculum Coverage (5 Objectives)

- **Objective 1 — Understand Agentic AI Architecture:** Interactive 7-agent workflow graph, shared research state design, and three-tier architecture reference (`architecture.py`).
- **Objective 2 — Develop Scientific Data Processing Capabilities:** CSV upload, synthetic dataset generator, descriptive statistics table, distribution histograms, Pearson/Spearman correlation heatmap, and multiple OLS regression diagnostics (`stats_engine.py`).
- **Objective 3 — Design and Implement Collaborative AI Agents:** Live **Gemini AI** (`gemini-helium`) orchestration and explicit **Offline Lab Engine** mode with conditional Critic-to-Experiment routing (`graph.py`).
- **Objective 4 — Evaluate Research Findings and Statistical Results:** Structured Critic evaluation rubric, diagnostic assumption checks, ethics and governance notes, and residual scatter plots (`critic_rubric.py`).
- **Objective 5 — Develop and Deploy an Integrated Research Platform:** Full-stack React + Express server, real-time SSE streaming log, SQLite persistence, Firebase Firestore cloud sync, and Docker reference (`Dockerfile`).

## Key Features

- **Interactive Workflow Graph:** Built with `@xyflow/react` to visualize sequential handoffs and the conditional Critic revision loop.
- **Real-Time SSE Streaming:** Watch each agent execute live over `/api/research/run-stream`.
- **Statistical Data Lab:** Powered by a pure-TypeScript statistical engine (`server/stats.ts`) and `recharts` visualizations (histograms, Actual vs Fitted scatter plot, Residuals vs Fitted scatter plot).
- **Dual Persistence:**
  - **Local SQLite (`sql.js`):** Persists datasets, research runs, event logs, and curriculum checklists to `data/sciflow.sqlite`.
  - **Firebase Firestore & Google Sign-In:** Syncs completed research runs and curriculum progress privately per authenticated user, protected by ESLint-verified `firestore.rules`.
- **Export & Print:** Download compiled reports as `.md` or print/save as PDF directly from the Reports tab.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `@xyflow/react`, `recharts`, `lucide-react`
- **Backend:** Node.js, Express, TypeScript (`tsx`), Server-Sent Events (SSE)
- **AI Integration:** `@google/genai` (server-side Gemini Interactions API via `gemini-helium`) + explicit deterministic Offline Lab Engine
- **Databases:** SQLite (`sql.js`) + Firebase Firestore (Enterprise edition) & Firebase Auth (Google Sign-In)
- **Security & Linting:** TypeScript (`tsc --noEmit`), ESLint + `@firebase/eslint-plugin-security-rules`

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (copy `.env.example` to `.env`):
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```

3. Start the full-stack development server (Express API + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Express + Vite dev server on port `3000` |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `npm run start` | Starts the server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npx eslint firestore.rules` | Validates Firestore security rules |

## Project Structure

```text
├── server.ts                  # Express server, SQLite API routes, SSE streaming, Vite integration
├── server/
│   ├── agents.ts              # 7-agent orchestrator (Gemini AI + Offline Lab Engine + Critic loop)
│   ├── curriculum.ts          # 5 course objectives & Python/LangGraph/Docker reference blueprints
│   ├── datasets.ts            # 3 starter datasets, CSV parser, and synthetic dataset generator
│   ├── db.ts                  # SQLite (sql.js) persistence layer saved to data/sciflow.sqlite
│   └── stats.ts               # Exact descriptives, correlations, OLS, VIF, DW, and Jarque-Bera
├── src/
│   ├── App.tsx                # Application shell, routing, Firebase Auth & cloud sync
│   ├── components/            # Overview, Workspace, AgentFlowGraph, DataLab, Reports, Curriculum, CloudSyncBar
│   ├── lib/firebase.ts        # Firebase initialization, Google Auth, and Firestore helpers
│   └── types.ts               # Shared TypeScript interfaces
├── firebase-blueprint.json    # Firestore data schema intermediate representation
├── firestore.rules            # Hardened owner-scoped Firestore security rules
├── security_spec.md           # Security invariants and adversarial test cases
└── eslint.config.mjs          # ESLint configuration for Firestore security rules
```

## License

Apache-2.0
