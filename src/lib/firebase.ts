import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CurriculumProgressRecord, ResearchRun } from '../types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const firebaseProjectId = firebaseConfig.projectId;
export const firestoreDatabaseId = firebaseConfig.firestoreDatabaseId;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity verification per Firestore skill guidelines
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
      return false;
    }
    // Permission denied confirms the server responded cleanly under default-deny rules
    return true;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

export interface CloudResearchRun {
  id: string;
  ownerId: string;
  title: string;
  researchQuestion: string;
  domain: string;
  providerMode: 'gemini' | 'offline';
  datasetName: string;
  targetVariable: string;
  status: 'completed' | 'failed';
  rSquared: number;
  adjRSquared: number;
  observationCount: number;
  criticVerdict: 'approved' | 'cautionary' | 'revise' | 'none';
  criticSummary: string;
  reportMarkdown: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

function truncate(val: string, maxLen: number): string {
  if (!val) return '';
  return val.length <= maxLen ? val : val.slice(0, maxLen);
}

export async function saveRunToFirestore(run: ResearchRun): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const runId = sanitizeId(run.id);
  const path = `users/${uid}/researchRuns/${runId}`;
  const docRef = doc(db, path);

  const safeTitle = truncate(run.title.trim() || 'Untitled Research Run', 200);
  const safeQuestion = truncate(run.researchQuestion.trim() || 'Research inquiry', 2000);
  const safeDomain = truncate(run.domain.trim() || 'Scientific Research', 100);
  const safeDataset = truncate(run.datasetName.trim() || 'Dataset', 200);
  const safeTarget = truncate(run.targetVariable || '', 120);
  const safeCriticVerdict: CloudResearchRun['criticVerdict'] = run.critic?.verdict ?? 'none';
  const safeCriticSummary = truncate(run.critic?.summary ?? '', 2000);
  const safeMarkdown = truncate(run.reportMarkdown ?? '', 60000);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'failed') return;
      await updateDoc(docRef, {
        title: safeTitle,
        criticVerdict: safeCriticVerdict,
        criticSummary: safeCriticSummary,
        reportMarkdown: safeMarkdown,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        title: safeTitle,
        researchQuestion: safeQuestion,
        domain: safeDomain,
        providerMode: run.providerMode === 'gemini' ? 'gemini' : 'offline',
        datasetName: safeDataset,
        targetVariable: safeTarget,
        status: run.status === 'failed' ? 'failed' : 'completed',
        rSquared: run.analysis?.ols?.rSquared ?? 0,
        adjRSquared: run.analysis?.ols?.adjRSquared ?? 0,
        observationCount: Math.max(0, Math.round(run.analysis?.ols?.n ?? run.analysis?.rowCount ?? 0)),
        criticVerdict: safeCriticVerdict,
        criticSummary: safeCriticSummary,
        reportMarkdown: safeMarkdown,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCloudRuns(): Promise<CloudResearchRun[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const colPath = `users/${uid}/researchRuns`;
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CloudResearchRun, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function deleteCloudRun(runId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = sanitizeId(runId);
  const path = `users/${uid}/researchRuns/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCurriculumToFirestore(record: CurriculumProgressRecord): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const objId = `obj-${record.objectiveNumber}`;
  const path = `users/${uid}/curriculumProgress/${objId}`;
  const docRef = doc(db, path);
  const boundedSteps = record.completedStepIds
    .slice(0, 20)
    .map((s) => truncate(String(s), 64));
  const safeNotes = truncate(record.notes ?? '', 10000);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        completedStepIds: boundedSteps,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        objectiveNumber: record.objectiveNumber,
        completedStepIds: boundedSteps,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCloudCurriculumProgress(): Promise<CurriculumProgressRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const colPath = `users/${uid}/curriculumProgress`;
  try {
    const q = query(
      collection(db, colPath),
      where('ownerId', '==', uid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        objectiveNumber: Number(data.objectiveNumber),
        completedStepIds: Array.isArray(data.completedStepIds) ? data.completedStepIds : [],
        notes: String(data.notes ?? ''),
        updatedAt:
          data.updatedAt && typeof data.updatedAt.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}
