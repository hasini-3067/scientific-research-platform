import type { User } from 'firebase/auth';
import { Cloud, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { firebaseProjectId } from '../lib/firebase.ts';

interface CloudSyncBarProps {
  user: User | null;
  authReady: boolean;
  cloudRunCount: number;
  syncing: boolean;
  syncNotice: string | null;
  syncError: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
}

export function CloudSyncBar({
  user,
  authReady,
  cloudRunCount,
  syncing,
  syncNotice,
  syncError,
  onSignIn,
  onSignOut,
  onSyncNow,
}: CloudSyncBarProps) {
  if (!authReady) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-md px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        <Cloud className="w-4 h-4 text-blue-700 shrink-0" />
        <span className="font-semibold text-slate-900">Firebase Firestore</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono text-slate-500">{firebaseProjectId}</span>
        {user ? (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-slate-700">{user.displayName || user.email}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700 font-medium">
              {cloudRunCount} cloud run{cloudRunCount === 1 ? '' : 's'}
            </span>
          </>
        ) : (
          <>
            <span aria-hidden="true">·</span>
            <span>Sign in with Google to sync runs and curriculum progress to the cloud</span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {syncNotice && (
          <span className="text-xs text-emerald-700 font-medium mr-2">{syncNotice}</span>
        )}
        {syncError && (
          <span className="text-xs text-rose-700 font-medium mr-2 max-w-xs truncate">
            {syncError}
          </span>
        )}
        {user ? (
          <>
            <button
              onClick={onSyncNow}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync to Firestore'}
            </button>
            <button
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </>
        ) : (
          <button
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in with Google
          </button>
        )}
      </div>
    </div>
  );
}
