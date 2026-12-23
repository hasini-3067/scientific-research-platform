import { useEffect, useState, type ReactNode } from 'react';
import { Download, Printer, Trash2 } from 'lucide-react';
import type { ResearchRun } from '../types.ts';

interface ReportsViewProps {
  runs: ResearchRun[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  onDeleteRun: (runId: string) => Promise<void>;
}

// Safe lightweight Markdown renderer (no raw HTML injection)
function renderMarkdown(md: string): ReactNode[] {
  const lines = md.split('\n');
  const elements: ReactNode[] = [];
  let i = 0;

  const renderInline = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={idx} className="font-mono text-[12px] bg-slate-100 px-1 py-0.5 rounded text-slate-800">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
      }
      return <span key={idx}>{part}</span>;
    });
  };

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    if (line.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
      const headers = line.split('|').slice(1, -1).map((h) => h.trim());
      i += 2; // skip separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].trim().split('|').slice(1, -1).map((c) => c.trim()));
        i++;
      }
      elements.push(
        <div key={`tbl-${i}`} className="overflow-x-auto my-4 border border-slate-200 rounded-md">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="py-2.5 px-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-slate-700">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 px-3">{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.startsWith('# ')) {
      elements.push(<h2 key={i} className="text-xl font-semibold text-slate-900 mt-2 mb-3">{line.slice(2)}</h2>);
    } else if (line.startsWith('## ')) {
      elements.push(<h3 key={i} className="text-base font-semibold text-slate-900 mt-6 mb-2 border-b border-slate-200 pb-1.5">{line.slice(3)}</h3>);
    } else if (line.startsWith('### ')) {
      elements.push(<h4 key={i} className="text-sm font-semibold text-slate-800 mt-4 mb-1.5">{line.slice(4)}</h4>);
    } else if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      const items: string[] = [];
      const isOrdered = /^\d+\.\s/.test(line);
      while (
        i < lines.length &&
        (isOrdered ? /^\d+\.\s/.test(lines[i].trim()) : lines[i].trim().startsWith('- '))
      ) {
        items.push(lines[i].trim().replace(isOrdered ? /^\d+\.\s/ : /^-\s/, ''));
        i++;
      }
      elements.push(
        isOrdered ? (
          <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed my-2">
            {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
          </ol>
        ) : (
          <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed my-2">
            {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
          </ul>
        )
      );
      continue;
    } else {
      elements.push(<p key={i} className="text-sm text-slate-700 leading-relaxed my-2">{renderInline(line)}</p>);
    }
    i++;
  }
  return elements;
}

export function ReportsView({
  runs,
  selectedRunId,
  onSelectRun,
  onDeleteRun,
}: ReportsViewProps) {
  const [activeId, setActiveId] = useState<string>(selectedRunId || runs[0]?.id || '');

  useEffect(() => {
    if (selectedRunId) setActiveId(selectedRunId);
    else if (!activeId && runs[0]) setActiveId(runs[0].id);
  }, [selectedRunId, runs, activeId]);

  const activeRun = runs.find((r) => r.id === activeId) ?? runs[0];

  const handleDownloadMarkdown = () => {
    if (!activeRun) return;
    const blob = new Blob([activeRun.reportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeRun.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!activeRun) {
    return (
      <div className="bg-white border border-slate-200 rounded-md p-10 text-center space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">No saved research reports yet</h2>
        <p className="text-sm text-slate-600">
          Run the seven-agent pipeline in Workspace to generate and persist your first report.
        </p>
      </div>
    );
  }

  const verdictText =
    activeRun.critic?.verdict === 'approved'
      ? 'Approved'
      : activeRun.critic?.verdict === 'cautionary'
      ? 'Cautionary'
      : 'Revision flagged';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Run History Sidebar */}
      <aside className="lg:col-span-3 space-y-4 no-print">
        <div className="border-b border-slate-200 pb-3">
          <h1 className="text-lg font-semibold text-slate-900">Saved Reports</h1>
          <p className="text-xs text-slate-500 mt-0.5">{runs.length} runs persisted in SQLite</p>
        </div>
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
          {runs.map((run) => {
            const isActive = run.id === activeRun.id;
            return (
              <div
                key={run.id}
                onClick={() => {
                  setActiveId(run.id);
                  onSelectRun(run.id);
                }}
                className={`p-3.5 cursor-pointer transition-colors ${
                  isActive ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-xs font-semibold leading-snug ${isActive ? 'text-blue-800' : 'text-slate-900'}`}>
                    {run.title}
                  </p>
                  {run.id !== 'run-exemplar-microgrid' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRun(run.id);
                      }}
                      aria-label={`Delete ${run.title}`}
                      className="text-slate-400 hover:text-rose-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {run.domain} · {run.status}
                </p>
                <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400">
                  {new Date(run.updatedAt).toLocaleDateString()}
                  {run.analysis?.ols ? ` · R² ${run.analysis.ols.rSquared.toFixed(3)}` : ''}
                </p>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Manuscript & Critic Audit */}
      <article className="lg:col-span-9 space-y-8">
        {/* Editorial Cover Card */}
        <header className="bg-white border border-slate-200 rounded-md overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-8 p-6 lg:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                {activeRun.domain} · {activeRun.datasetName} ·{' '}
                {activeRun.providerMode === 'gemini' ? 'Live AI (Gemini)' : 'Offline Lab Engine'}
              </p>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
                {activeRun.title}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {activeRun.researchQuestion}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 no-print">
              <button
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Markdown
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
          <div className="md:col-span-4 min-h-[160px] bg-slate-100 border-t md:border-t-0 md:border-l border-slate-200">
            <img
              src="/src/assets/images/report_cover_motif_1798034705801.jpg"
              alt="Translucent quartz crystal lattice beside precision brushed steel micrometer"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </header>

        {/* Critic Agent Evaluation (Objective 4) */}
        {activeRun.critic && (
          <section className="bg-white border border-slate-200 rounded-md p-6 lg:p-8 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-lg font-semibold text-slate-900">
                Critic Agent evaluation & methodological audit
              </h3>
              <span
                className={`text-xs font-semibold ${
                  activeRun.critic.verdict === 'approved'
                    ? 'text-emerald-700'
                    : activeRun.critic.verdict === 'cautionary'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                Verdict: {verdictText}
              </span>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{activeRun.critic.summary}</p>

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Diagnostic criterion</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold">Finding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeRun.critic.checks.map((chk) => (
                    <tr key={chk.criterion}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{chk.criterion}</td>
                      <td
                        className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                          chk.status === 'pass'
                            ? 'text-emerald-700'
                            : chk.status === 'warning'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {chk.status === 'pass' ? 'Pass' : chk.status === 'warning' ? 'Warning' : 'Revise'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">{chk.finding}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">Identified strengths</h4>
                <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-5">
                  {activeRun.critic.strengths.map((s, idx) => <li key={idx}>{s}</li>)}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">Weaknesses & caveats</h4>
                <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-5">
                  {activeRun.critic.weaknesses.map((w, idx) => <li key={idx}>{w}</li>)}
                </ul>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h4 className="text-xs font-semibold text-slate-900 mb-2">AI ethics & governance notes</h4>
              <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-5">
                {activeRun.critic.ethicsAndGovernance.map((g, idx) => <li key={idx}>{g}</li>)}
              </ul>
            </div>
          </section>
        )}

        {/* Hypotheses & Literature Tables */}
        {activeRun.hypotheses.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Testable hypotheses & empirical outcome</h3>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">ID</th>
                    <th className="py-2.5 px-3 font-semibold">Hypothesis statement</th>
                    <th className="py-2.5 px-3 font-semibold">Outcome</th>
                    <th className="py-2.5 px-3 font-semibold">OLS evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeRun.hypotheses.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900">{h.label}</td>
                      <td className="py-2.5 px-3 text-slate-700">{h.statement}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-800">
                        {h.empiricalStatus === 'supported'
                          ? 'Supported'
                          : h.empiricalStatus === 'not_supported'
                          ? 'Not supported'
                          : 'Pending'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                        {h.evidenceNote || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Full Compiled Research Report Markdown */}
        <section className="bg-white border border-slate-200 rounded-md p-6 lg:p-8">
          {activeRun.reportMarkdown ? (
            renderMarkdown(activeRun.reportMarkdown)
          ) : (
            <p className="text-sm text-slate-500">
              No report manuscript was produced for this run.
            </p>
          )}
        </section>
      </article>
    </div>
  );
}
