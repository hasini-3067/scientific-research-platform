import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CloudSyncBar } from './components/CloudSyncBar.tsx';
import { CurriculumView } from './components/CurriculumView.tsx';
import { DataLabView } from './components/DataLabView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { WorkspaceView } from './components/WorkspaceView.tsx';
import {
  auth,
  deleteCloudRun,
  firebaseProjectId,
  listCloudCurriculumProgress,
  listCloudRuns,
  saveCurriculumToFirestore,
  saveRunToFirestore,
  signInWithGoogle,
  signOutFirebase,
  testConnection,
} from './lib/firebase.ts';
import type {
  AppTab,
  CurriculumObjective,
  CurriculumProgressRecord,
  DatasetSummary,
  ResearchRun,
} from './types.ts';

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'data', label: 'Data Lab' },
  { id: 'reports', label: 'Reports' },
  { id: 'curriculum', label: 'Curriculum' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [runs, setRuns] = useState<ResearchRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [objectives, setObjectives] = useState<CurriculumObjective[]>([]);
  const [progress, setProgress] = useState<CurriculumProgressRecord[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Firebase Auth & Firestore Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudRunCount, setCloudRunCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadDatasets = useCallback(async () => {
    const res = await fetch('/api/datasets');
    if (!res.ok) throw new Error('Failed to fetch datasets.');
    const json = await res.json();
    setDatasets(json.datasets ?? []);
  }, []);

  const loadRuns = useCallback(async () => {
    const res = await fetch('/api/runs');
    if (!res.ok) throw new Error('Failed to fetch research runs.');
    const json = await res.json();
    const list: ResearchRun[] = json.runs ?? [];
    setRuns(list);
    setSelectedRunId((prev) => prev ?? list[0]?.id ?? null);
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const [healthRes, dsRes, runsRes, currRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/datasets'),
          fetch('/api/runs'),
          fetch('/api/curriculum'),
        ]);
        if (!healthRes.ok || !dsRes.ok || !runsRes.ok || !currRes.ok) {
          throw new Error('Backend API did not respond as expected.');
        }
        const [health, dsJson, runsJson, currJson] = await Promise.all([
          healthRes.json(),
          dsRes.json(),
          runsRes.json(),
          currRes.json(),
        ]);
        setGeminiConfigured(Boolean(health.geminiConfigured));
        setDatasets(dsJson.datasets ?? []);
        const runList: ResearchRun[] = runsJson.runs ?? [];
        setRuns(runList);
        setSelectedRunId(runList[0]?.id ?? null);
        setObjectives(currJson.objectives ?? []);
        setProgress(currJson.progress ?? []);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to connect to SciFlow Lab API.');
      } finally {
        setLoading(false);
      }
    };
    bootstrap();
  }, []);

  // Startup Firestore connectivity check + Auth listener
  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);
      if (nextUser) {
        try {
          const [cloudRuns, cloudProgress] = await Promise.all([
            listCloudRuns(),
            listCloudCurriculumProgress(),
          ]);
          setCloudRunCount(cloudRuns.length);
          if (cloudProgress.length > 0) {
            setProgress((prev) => {
              const byNum = new Map<number, CurriculumProgressRecord>();
              for (const p of prev) byNum.set(p.objectiveNumber, p);
              for (const cp of cloudProgress) {
                const existing = byNum.get(cp.objectiveNumber);
                const mergedSteps = Array.from(
                  new Set([...(existing?.completedStepIds ?? []), ...cp.completedStepIds])
                );
                byNum.set(cp.objectiveNumber, {
                  objectiveNumber: cp.objectiveNumber,
                  completedStepIds: mergedSteps,
                  notes: cp.notes || existing?.notes || '',
                  updatedAt: cp.updatedAt,
                });
              }
              return Array.from(byNum.values()).sort(
                (a, b) => a.objectiveNumber - b.objectiveNumber
              );
            });
          }
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Unable to read cloud data.');
        }
      } else {
        setCloudRunCount(0);
      }
    });
    return unsubscribe;
  }, []);

  const flashNotice = (msg: string) => {
    setSyncNotice(msg);
    setTimeout(() => setSyncNotice(null), 3500);
  };

  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithGoogle();
      flashNotice('Signed in to Firebase');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError(msg);
      }
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    await signOutFirebase();
    flashNotice('Signed out');
  };

  const handleSyncNow = async () => {
    if (!auth.currentUser) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const completedRuns = runs.filter((r) => r.status === 'completed');
      for (const run of completedRuns) {
        await saveRunToFirestore(run);
      }
      for (const p of progress) {
        await saveCurriculumToFirestore(p);
      }
      const cloudRuns = await listCloudRuns();
      setCloudRunCount(cloudRuns.length);
      flashNotice(`Synced ${completedRuns.length} run${completedRuns.length === 1 ? '' : 's'} to Firestore`);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Firestore sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleRunCompleted = (run: ResearchRun) => {
    setRuns((prev) => {
      const others = prev.filter((r) => r.id !== run.id);
      return [run, ...others];
    });
    setSelectedRunId(run.id);
    if (auth.currentUser && run.status === 'completed') {
      saveRunToFirestore(run)
        .then(() => listCloudRuns())
        .then((cr) => {
          setCloudRunCount(cr.length);
          flashNotice('Run saved to Firestore');
        })
        .catch((err) =>
          setSyncError(err instanceof Error ? err.message : 'Cloud backup failed.')
        );
    }
  };

  const handleDeleteRun = async (runId: string) => {
    await fetch(`/api/runs/${runId}`, { method: 'DELETE' });
    setRuns((prev) => {
      const next = prev.filter((r) => r.id !== runId);
      setSelectedRunId((cur) => (cur === runId ? next[0]?.id ?? null : cur));
      return next;
    });
    if (auth.currentUser) {
      deleteCloudRun(runId)
        .then(() => listCloudRuns())
        .then((cr) => setCloudRunCount(cr.length))
        .catch(() => {});
    }
  };

  const handleSaveProgress = async (record: CurriculumProgressRecord) => {
    const res = await fetch(`/api/curriculum/${record.objectiveNumber}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    if (!res.ok) return;
    const json = await res.json();
    const saved: CurriculumProgressRecord = json.progress;
    setProgress((prev) => {
      const others = prev.filter((p) => p.objectiveNumber !== saved.objectiveNumber);
      return [...others, saved].sort((a, b) => a.objectiveNumber - b.objectiveNumber);
    });
    if (auth.currentUser) {
      saveCurriculumToFirestore(saved)
        .then(() => flashNotice('Progress synced to Firestore'))
        .catch((err) =>
          setSyncError(err instanceof Error ? err.message : 'Cloud progress sync failed.')
        );
    }
  };

  const activeRun = runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strictly clean 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('overview');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SciFlow Lab
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setActiveTab('workspace')}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            New Research Run
          </button>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-200 px-4 overflow-x-auto flex items-center gap-5">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 py-8 space-y-6">
        <div className="no-print">
          <CloudSyncBar
            user={user}
            authReady={authReady}
            cloudRunCount={cloudRunCount}
            syncing={syncing}
            syncNotice={syncNotice}
            syncError={syncError}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSyncNow={handleSyncNow}
          />
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Loading SciFlow Lab workspace...
          </div>
        ) : loadError ? (
          <div className="p-6 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-800">
            <p className="font-semibold">Unable to initialize platform</p>
            <p className="mt-1">{loadError}</p>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                datasets={datasets}
                runs={runs}
                objectives={objectives}
                progress={progress}
                geminiConfigured={geminiConfigured}
                onNavigate={setActiveTab}
                onSelectRun={(id) => {
                  setSelectedRunId(id);
                  setActiveTab('reports');
                }}
              />
            )}

            {activeTab === 'workspace' && (
              <WorkspaceView
                datasets={datasets}
                activeRun={activeRun}
                geminiConfigured={geminiConfigured}
                onRunCompleted={handleRunCompleted}
                onOpenReport={(id) => {
                  setSelectedRunId(id);
                  setActiveTab('reports');
                }}
              />
            )}

            {activeTab === 'data' && (
              <DataLabView
                datasets={datasets}
                onDatasetsChanged={async () => {
                  await loadDatasets();
                  await loadRuns();
                }}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                runs={runs}
                selectedRunId={selectedRunId}
                onSelectRun={setSelectedRunId}
                onDeleteRun={handleDeleteRun}
              />
            )}

            {activeTab === 'curriculum' && (
              <CurriculumView
                objectives={objectives}
                progress={progress}
                onSaveProgress={handleSaveProgress}
                onNavigate={setActiveTab}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white no-print">
        <div className="max-w-[1320px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>SciFlow Lab · Multi-Agent Scientific Research Platform</span>
          <span>SQLite local store · Firebase Firestore ({firebaseProjectId}) · Server-Sent Events</span>
        </div>
      </footer>
    </div>
  );
}
