import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

const CONFIG_COLLECTION = 'configuracion';
const ADMIN_PIN_DOC_ID = 'admin_pin';
const ADMIN_PIN_PATH = `${CONFIG_COLLECTION}/${ADMIN_PIN_DOC_ID}`;
const PBKDF2_ITERATIONS = 100_000;
const PIN_REGEX = /^[0-9a-zA-Z]{4,12}$/;

export interface AdminPinStatus {
  configured: boolean;
  source: 'firestore' | 'env' | 'claimed' | 'unset';
}

interface ConfiguracionPinDoc {
  id: string;
  salt: string;
  pinHash: string;
  iterations: number;
  updatedBy: string;
}

const attemptTracker = {
  count: 0,
  lockedUntil: 0,
};

function assertNotRateLimited(): void {
  const now = Date.now();
  if (attemptTracker.lockedUntil > now) {
    const secs = Math.ceil((attemptTracker.lockedUntil - now) / 1000);
    throw new Error(
      `Demasiados intentos fallidos. Espera ${secs} segundos antes de volver a intentar.`
    );
  }
}

function recordFailedAttempt(): void {
  const now = Date.now();
  if (attemptTracker.lockedUntil > 0 && attemptTracker.lockedUntil <= now) {
    attemptTracker.count = 0;
    attemptTracker.lockedUntil = 0;
  }
  attemptTracker.count += 1;
  if (attemptTracker.count >= 5) {
    attemptTracker.lockedUntil = now + 60_000;
    attemptTracker.count = 0;
  }
}

function resetFailedAttempts(): void {
  attemptTracker.count = 0;
  attemptTracker.lockedUntil = 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function derivePinHashHex(
  pin: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para gestionar el PIN.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function fetchServerPinStatus(): Promise<AdminPinStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin-pin/status', { headers });
  if (!res.ok) {
    return { configured: false, source: 'unset' };
  }
  const data = (await res.json()) as { configured?: boolean; source?: 'env' | 'claimed' | 'unset' };
  return {
    configured: Boolean(data.configured),
    source: data.source || 'unset',
  };
}

async function verifyServerPin(pin: string): Promise<boolean> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin-pin/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ pin }),
  });
  const data = (await res.json()) as { verified?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'PIN incorrecto.');
  }
  return Boolean(data.verified);
}

export function validatePinFormat(pin: string): string {
  const clean = pin.trim();
  if (!PIN_REGEX.test(clean)) {
    throw new Error('El PIN debe tener entre 4 y 12 caracteres alfanuméricos (sin espacios).');
  }
  return clean;
}

export async function getAdminPinStatus(): Promise<AdminPinStatus> {
  try {
    const snap = await getDoc(doc(db, CONFIG_COLLECTION, ADMIN_PIN_DOC_ID));
    if (snap.exists()) {
      return { configured: true, source: 'firestore' };
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('insufficient')) {
      handleFirestoreError(error, OperationType.GET, ADMIN_PIN_PATH);
    }
  }
  return fetchServerPinStatus();
}

export async function setupAdminPin(pin: string): Promise<AdminPinStatus> {
  const cleanPin = validatePinFormat(pin);
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesión no iniciada.');
  }

  const ref = doc(db, CONFIG_COLLECTION, ADMIN_PIN_DOC_ID);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error('El PIN de administrador ya está configurado.');
    }

    const salt = generateSaltHex();
    const pinHash = await derivePinHashHex(cleanPin, salt, PBKDF2_ITERATIONS);

    await setDoc(ref, {
      id: ADMIN_PIN_DOC_ID,
      salt,
      pinHash,
      iterations: PBKDF2_ITERATIONS,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('ya está configurado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, ADMIN_PIN_PATH);
  }

  // Best-effort sync with server memory state
  try {
    const headers = await getAuthHeaders();
    await fetch('/api/admin-pin/setup', {
      method: 'POST',
      headers,
      body: JSON.stringify({ pin: cleanPin }),
    });
  } catch {
    // Firestore is the durable source of truth
  }

  resetFailedAttempts();
  return { configured: true, source: 'firestore' };
}

export async function verifyAdminPin(pin: string): Promise<boolean> {
  assertNotRateLimited();
  const cleanPin = pin.trim();
  if (!cleanPin) {
    throw new Error('Ingresa el PIN de administrador.');
  }

  let snap;
  try {
    snap = await getDoc(doc(db, CONFIG_COLLECTION, ADMIN_PIN_DOC_ID));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ADMIN_PIN_PATH);
  }

  if (snap.exists()) {
    const data = snap.data() as ConfiguracionPinDoc;
    const candidateHash = await derivePinHashHex(cleanPin, data.salt, data.iterations);
    if (constantTimeEqual(candidateHash, data.pinHash)) {
      resetFailedAttempts();
      return true;
    }
    recordFailedAttempt();
    throw new Error('PIN incorrecto.');
  }

  // Fallback to server-configured PIN (env or claimed) if Firestore doc has not been created yet
  try {
    const ok = await verifyServerPin(cleanPin);
    if (ok) {
      resetFailedAttempts();
    }
    return ok;
  } catch (err) {
    recordFailedAttempt();
    throw err;
  }
}

export async function changeAdminPin(
  currentPin: string,
  newPin: string
): Promise<AdminPinStatus> {
  const cleanCurrent = currentPin.trim();
  const cleanNew = validatePinFormat(newPin);
  if (!cleanCurrent) {
    throw new Error('Ingresa el PIN actual para confirmar el cambio.');
  }
  if (cleanCurrent === cleanNew) {
    throw new Error('El nuevo PIN debe ser diferente al PIN actual.');
  }

  const verified = await verifyAdminPin(cleanCurrent);
  if (!verified) {
    throw new Error('El PIN actual es incorrecto.');
  }

  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sesión no iniciada.');
  }

  const salt = generateSaltHex();
  const pinHash = await derivePinHashHex(cleanNew, salt, PBKDF2_ITERATIONS);
  const ref = doc(db, CONFIG_COLLECTION, ADMIN_PIN_DOC_ID);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        salt,
        pinHash,
        iterations: PBKDF2_ITERATIONS,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: ADMIN_PIN_DOC_ID,
        salt,
        pinHash,
        iterations: PBKDF2_ITERATIONS,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ADMIN_PIN_PATH);
  }

  try {
    const headers = await getAuthHeaders();
    await fetch('/api/admin-pin/change', {
      method: 'POST',
      headers,
      body: JSON.stringify({ currentPin: cleanCurrent, newPin: cleanNew }),
    });
  } catch {
    // Firestore holds the authoritative updated PIN
  }

  resetFailedAttempts();
  return { configured: true, source: 'firestore' };
}
