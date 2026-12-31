import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
  onSnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { BILL_LIMITS, BillData, BillItem, CurrencyCode, Friend, PaymentRecord, PaymentStatus } from '../types';
import { computeGrandTotalCents, computeSubtotalCents } from '../utils/splitMath';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export { onAuthStateChanged, type User };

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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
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
  console.error('Database Error:', JSON.stringify(errInfo));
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

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  return cleaned || 'id_item';
}

function sanitizeBillForWrite(bill: BillData, ownerUid: string, ownerName: string, isGuest: boolean) {
  const subtotalCents = Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(computeSubtotalCents(bill.items))));
  const taxCents = Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(bill.taxCents)));
  const serviceChargeCents = Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(bill.serviceChargeCents)));
  const tipCents = Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(bill.tipCents)));
  const discountCents = Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(bill.discountCents)));
  const grandTotalCents = Math.min(
    BILL_LIMITS.MAX_CENTS,
    Math.max(0, Math.round(computeGrandTotalCents({ ...bill, taxCents, serviceChargeCents, tipCents, discountCents })))
  );

  const friends: Friend[] = bill.friends.slice(0, BILL_LIMITS.MAX_FRIENDS).map((f) => ({
    id: sanitizeId(f.id),
    name: f.name.trim().slice(0, BILL_LIMITS.MAX_NAME) || 'Friend',
    handle: (f.handle || '').trim().slice(0, BILL_LIMITS.MAX_HANDLE),
    color: f.color || '#FFD966',
    sticker: f.sticker || 'star',
  }));

  const items: BillItem[] = bill.items.slice(0, BILL_LIMITS.MAX_ITEMS).map((it) => ({
    id: sanitizeId(it.id),
    name: it.name.trim().slice(0, BILL_LIMITS.MAX_ITEM_NAME) || 'Item',
    quantity: Math.max(1, Math.min(999, Math.round(it.quantity || 1))),
    unitPriceCents: Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(it.unitPriceCents || 0))),
    shareMode: it.shareMode,
    shares: it.shares || {},
  }));

  const allowedCurrencies: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'JPY'];
  const currency: CurrencyCode = allowedCurrencies.includes(bill.currency) ? bill.currency : 'INR';

  const expiresAtDate = isGuest ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;

  return {
    title: bill.title.trim().slice(0, BILL_LIMITS.MAX_TITLE) || 'Our Bill',
    currency,
    ownerId: isGuest ? '' : ownerUid,
    ownerName: isGuest ? '' : ownerName.trim().slice(0, 80),
    isGuest,
    billDate: (bill.billDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    payerFriendId: bill.payerFriendId ? sanitizeId(bill.payerFriendId) : '',
    payerHandle: (bill.payerHandle || '').trim().slice(0, BILL_LIMITS.MAX_HANDLE),
    subtotalCents,
    taxCents,
    serviceChargeCents,
    tipCents,
    discountCents,
    grandTotalCents,
    friends,
    items,
    expiresAt: expiresAtDate ? Timestamp.fromDate(expiresAtDate) : null,
    expiresAtMs: expiresAtDate ? expiresAtDate.getTime() : null,
  };
}

function docToBill(id: string, data: Record<string, unknown>): BillData {
  const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdTs;
  const expiresTs = data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : null;
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Our Bill',
    currency: (typeof data.currency === 'string' ? data.currency : 'INR') as CurrencyCode,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
    isGuest: Boolean(data.isGuest),
    billDate: typeof data.billDate === 'string' ? data.billDate : '',
    payerFriendId: typeof data.payerFriendId === 'string' ? data.payerFriendId : '',
    payerHandle: typeof data.payerHandle === 'string' ? data.payerHandle : '',
    subtotalCents: Number(data.subtotalCents) || 0,
    taxCents: Number(data.taxCents) || 0,
    serviceChargeCents: Number(data.serviceChargeCents) || 0,
    tipCents: Number(data.tipCents) || 0,
    discountCents: Number(data.discountCents) || 0,
    grandTotalCents: Number(data.grandTotalCents) || 0,
    printedTotalCents: 0,
    friends: Array.isArray(data.friends) ? (data.friends as Friend[]) : [],
    items: Array.isArray(data.items) ? (data.items as BillItem[]) : [],
    createdAtMs: createdTs,
    updatedAtMs: updatedTs,
    expiresAtMs: expiresTs,
  };
}

export async function publishBillCard(bill: BillData, user: User | null): Promise<BillData> {
  const isGuest = !user || !user.emailVerified;
  const billId = sanitizeId(bill.id);
  const path = `bills/${billId}`;
  const clean = sanitizeBillForWrite(bill, user?.uid ?? '', user?.displayName ?? '', isGuest);

  try {
    const payload = {
      title: clean.title,
      currency: clean.currency,
      ownerId: clean.ownerId,
      ownerName: clean.ownerName,
      isGuest: clean.isGuest,
      billDate: clean.billDate,
      payerFriendId: clean.payerFriendId,
      payerHandle: clean.payerHandle,
      subtotalCents: clean.subtotalCents,
      taxCents: clean.taxCents,
      serviceChargeCents: clean.serviceChargeCents,
      tipCents: clean.tipCents,
      discountCents: clean.discountCents,
      grandTotalCents: clean.grandTotalCents,
      friends: clean.friends,
      items: clean.items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      expiresAt: clean.expiresAt,
    };

    await setDoc(doc(db, 'bills', billId), payload);
    return {
      ...bill,
      ...clean,
      id: billId,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      expiresAtMs: clean.expiresAtMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedBillCard(bill: BillData, user: User): Promise<BillData> {
  const billId = sanitizeId(bill.id);
  const path = `bills/${billId}`;
  const clean = sanitizeBillForWrite(bill, user.uid, user.displayName ?? '', false);
  try {
    await updateDoc(doc(db, 'bills', billId), {
      title: clean.title,
      currency: clean.currency,
      ownerName: clean.ownerName,
      billDate: clean.billDate,
      payerFriendId: clean.payerFriendId,
      payerHandle: clean.payerHandle,
      subtotalCents: clean.subtotalCents,
      taxCents: clean.taxCents,
      serviceChargeCents: clean.serviceChargeCents,
      tipCents: clean.tipCents,
      discountCents: clean.discountCents,
      grandTotalCents: clean.grandTotalCents,
      friends: clean.friends,
      items: clean.items,
      updatedAt: serverTimestamp(),
    });
    return {
      ...bill,
      ...clean,
      id: billId,
      isGuest: false,
      expiresAtMs: null,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchBillById(billId: string): Promise<BillData | null> {
  const safeId = sanitizeId(billId);
  const path = `bills/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'bills', safeId));
    if (!snap.exists()) return null;
    const bill = docToBill(snap.id, snap.data() as Record<string, unknown>);
    if (bill.isGuest && bill.expiresAtMs && bill.expiresAtMs <= Date.now()) {
      return null;
    }
    return bill;
  } catch (error) {
    // Expired guest bills or missing docs raise permission-denied per rules -> treat as gone cleanly
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserSavedBills(uid: string): Promise<BillData[]> {
  const path = 'bills';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('isGuest', '==', false),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => docToBill(d.id, d.data() as Record<string, unknown>));
    return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSavedBill(billId: string): Promise<void> {
  const safeId = sanitizeId(billId);
  const path = `bills/${safeId}`;
  try {
    await deleteDoc(doc(db, 'bills', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePaymentStatus(
  billId: string,
  friendId: string,
  friendName: string,
  amountCents: number,
  status: PaymentStatus,
  note: string,
  proofRef: string,
  existsAlready: boolean
): Promise<void> {
  const safeBillId = sanitizeId(billId);
  const safeFriendId = sanitizeId(friendId);
  const path = `bills/${safeBillId}/payments/${safeFriendId}`;
  const cleanPayload = {
    friendId: safeFriendId,
    friendName: friendName.trim().slice(0, BILL_LIMITS.MAX_NAME) || 'Friend',
    amountCents: Math.min(BILL_LIMITS.MAX_CENTS, Math.max(0, Math.round(amountCents))),
    status,
    note: note.trim().slice(0, BILL_LIMITS.MAX_NOTE),
    proofRef: proofRef.trim().slice(0, BILL_LIMITS.MAX_PROOF_REF),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'bills', safeBillId, 'payments', safeFriendId);
    if (existsAlready) {
      await updateDoc(ref, {
        status: cleanPayload.status,
        note: cleanPayload.note,
        proofRef: cleanPayload.proofRef,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, cleanPayload);
    }
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeToPayments(
  billId: string,
  onChange: (records: Record<string, PaymentRecord>) => void,
  onError?: (err: Error) => void
): () => void {
  const safeBillId = sanitizeId(billId);
  const path = `bills/${safeBillId}/payments`;
  const q = query(collection(db, 'bills', safeBillId, 'payments'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, PaymentRecord> = {};
      snap.docs.forEach((d) => {
        const data = d.data();
        map[d.id] = {
          friendId: String(data.friendId || d.id),
          friendName: String(data.friendName || 'Friend'),
          amountCents: Number(data.amountCents) || 0,
          status: (data.status as PaymentStatus) || 'unpaid',
          note: String(data.note || ''),
          proofRef: String(data.proofRef || ''),
          updatedAtMs: data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : undefined,
        };
      });
      onChange(map);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.error('Payment listener error:', error);
      }
    }
  );
}
