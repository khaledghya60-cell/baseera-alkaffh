import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEVELOPER_INFO,
  LicenseCode,
  PalmReadingResult,
  SubscriptionTier,
  UserProfile,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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
  path: string | null,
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return 0;
}

export function isUserAdmin(email?: string | null): boolean {
  return !!email && email.toLowerCase() === DEVELOPER_INFO.adminEmail.toLowerCase();
}

export function hasActivePaidSubscription(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (isUserAdmin(profile.email)) return true;
  if (profile.subscriptionTier === 'monthly' || profile.subscriptionTier === 'yearly') {
    return profile.subscriptionExpiresAtMs > Date.now();
  }
  return false;
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function logOut() {
  return signOut(auth);
}

function mapUserProfile(data: Record<string, unknown>): UserProfile {
  return {
    uid: String(data.uid ?? ''),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? 'مستخدم'),
    username: String(data.username ?? ''),
    subscriptionTier: (data.subscriptionTier as SubscriptionTier) || 'trial',
    subscriptionExpiresAtMs: Number(data.subscriptionExpiresAtMs ?? 0),
    activeCodeId: String(data.activeCodeId ?? ''),
    trialReadingsUsed: Number(data.trialReadingsUsed ?? 0),
    trialChatMessagesUsed: Number(data.trialChatMessagesUsed ?? 0),
    totalReadings: Number(data.totalReadings ?? 0),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function mapLicenseCode(data: Record<string, unknown>): LicenseCode {
  return {
    codeId: String(data.codeId ?? ''),
    assignedUsername: String(data.assignedUsername ?? ''),
    planType: data.planType === 'yearly' ? 'yearly' : 'monthly',
    durationDays: data.durationDays === 365 ? 365 : 30,
    status: (data.status as LicenseCode['status']) || 'unused',
    createdByUid: String(data.createdByUid ?? ''),
    note: String(data.note ?? ''),
    redeemedByUid: String(data.redeemedByUid ?? ''),
    redeemedByEmail: String(data.redeemedByEmail ?? ''),
    redeemedAtMs: Number(data.redeemedAtMs ?? 0),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export async function ensureUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<UserProfile> {
  const path = `userProfiles/${user.uid}`;
  const ref = doc(db, 'userProfiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapUserProfile(snap.data() as Record<string, unknown>);
    }

    const safeName = (user.displayName?.trim() || user.email?.split('@')[0] || 'مستخدم جديد').slice(0, 100);
    const payload = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      displayName: safeName,
      username: '',
      subscriptionTier: 'trial' as const,
      subscriptionExpiresAtMs: 0,
      activeCodeId: '',
      trialReadingsUsed: 0,
      trialChatMessagesUsed: 0,
      totalReadings: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return mapUserProfile((created.data() || payload) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordReadingUsage(profile: UserProfile): Promise<UserProfile> {
  const path = `userProfiles/${profile.uid}`;
  const ref = doc(db, 'userProfiles', profile.uid);
  const isPaid = hasActivePaidSubscription(profile);
  const nextTrialUsed = isPaid ? profile.trialReadingsUsed : profile.trialReadingsUsed + 1;
  const nextTotal = profile.totalReadings + 1;
  try {
    await updateDoc(ref, {
      trialReadingsUsed: nextTrialUsed,
      totalReadings: nextTotal,
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      trialReadingsUsed: nextTrialUsed,
      totalReadings: nextTotal,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordChatUsage(profile: UserProfile): Promise<UserProfile> {
  if (hasActivePaidSubscription(profile)) {
    return profile;
  }
  const path = `userProfiles/${profile.uid}`;
  const ref = doc(db, 'userProfiles', profile.uid);
  const nextChatUsed = profile.trialChatMessagesUsed + 1;
  try {
    await updateDoc(ref, {
      trialChatMessagesUsed: nextChatUsed,
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      trialChatMessagesUsed: nextChatUsed,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePalmReading(
  uid: string,
  reading: Omit<PalmReadingResult, 'id' | 'ownerId' | 'createdAtMs'>,
): Promise<PalmReadingResult> {
  const readingId = sanitizeId(`rd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `users/${uid}/readings/${readingId}`;
  const ref = doc(db, 'users', uid, 'readings', readingId);

  const payload = {
    id: readingId,
    ownerId: uid,
    label: (reading.label || 'قراءة الكف').slice(0, 80),
    handSide: reading.handSide,
    elementType: (reading.elementType || '').slice(0, 40),
    elementSummary: (reading.elementSummary || '').slice(0, 600),
    personalityHeadline: (reading.personalityHeadline || '').slice(0, 200),
    overallSummary: (reading.overallSummary || '').slice(0, 2500),
    loveStyle: (reading.loveStyle || '').slice(0, 1200),
    imageQualityNote: (reading.imageQualityNote || '').slice(0, 300),
    lines: (reading.lines || []).slice(0, 6),
    mounts: (reading.mounts || []).slice(0, 8),
    specialMarks: (reading.specialMarks || []).slice(0, 10),
    strengths: (reading.strengths || []).slice(0, 8),
    careerPaths: (reading.careerPaths || []).slice(0, 8),
    guidance: (reading.guidance || []).slice(0, 8),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return {
      ...reading,
      id: readingId,
      ownerId: uid,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadUserReadings(uid: string): Promise<PalmReadingResult[]> {
  const path = `users/${uid}/readings`;
  try {
    const q = query(
      collection(db, 'users', uid, 'readings'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id ?? d.id),
        ownerId: String(data.ownerId ?? uid),
        label: String(data.label ?? 'قراءة الكف'),
        handSide: data.handSide === 'left' ? 'left' : 'right',
        elementType: String(data.elementType ?? ''),
        elementSummary: String(data.elementSummary ?? ''),
        personalityHeadline: String(data.personalityHeadline ?? ''),
        overallSummary: String(data.overallSummary ?? ''),
        loveStyle: String(data.loveStyle ?? ''),
        imageQualityNote: String(data.imageQualityNote ?? ''),
        lines: Array.isArray(data.lines) ? (data.lines as PalmReadingResult['lines']) : [],
        mounts: Array.isArray(data.mounts) ? (data.mounts as PalmReadingResult['mounts']) : [],
        specialMarks: Array.isArray(data.specialMarks) ? (data.specialMarks as string[]) : [],
        strengths: Array.isArray(data.strengths) ? (data.strengths as string[]) : [],
        careerPaths: Array.isArray(data.careerPaths) ? (data.careerPaths as string[]) : [],
        guidance: Array.isArray(data.guidance) ? (data.guidance as string[]) : [],
        createdAtMs: toMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deletePalmReading(uid: string, readingId: string): Promise<void> {
  const path = `users/${uid}/readings/${readingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'readings', readingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function redeemLicenseCode(
  profile: UserProfile,
  rawCode: string,
): Promise<UserProfile> {
  const codeId = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (codeId.length < 6 || codeId.length > 64) {
    throw new Error('يرجى إدخال كود تفعيل صحيح مكون من 6 أحرف أو أرقام على الأقل.');
  }

  const codeRef = doc(db, 'licenseCodes', codeId);
  let codeSnap;
  try {
    codeSnap = await getDoc(codeRef);
  } catch {
    throw new Error('هذا الكود غير صحيح أو غير متاح. يرجى التواصل مع المهندس خالد غية: 0935733942.');
  }

  if (!codeSnap.exists()) {
    throw new Error('الكود غير موجود. تحقق من الأحرف والأرقام أو تواصل مع المهندس خالد غية: 0935733942.');
  }

  const codeData = mapLicenseCode(codeSnap.data() as Record<string, unknown>);
  if (codeData.status !== 'unused') {
    throw new Error('تم استخدام هذا الكود مسبقاً أو تم إيقافه.');
  }

  const nowMs = Date.now();
  const expiresAtMs = nowMs + codeData.durationDays * 86400000;
  const userRef = doc(db, 'userProfiles', profile.uid);

  const batch = writeBatch(db);
  batch.update(codeRef, {
    status: 'redeemed',
    redeemedByUid: profile.uid,
    redeemedByEmail: profile.email,
    redeemedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });
  batch.update(userRef, {
    subscriptionTier: codeData.planType,
    subscriptionExpiresAtMs: expiresAtMs,
    activeCodeId: codeId,
    username: codeData.assignedUsername,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...profile,
      subscriptionTier: codeData.planType,
      subscriptionExpiresAtMs: expiresAtMs,
      activeCodeId: codeId,
      username: codeData.assignedUsername,
      updatedAtMs: nowMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `licenseCodes/${codeId}`);
  }
}

export async function adminListAllUsers(): Promise<UserProfile[]> {
  const path = 'userProfiles';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserProfile(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListAllCodes(): Promise<LicenseCode[]> {
  const path = 'licenseCodes';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapLicenseCode(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function generateAccessCodeId(planType: 'monthly' | 'yearly'): string {
  const prefix = planType === 'yearly' ? 'KH-Y' : 'KH-M';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  const rand = Array.from(arr, (b) => chars[b % chars.length]).join('');
  return `${prefix}-${rand}`;
}

export async function adminCreateLicenseCode(
  adminUid: string,
  assignedUsername: string,
  planType: 'monthly' | 'yearly',
  note: string,
): Promise<LicenseCode> {
  const codeId = generateAccessCodeId(planType);
  const durationDays: 30 | 365 = planType === 'yearly' ? 365 : 30;
  const path = `licenseCodes/${codeId}`;
  const cleanUsername = assignedUsername.trim().slice(0, 60) || 'user';
  const cleanNote = note.trim().slice(0, 200);

  const payload = {
    codeId,
    assignedUsername: cleanUsername,
    planType,
    durationDays,
    status: 'unused' as const,
    createdByUid: adminUid,
    note: cleanNote,
    redeemedByUid: '',
    redeemedByEmail: '',
    redeemedAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'licenseCodes', codeId), payload);
    return {
      codeId,
      assignedUsername: cleanUsername,
      planType,
      durationDays,
      status: 'unused',
      createdByUid: adminUid,
      note: cleanNote,
      redeemedByUid: '',
      redeemedByEmail: '',
      redeemedAtMs: 0,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminRevokeCode(codeId: string): Promise<void> {
  const path = `licenseCodes/${codeId}`;
  try {
    await updateDoc(doc(db, 'licenseCodes', codeId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserPlan(
  targetUser: UserProfile,
  tier: SubscriptionTier,
  usernameLabel?: string,
): Promise<UserProfile> {
  const path = `userProfiles/${targetUser.uid}`;
  const expiresAtMs =
    tier === 'monthly'
      ? Date.now() + 30 * 86400000
      : tier === 'yearly'
        ? Date.now() + 365 * 86400000
        : 0;
  const nextUsername = (usernameLabel !== undefined ? usernameLabel : targetUser.username).trim().slice(0, 60);

  try {
    await updateDoc(doc(db, 'userProfiles', targetUser.uid), {
      subscriptionTier: tier,
      subscriptionExpiresAtMs: expiresAtMs,
      username: nextUsername,
      updatedAt: serverTimestamp(),
    });
    return {
      ...targetUser,
      subscriptionTier: tier,
      subscriptionExpiresAtMs: expiresAtMs,
      username: nextUsername,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
