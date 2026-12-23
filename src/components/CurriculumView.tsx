import { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import type {
  AppTab,
  CurriculumObjective,
  CurriculumProgressRecord,
} from '../types.ts';

interface CurriculumViewProps {
  objectives: CurriculumObjective[];
  progress: CurriculumProgressRecord[];
  onSaveProgress: (record: CurriculumProgressRecord) => Promise<void>;
  onNavigate: (tab: AppTab) => void;
}

export function CurriculumView({
  objectives,
  progress,
  onSaveProgress,
  onNavigate,
}: CurriculumViewProps) {
  const [selectedNum, setSelectedNum] = useState(1);
  const [copied, setCopied] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  const objective =
    objectives.find((o) => o.number === selectedNum) ?? objectives[0];
  const currentProg = progress.find((p) => p.objectiveNumber === objective?.number) ?? {
    objectiveNumber: objective?.number ?? 1,
    completedStepIds: [],
    notes: '',
    updatedAt: new Date().toISOString(),
  };

  const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});

  if (!objective) {
    return (
      <p className="text-sm text-slate-500">Loading course curriculum modules...</p>
    );
  }

  const totalDone = progress.reduce((s, p) => s + p.completedStepIds.length, 0);
  const totalSteps = objectives.reduce((s, o) => s + o.steps.length, 0);
  const pct = totalSteps > 0 ? Math.round((totalDone / totalSteps) * 100) : 0;

  const activeNoteValue =
    draftNotes[objective.number] !== undefined
      ? draftNotes[objective.number]
      : currentProg.notes;

  const handleToggleStep = async (stepId: string) => {
    const exists = currentProg.completedStepIds.includes(stepId);
    const nextSteps = exists
      ? currentProg.completedStepIds.filter((id) => id !== stepId)
      : [...currentProg.completedStepIds, stepId];
    await onSaveProgress({
      objectiveNumber: objective.number,
      completedStepIds: nextSteps,
      notes: activeNoteValue,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveNote = async () => {
    setSavingNotes(true);
    try {
      await onSaveProgress({
        objectiveNumber: objective.number,
        completedStepIds: currentProg.completedStepIds,
        notes: activeNoteValue,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(objective.referenceFile.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Course Curriculum Workbench
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Step-by-step progression across all five objectives with interactive checklists saved
            in SQLite and reference Python, LangGraph, and Docker blueprints.
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs text-slate-500">Overall completion</p>
          <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
            {totalDone} / {totalSteps}{' '}
            <span className="text-xs font-normal text-slate-500">({pct}%)</span>
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-700 transition-transform duration-300 origin-left"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Objective Selector */}
        <nav className="lg:col-span-4 border border-slate-200 rounded-md bg-white divide-y divide-slate-200">
          {objectives.map((obj) => {
            const done =
              progress.find((p) => p.objectiveNumber === obj.number)?.completedStepIds.length ?? 0;
            const active = obj.number === objective.number;
            return (
              <button
                key={obj.number}
                onClick={() => setSelectedNum(obj.number)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className={active ? 'text-blue-700 font-semibold' : 'text-slate-400'}>
                    Objective {obj.number}
                  </span>
                  <span className="text-slate-500">
                    {done}/{obj.steps.length}
                  </span>
                </div>
                <p className={`mt-1 text-sm font-semibold ${active ? 'text-slate-900' : 'text-slate-800'}`}>
                  {obj.title}
                </p>
              </button>
            );
          })}
        </nav>

        {/* Main Objective Workspace */}
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-slate-200 rounded-md p-6 lg:p-8 space-y-5">
            <div className="space-y-2 border-b border-slate-200 pb-4">
              <p className="text-xs font-mono text-slate-500">
                Objective 0{objective.number} of 0{objectives.length}
              </p>
              <h2 className="text-xl font-semibold text-slate-900">{objective.title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{objective.description}</p>
              <p className="pt-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">Targeted skills:</span>{' '}
                {objective.skills.join(' · ')}
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">Guided lab steps</h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {objective.steps.map((step) => {
                  const checked = currentProg.completedStepIds.includes(step.id);
                  return (
                    <div
                      key={step.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleStep(step.id)}
                          className="mt-1 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                        />
                        <div>
                          <p
                            className={`text-sm font-medium ${
                              checked ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {step.label}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{step.detail}</p>
                        </div>
                      </label>
                      {step.targetTab !== 'curriculum' && (
                        <button
                          onClick={() => onNavigate(step.targetTab as AppTab)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap shrink-0 self-end sm:self-center"
                        >
                          Open lab
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <label htmlFor="obj-notes" className="text-xs font-semibold text-slate-900">
                  Study notes (saved to SQLite)
                </label>
                <button
                  onClick={handleSaveNote}
                  disabled={savingNotes}
                  className="text-xs font-medium text-blue-700 hover:underline cursor-pointer disabled:opacity-50"
                >
                  {savingNotes ? 'Saving...' : 'Save notes'}
                </button>
              </div>
              <textarea
                id="obj-notes"
                rows={3}
                value={activeNoteValue}
                onChange={(e) =>
                  setDraftNotes((prev) => ({
                    ...prev,
                    [objective.number]: e.target.value,
                  }))
                }
                placeholder="Record observations, OLS metrics, or reflection notes for this objective..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </section>

          {/* Reference Blueprint Code */}
          <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-semibold text-slate-900">
                  {objective.referenceFile.filename}
                </p>
                <p className="text-xs text-slate-500">{objective.referenceFile.description}</p>
              </div>
              <button
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy snippet'}
              </button>
            </div>
            <pre className="p-5 overflow-x-auto text-xs font-mono leading-relaxed text-slate-800 bg-white">
              {objective.referenceFile.code}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
