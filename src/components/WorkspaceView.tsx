import { useEffect, useState } from 'react';
import { Play, Square, ArrowRight } from 'lucide-react';
import {
  AGENT_METADATA,
  type AgentId,
  type AgentStepState,
  type DatasetSummary,
  type ProviderMode,
  type ResearchRun,
} from '../types.ts';
import { AgentFlowGraph } from './AgentFlowGraph.tsx';

interface WorkspaceViewProps {
  datasets: DatasetSummary[];
  activeRun: ResearchRun | null;
  geminiConfigured: boolean;
  onRunCompleted: (run: ResearchRun) => void;
  onOpenReport: (runId: string) => void;
}

interface StreamLogEntry {
  id: number;
  time: string;
  agent: string;
  message: string;
  tone?: 'normal' | 'error' | 'highlight';
}

function buildIdleAgents(): Record<AgentId, AgentStepState> {
  const now = new Date().toISOString();
  const map = {} as Record<AgentId, AgentStepState>;
  for (const m of AGENT_METADATA) {
    map[m.id] = {
      agentId: m.id,
      status: 'idle',
      summary: 'Awaiting execution.',
      content: '',
      updatedAt: now,
    };
  }
  return map;
}

export function WorkspaceView({
  datasets,
  activeRun,
  geminiConfigured,
  onRunCompleted,
  onOpenReport,
}: WorkspaceViewProps) {
  const [selectedDatasetId, setSelectedDatasetId] = useState(
    activeRun?.datasetId || datasets[0]?.id || ''
  );
  const selectedDataset = datasets.find((d) => d.id === selectedDatasetId) ?? datasets[0];
  const numericCols = (selectedDataset?.columns ?? [])
    .filter((c) => c.type === 'number')
    .map((c) => c.name);

  const [title, setTitle] = useState(
    activeRun?.title || 'Photovoltaic Output & Thermal Study'
  );
  const [question, setQuestion] = useState(
    activeRun?.researchQuestion ||
      'How do irradiance, ambient temperature, humidity, inverter load, and array age jointly affect conversion efficiency?'
  );
  const [targetVar, setTargetVar] = useState(
    numericCols[numericCols.length - 1] || ''
  );
  const [predictors, setPredictors] = useState<string[]>(
    numericCols.slice(0, Math.max(1, numericCols.length - 1))
  );
  const [providerMode, setProviderMode] = useState<ProviderMode>(
    geminiConfigured ? 'gemini' : 'offline'
  );

  const [currentRun, setCurrentRun] = useState<ResearchRun | null>(activeRun);
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>('research_lead');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [logs, setLogs] = useState<StreamLogEntry[]>([]);
  const [abortCtrl, setAbortCtrl] = useState<AbortController | null>(null);

  useEffect(() => {
    if (activeRun) {
      setCurrentRun(activeRun);
    }
  }, [activeRun]);

  useEffect(() => {
    if (!selectedDataset) return;
    const nums = selectedDataset.columns.filter((c) => c.type === 'number').map((c) => c.name);
    const defaultTarget = nums[nums.length - 1] || '';
    setTargetVar(defaultTarget);
    setPredictors(nums.filter((c) => c !== defaultTarget));

    if (selectedDataset.id === 'ds-clinical-biomarker') {
      setTitle('Clinical Dosage & Adherence Recovery Analysis');
      setQuestion(
        'How strongly do dosage level, treatment adherence, sleep hours, and baseline severity predict symptom score reduction?'
      );
    } else if (selectedDataset.id === 'ds-battery-degradation') {
      setTitle('Lithium-Ion Capacity Retention Degradation Study');
      setQuestion(
        'To what extent do charge cycles, C-rate, operating temperature, and depth of discharge explain battery capacity fade?'
      );
    } else if (selectedDataset.id === 'ds-microgrid-efficiency') {
      setTitle('PV Thermal & Aging Efficiency Analysis');
      setQuestion(
        'How do solar irradiance, ambient temperature, humidity, inverter load, and array age jointly explain photovoltaic conversion efficiency?'
      );
    }
  }, [selectedDatasetId]);

  const appendLog = (agent: string, message: string, tone: StreamLogEntry['tone'] = 'normal') => {
    setLogs((prev) => [
      ...prev.slice(-80),
      {
        id: Date.now() + Math.random(),
        time: new Date().toLocaleTimeString([], { hour12: false }),
        agent,
        message,
        tone,
      },
    ]);
  };

  const togglePredictor = (col: string) => {
    setPredictors((prev) =>
      prev.includes(col)
        ? prev.length > 1
          ? prev.filter((c) => c !== col)
          : prev
        : [...prev, col]
    );
  };

  const handleStop = () => {
    abortCtrl?.abort();
    setAbortCtrl(null);
    setIsStreaming(false);
    appendLog('System', 'Stream aborted by user.', 'error');
  };

  const handleLaunchRun = async () => {
    if (!selectedDataset) return;
    if (question.trim().length < 8) {
      setErrorBanner('Please enter a research question of at least 8 characters.');
      return;
    }

    setErrorBanner(null);
    setIsStreaming(true);
    setLogs([]);
    const controller = new AbortController();
    setAbortCtrl(controller);

    appendLog(
      'System',
      `Opening SSE stream to /api/research/run-stream (${
        providerMode === 'gemini' ? 'Live AI · Gemini' : 'Offline Lab Engine'
      }).`,
      'highlight'
    );

    try {
      const response = await fetch('/api/research/run-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          researchQuestion: question,
          datasetId: selectedDataset.id,
          targetVariable: targetVar,
          predictors: predictors.filter((p) => p !== targetVar),
          providerMode,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Server returned HTTP ${response.status}.`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Response stream unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const eventType = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]);

          if (eventType === 'run') {
            setCurrentRun(payload.run);
            setSelectedAgentId('research_lead');
          } else if (eventType === 'agent') {
            const agentState = payload.agent as AgentStepState;
            setCurrentRun((prev) =>
              prev
                ? {
                    ...prev,
                    activeAgent: payload.activeAgent,
                    revisionCount: payload.revisionCount ?? prev.revisionCount,
                    agents: {
                      ...prev.agents,
                      [agentState.agentId]: agentState,
                    },
                  }
                : prev
            );
            if (agentState.status === 'running' || agentState.status === 'error') {
              setSelectedAgentId(agentState.agentId);
            }
          } else if (eventType === 'log') {
            const meta = AGENT_METADATA.find((m) => m.id === payload.agentId);
            appendLog(meta?.shortName || 'System', payload.message);
          } else if (eventType === 'complete') {
            setCurrentRun(payload.run);
            onRunCompleted(payload.run);
            appendLog('System', 'Pipeline complete. Full run persisted to SQLite.', 'highlight');
          } else if (eventType === 'error') {
            setErrorBanner(payload.message);
            if (payload.run) {
              setCurrentRun(payload.run);
              onRunCompleted(payload.run);
            }
            appendLog('Error', payload.message, 'error');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Streaming connection failed.';
        setErrorBanner(msg);
        appendLog('Error', msg, 'error');
      }
    } finally {
      setIsStreaming(false);
      setAbortCtrl(null);
    }
  };

  const agentsMap = currentRun?.agents ?? buildIdleAgents();
  const selectedMeta =
    AGENT_METADATA.find((m) => m.id === selectedAgentId) ?? AGENT_METADATA[0];
  const selectedState = agentsMap[selectedAgentId];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Multi-Agent Research Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure a research question, dataset, and regression specification, then stream live
            execution across the seven-agent React Flow graph.
          </p>
        </div>
        {currentRun?.status === 'completed' && (
          <button
            onClick={() => onOpenReport(currentRun.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Final Report
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {errorBanner && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-800">
          <span className="font-semibold">Execution halted:</span> {errorBanner}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left Control Column */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-md p-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900">Investigation configuration</h2>

          <div className="space-y-1.5">
            <label htmlFor="run-title" className="block text-xs font-medium text-slate-600">
              Study title
            </label>
            <input
              id="run-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="run-question" className="block text-xs font-medium text-slate-600">
              Research question
            </label>
            <textarea
              id="run-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="run-dataset" className="block text-xs font-medium text-slate-600">
              Dataset (SQLite)
            </label>
            <select
              id="run-dataset"
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} (n={d.rowCount})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="run-target" className="block text-xs font-medium text-slate-600">
              Dependent target variable (Y)
            </label>
            <select
              id="run-target"
              value={targetVar}
              onChange={(e) => {
                const next = e.target.value;
                setTargetVar(next);
                setPredictors((prev) => prev.filter((c) => c !== next));
              }}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              {numericCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-600">
              Independent predictors (X)
            </span>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {numericCols
                .filter((c) => c !== targetVar)
                .map((col) => (
                  <label
                    key={col}
                    className="flex items-center gap-2.5 text-xs font-mono text-slate-700 cursor-pointer py-0.5"
                  >
                    <input
                      type="checkbox"
                      checked={predictors.includes(col)}
                      onChange={() => togglePredictor(col)}
                      className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    {col}
                  </label>
                ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <span className="block text-xs font-medium text-slate-600">Reasoning engine</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setProviderMode('gemini')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  providerMode === 'gemini'
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live AI (Gemini)
              </button>
              <button
                type="button"
                onClick={() => setProviderMode('offline')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  providerMode === 'offline'
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Offline Lab
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {providerMode === 'gemini'
                ? 'Uses server-side Gemini (gemini-helium) alongside exact OLS computation.'
                : 'Runs deterministic synthesis offline using the exact OLS statistical engine.'}
            </p>
          </div>

          <div className="pt-2">
            {isStreaming ? (
              <button
                onClick={handleStop}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-rose-700 rounded-md hover:bg-rose-800 transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Pipeline
              </button>
            ) : (
              <button
                onClick={handleLaunchRun}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run 7-Agent Pipeline
              </button>
            )}
          </div>
        </section>

        {/* Main Graph & Agent Inspector */}
        <section className="xl:col-span-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Click any agent node to inspect its structured output and diagnostics</span>
              <span className="font-mono tabular-nums">
                {currentRun
                  ? `Run status: ${currentRun.status} · Revisions: ${currentRun.revisionCount}`
                  : 'Ready'}
              </span>
            </div>
            <AgentFlowGraph
              agents={agentsMap}
              selectedAgentId={selectedAgentId}
              revisionCount={currentRun?.revisionCount ?? 0}
              onSelectAgent={setSelectedAgentId}
            />
          </div>

          {/* Selected Agent Output Panel */}
          <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <span className="font-mono text-xs text-slate-400 mr-2">
                  0{selectedMeta.order}.
                </span>
                <span className="text-base font-semibold text-slate-900">
                  {selectedMeta.name}
                </span>
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                Status: {selectedState.status}
                {selectedState.providerUsed ? ` · ${selectedState.providerUsed}` : ''}
                {typeof selectedState.durationMs === 'number'
                  ? ` · ${selectedState.durationMs}ms`
                  : ''}
              </div>
            </div>

            <p className="text-sm text-slate-600">{selectedMeta.role}</p>

            <div className="bg-slate-50 border border-slate-200 rounded-md p-4">
              <p className="text-xs font-medium text-slate-500 mb-1.5">Output summary</p>
              <p className="text-sm font-medium text-slate-900">{selectedState.summary}</p>
              {selectedState.content && (
                <pre className="mt-3 text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed border-t border-slate-200 pt-3">
                  {selectedState.content}
                </pre>
              )}
              {selectedState.error && (
                <p className="mt-3 text-xs font-mono text-rose-700 border-t border-rose-200 pt-3">
                  {selectedState.error}
                </p>
              )}
            </div>
          </div>

          {/* Live SSE Stream Log */}
          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Server-Sent Events (SSE) execution log
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {logs.length} events
              </span>
            </div>
            <div className="max-h-44 overflow-y-auto bg-slate-50 border border-slate-200 rounded-md p-3 font-mono text-xs space-y-1.5">
              {logs.length === 0 ? (
                <p className="text-slate-400">
                  Launch a pipeline run to observe live SSE handoffs between all seven agents.
                </p>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex gap-3 ${
                      entry.tone === 'error'
                        ? 'text-rose-700'
                        : entry.tone === 'highlight'
                        ? 'text-blue-700'
                        : 'text-slate-700'
                    }`}
                  >
                    <span className="text-slate-400 shrink-0 tabular-nums">{entry.time}</span>
                    <span className="font-semibold shrink-0 w-20">{entry.agent}</span>
                    <span className="break-words">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
