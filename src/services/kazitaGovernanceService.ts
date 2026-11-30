import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, isSuperUsuarioEmail, OperationType } from '../firebase';
import type {
  MiembroEquipo,
  Negocio,
  PlataformaConfig,
  UserRole,
  Usuario,
} from '../types';
import { KAZITA_APP_VERSION } from '../types';
import {
  BLUEPRINT_LIMITS,
  createDocumentId,
  normalizeWhatsappDigits,
  sanitizeString,
} from './firestoreService';

const OFFLINE_SYNC_STORAGE_KEY = 'kazita_last_online_sync_ms';
const DEMO_GOVERNANCE_STORAGE_KEY = 'kazita_governance_demo_v2';
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] ?? 0;
    const dbv = pb[i] ?? 0;
    if (da > dbv) return 1;
    if (da < dbv) return -1;
  }
  return 0;
}

export function isUpdateRequired(config: PlataformaConfig | null): boolean {
  if (!config || !config.bloqueoPorActualizacion) return false;
  return compareSemver(KAZITA_APP_VERSION, config.versionMinima || KAZITA_APP_VERSION) < 0;
}

export function recordLastOnlineSync(nowMs = Date.now()): void {
  try {
    window.localStorage.setItem(OFFLINE_SYNC_STORAGE_KEY, String(nowMs));
  } catch {
    // ignore storage quota errors
  }
}

export function getLastOnlineSyncMs(): number {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SYNC_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (!Number.isFinite(parsed) || parsed <= 0) {
      const now = Date.now();
      recordLastOnlineSync(now);
      return now;
    }
    return parsed;
  } catch {
    return Date.now();
  }
}

export function getOfflineWatchdogStatus(params: {
  isOnline: boolean;
  maxHorasOffline: number;
  simulatedOfflineHours?: number | null;
}) {
  const maxHours = Math.max(1, params.maxHorasOffline || 24);
  if (typeof params.simulatedOfflineHours === 'number' && params.simulatedOfflineHours >= 0) {
    const elapsed = params.simulatedOfflineHours;
    return {
      elapsedHours: elapsed,
      maxHours,
      expired: elapsed > maxHours,
      remainingHours: Math.max(0, Number((maxHours - elapsed).toFixed(1))),
    };
  }
  if (params.isOnline) {
    return {
      elapsedHours: 0,
      maxHours,
      expired: false,
      remainingHours: maxHours,
    };
  }
  const lastMs = getLastOnlineSyncMs();
  const elapsed = Math.max(0, (Date.now() - lastMs) / HOUR_MS);
  return {
    elapsedHours: Number(elapsed.toFixed(1)),
    maxHours,
    expired: elapsed > maxHours,
    remainingHours: Math.max(0, Number((maxHours - elapsed).toFixed(1))),
  };
}

export function getDaysRemaining(fechaVencimientoMs: number): number {
  const diff = fechaVencimientoMs - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / DAY_MS);
}

export function isLicenseExpiringSoon(negocio: Negocio, thresholdDays = 3): boolean {
  if (negocio.bloqueado) return false;
  const days = getDaysRemaining(negocio.fechaVencimientoMs);
  return days >= 1 && days <= thresholdDays;
}

export function getExpiringSoonNegocios(negocios: Negocio[], thresholdDays = 3): Negocio[] {
  return negocios
    .filter((n) => isLicenseExpiringSoon(n, thresholdDays))
    .sort((a, b) => a.fechaVencimientoMs - b.fechaVencimientoMs);
}

export const DEFAULT_PLATAFORMA_CONFIG: PlataformaConfig = {
  id: 'global',
  versionMinima: KAZITA_APP_VERSION,
  avisoActivo: false,
  avisoTitulo: 'Nueva actualización de Kazita disponible',
  avisoMensaje:
    'Hay mejoras de rendimiento y sincronización en vivo. Actualiza tu aplicación cuando puedas.',
  bloqueoPorActualizacion: false,
  updatedBy: 'super_usuario',
  updatedAtMs: Date.now(),
};

export function createInitialDemoNegocios(): Negocio[] {
  const now = Date.now();
  return [
    {
      id: 'neg_almacen_el_paso',
      nombreComercio: 'Almacén El Paso',
      duenoPrincipalEmail: 'dueno.elpaso@gmail.com',
      esTiendaPropiaSuperUsuario: false,
      maxAdmins: 2,
      maxVendedores: 5,
      adminsUtilizados: 1,
      vendedoresUtilizados: 3,
      diasHabilitados: 30,
      fechaInicioMs: now,
      fechaVencimientoMs: now + 30 * DAY_MS,
      bloqueado: false,
      motivoBloqueo: '',
      maxHorasOffline: 24,
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'neg_tienda_norte',
      nombreComercio: 'Tienda Norte',
      duenoPrincipalEmail: 'contacto.tiendanorte@gmail.com',
      esTiendaPropiaSuperUsuario: false,
      maxAdmins: 1,
      maxVendedores: 3,
      adminsUtilizados: 1,
      vendedoresUtilizados: 2,
      diasHabilitados: 2,
      fechaInicioMs: now - 13 * DAY_MS,
      fechaVencimientoMs: now + 2 * DAY_MS,
      bloqueado: false,
      motivoBloqueo: '',
      maxHorasOffline: 48,
      createdAtMs: now - 13 * DAY_MS,
      updatedAtMs: now,
    },
    {
      id: 'neg_kazita_central',
      nombreComercio: 'Kazita Tienda Central',
      duenoPrincipalEmail: 'elizondoleon7@gmail.com',
      esTiendaPropiaSuperUsuario: true,
      maxAdmins: 2,
      maxVendedores: 5,
      adminsUtilizados: 1,
      vendedoresUtilizados: 1,
      diasHabilitados: 365,
      fechaInicioMs: now,
      fechaVencimientoMs: now + 365 * DAY_MS,
      bloqueado: false,
      motivoBloqueo: '',
      maxHorasOffline: 72,
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];
}

export function createInitialDemoMiembros(): MiembroEquipo[] {
  const now = Date.now();
  return [
    {
      id: 'mem_dueno_el_paso',
      negocioId: 'neg_almacen_el_paso',
      email: 'dueno.elpaso@gmail.com',
      nombre: 'Dueño Principal',
      rol: 'admin',
      activo: true,
      invitedByUid: 'super_usuario',
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'mem_sofia_mendoza',
      negocioId: 'neg_almacen_el_paso',
      email: 'sofia.mendoza@gmail.com',
      nombre: 'Sofía Mendoza',
      rol: 'vendedor',
      activo: true,
      whatsapp: '5491155551101',
      invitedByUid: 'mem_dueno_el_paso',
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'mem_carlos_ramirez',
      negocioId: 'neg_almacen_el_paso',
      email: 'carlos.ramirez@gmail.com',
      nombre: 'Carlos Ramírez',
      rol: 'vendedor',
      activo: true,
      whatsapp: '5491155552202',
      invitedByUid: 'mem_dueno_el_paso',
      createdAtMs: now,
      updatedAtMs: now,
    },
    {
      id: 'mem_valeria_ortiz',
      negocioId: 'neg_almacen_el_paso',
      email: 'valeria.ortiz@gmail.com',
      nombre: 'Valeria Ortiz',
      rol: 'vendedor',
      activo: true,
      whatsapp: '5491155553303',
      invitedByUid: 'mem_dueno_el_paso',
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];
}

export interface DemoGovernanceSnapshot {
  plataformaConfig: PlataformaConfig;
  negocios: Negocio[];
  miembros: MiembroEquipo[];
}

export function loadDemoGovernance(): DemoGovernanceSnapshot {
  if (typeof window === 'undefined') {
    return {
      plataformaConfig: { ...DEFAULT_PLATAFORMA_CONFIG },
      negocios: createInitialDemoNegocios(),
      miembros: createInitialDemoMiembros(),
    };
  }
  try {
    const raw = window.localStorage.getItem(DEMO_GOVERNANCE_STORAGE_KEY);
    if (!raw) {
      return {
        plataformaConfig: { ...DEFAULT_PLATAFORMA_CONFIG },
        negocios: createInitialDemoNegocios(),
        miembros: createInitialDemoMiembros(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<DemoGovernanceSnapshot>;
    return {
      plataformaConfig: { ...DEFAULT_PLATAFORMA_CONFIG, ...(parsed.plataformaConfig || {}) },
      negocios:
        Array.isArray(parsed.negocios) && parsed.negocios.length > 0
          ? parsed.negocios
          : createInitialDemoNegocios(),
      miembros:
        Array.isArray(parsed.miembros) && parsed.miembros.length > 0
          ? parsed.miembros
          : createInitialDemoMiembros(),
    };
  } catch {
    return {
      plataformaConfig: { ...DEFAULT_PLATAFORMA_CONFIG },
      negocios: createInitialDemoNegocios(),
      miembros: createInitialDemoMiembros(),
    };
  }
}

export function saveDemoGovernance(data: DemoGovernanceSnapshot): void {
  try {
    window.localStorage.setItem(DEMO_GOVERNANCE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota
  }
}

// ============================================================================
// Real Firestore Governance APIs (Zero-Knowledge Super Usuario Architecture)
// ============================================================================

export function subscribePlataformaConfig(
  onData: (cfg: PlataformaConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'plataforma_config', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_PLATAFORMA_CONFIG });
        return;
      }
      onData(snap.data() as PlataformaConfig);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export async function savePlataformaConfig(
  uid: string,
  patch: Omit<PlataformaConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
): Promise<void> {
  const path = 'plataforma_config/global';
  try {
    const payload: PlataformaConfig = {
      id: 'global',
      versionMinima: sanitizeString(patch.versionMinima || KAZITA_APP_VERSION, 32),
      avisoActivo: Boolean(patch.avisoActivo),
      avisoTitulo: sanitizeString(patch.avisoTitulo || '', 120),
      avisoMensaje: sanitizeString(patch.avisoMensaje || '', 500),
      bloqueoPorActualizacion: Boolean(patch.bloqueoPorActualizacion),
      updatedBy: uid,
      updatedAtMs: Date.now(),
    };
    await setDoc(doc(db, 'plataforma_config', 'global'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeNegocios(
  onData: (negocios: Negocio[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'negocios'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as Negocio);
      list.sort((a, b) => a.nombreComercio.localeCompare(b.nombreComercio));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'negocios');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeNegocioById(
  negocioId: string,
  onData: (negocio: Negocio | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'negocios', negocioId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as Negocio);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
  );
}

export interface SaveNegocioInput {
  id?: string;
  nombreComercio: string;
  duenoPrincipalEmail: string;
  esTiendaPropiaSuperUsuario?: boolean;
  maxAdmins: number;
  maxVendedores: number;
  diasHabilitados: number;
  bloqueado: boolean;
  motivoBloqueo?: string;
  maxHorasOffline: number;
  fechaInicioMs?: number;
  fechaVencimientoMs?: number;
  adminsUtilizados?: number;
  vendedoresUtilizados?: number;
  createdAtMs?: number;
}

export async function saveNegocio(input: SaveNegocioInput): Promise<Negocio> {
  const id =
    input.id && BLUEPRINT_LIMITS.ID_PATTERN.test(input.id)
      ? input.id
      : createDocumentId('neg');
  const path = `negocios/${id}`;
  const ref = doc(db, 'negocios', id);
  const now = Date.now();
  const maxAdmins = Math.min(100, Math.max(1, Math.floor(Number(input.maxAdmins) || 1)));
  const maxVendedores = Math.min(500, Math.max(0, Math.floor(Number(input.maxVendedores) || 0)));
  const dias = Math.min(3650, Math.max(0, Math.floor(Number(input.diasHabilitados) || 0)));
  const maxHorasOffline = Math.min(720, Math.max(1, Math.floor(Number(input.maxHorasOffline) || 24)));
  const fechaInicioMs = input.fechaInicioMs || now;
  const fechaVencimientoMs = input.fechaVencimientoMs ?? fechaInicioMs + dias * DAY_MS;

  const payload: Negocio = {
    id,
    nombreComercio: sanitizeString(input.nombreComercio || 'Nuevo Comercio', 120),
    duenoPrincipalEmail: sanitizeString(
      input.duenoPrincipalEmail.trim().toLowerCase(),
      200
    ),
    ...(typeof input.esTiendaPropiaSuperUsuario === 'boolean'
      ? { esTiendaPropiaSuperUsuario: input.esTiendaPropiaSuperUsuario }
      : {}),
    maxAdmins,
    maxVendedores,
    adminsUtilizados: Math.min(maxAdmins, Math.max(0, Math.floor(input.adminsUtilizados ?? 1))),
    vendedoresUtilizados: Math.min(
      maxVendedores,
      Math.max(0, Math.floor(input.vendedoresUtilizados ?? 0))
    ),
    diasHabilitados: dias,
    fechaInicioMs,
    fechaVencimientoMs: Math.max(fechaInicioMs, fechaVencimientoMs),
    bloqueado: Boolean(input.bloqueado),
    motivoBloqueo: sanitizeString(input.motivoBloqueo || '', 240),
    maxHorasOffline,
    createdAtMs: input.createdAtMs || now,
    updatedAtMs: now,
  };

  try {
    await setDoc(ref, payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteNegocio(negocioId: string): Promise<void> {
  const path = `negocios/${negocioId}`;
  try {
    await deleteDoc(doc(db, 'negocios', negocioId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeMiembrosEquipo(
  negocioId: string,
  onData: (items: MiembroEquipo[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'miembros_equipo'), where('negocioId', '==', negocioId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as MiembroEquipo);
      list.sort((a, b) => {
        if (a.rol !== b.rol) return a.rol === 'admin' ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'miembros_equipo');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function saveMiembroEquipoWithQuota(params: {
  negocio: Negocio;
  invitedByUid: string;
  id?: string;
  email: string;
  nombre: string;
  rol: 'admin' | 'vendedor';
  activo: boolean;
  whatsapp?: string;
}): Promise<MiembroEquipo> {
  const cleanEmail = sanitizeString(params.email.trim().toLowerCase(), 200);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Ingresa un correo electrónico de Google válido.');
  }
  const cleanNombre = sanitizeString(params.nombre.trim() || cleanEmail.split('@')[0], 120);
  const cleanWhatsapp = normalizeWhatsappDigits(params.whatsapp || '');
  const now = Date.now();
  const id =
    params.id && BLUEPRINT_LIMITS.ID_PATTERN.test(params.id)
      ? params.id
      : createDocumentId('mem');

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'miembros_equipo'), where('negocioId', '==', params.negocio.id))
    );
    const currentList = existingSnap.docs.map((d) => d.data() as MiembroEquipo);
    const otherActive = currentList.filter((m) => m.id !== id && m.activo);

    // Check if primary owner already occupies 1 admin seat outside miembros_equipo
    const primaryOwnerInList = currentList.some(
      (m) => m.email.toLowerCase() === params.negocio.duenoPrincipalEmail.toLowerCase() && m.activo
    );

    let nextAdmins = otherActive.filter((m) => m.rol === 'admin').length + (primaryOwnerInList ? 0 : 1);
    let nextVendedores = otherActive.filter((m) => m.rol === 'vendedor').length;

    if (params.activo) {
      if (params.rol === 'admin') {
        const isPrimaryEmail =
          cleanEmail === params.negocio.duenoPrincipalEmail.toLowerCase() && !primaryOwnerInList;
        if (!isPrimaryEmail) nextAdmins += 1;
      } else {
        nextVendedores += 1;
      }
    }

    if (nextAdmins > params.negocio.maxAdmins) {
      throw new Error(
        `Límite alcanzado: tu negocio tiene habilitados hasta ${params.negocio.maxAdmins} administrador(es). Solicita ampliar el cupo al Super Usuario.`
      );
    }
    if (nextVendedores > params.negocio.maxVendedores) {
      throw new Error(
        `Límite alcanzado: tu negocio tiene habilitados hasta ${params.negocio.maxVendedores} vendedor(es). Solicita ampliar el cupo al Super Usuario.`
      );
    }

    const result = await runTransaction(db, async (tx) => {
      const negRef = doc(db, 'negocios', params.negocio.id);
      const memRef = doc(db, 'miembros_equipo', id);
      const [negSnap, memSnap] = await Promise.all([tx.get(negRef), tx.get(memRef)]);
      if (!negSnap.exists()) {
        throw new Error('No se encontró la licencia de tu negocio.');
      }

      const prevMem = memSnap.exists() ? (memSnap.data() as MiembroEquipo) : null;
      const payload: MiembroEquipo = {
        id,
        negocioId: params.negocio.id,
        email: prevMem ? prevMem.email : cleanEmail,
        nombre: cleanNombre,
        rol: params.rol,
        activo: params.activo,
        ...(cleanWhatsapp ? { whatsapp: cleanWhatsapp } : {}),
        ...(prevMem?.uid ? { uid: prevMem.uid } : {}),
        invitedByUid: prevMem ? prevMem.invitedByUid : params.invitedByUid,
        createdAtMs: prevMem ? prevMem.createdAtMs : now,
        updatedAtMs: now,
      };

      tx.set(memRef, payload);
      tx.update(negRef, {
        adminsUtilizados: nextAdmins,
        vendedoresUtilizados: nextVendedores,
        updatedAtMs: now,
      });

      return payload;
    });

    return result;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Límite alcanzado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `miembros_equipo/${id}`);
  }
}

export async function removeMiembroEquipo(negocio: Negocio, miembro: MiembroEquipo): Promise<void> {
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'miembros_equipo'), where('negocioId', '==', negocio.id))
    );
    const remaining = existingSnap.docs
      .map((d) => d.data() as MiembroEquipo)
      .filter((m) => m.id !== miembro.id && m.activo);

    const primaryOwnerInList = remaining.some(
      (m) => m.email.toLowerCase() === negocio.duenoPrincipalEmail.toLowerCase()
    );
    const nextAdmins = Math.min(
      negocio.maxAdmins,
      remaining.filter((m) => m.rol === 'admin').length + (primaryOwnerInList ? 0 : 1)
    );
    const nextVendedores = Math.min(
      negocio.maxVendedores,
      remaining.filter((m) => m.rol === 'vendedor').length
    );

    await runTransaction(db, async (tx) => {
      tx.delete(doc(db, 'miembros_equipo', miembro.id));
      tx.update(doc(db, 'negocios', negocio.id), {
        adminsUtilizados: nextAdmins,
        vendedoresUtilizados: nextVendedores,
        updatedAtMs: Date.now(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `miembros_equipo/${miembro.id}`);
  }
}

export interface WorkspaceResolution {
  usuario: Usuario;
  negocio: Negocio | null;
  pendingActivation: boolean;
}

export async function resolveGoogleUserWorkspace(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<WorkspaceResolution> {
  const emailNormalized = sanitizeString(
    (user.email || 'sin-correo@local.app').toLowerCase(),
    BLUEPRINT_LIMITS.EMAIL_MAX_LENGTH
  );
  const nombre = sanitizeString(
    user.displayName || emailNormalized.split('@')[0] || 'Usuario',
    BLUEPRINT_LIMITS.NOMBRE_MAX_LENGTH
  );
  const userRef = doc(db, 'usuarios', user.uid);

  if (isSuperUsuarioEmail(emailNormalized)) {
    const snap = await getDoc(userRef);
    const payload = {
      uid: user.uid,
      email: emailNormalized,
      nombre,
      rol: 'super_usuario' as UserRole,
      activo: true,
      ...(user.photoURL ? { photoURL: sanitizeString(user.photoURL, 500) } : {}),
      ...(snap.exists() ? {} : { fechaCreacion: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(userRef, payload);
    } else {
      await setDoc(userRef, payload);
    }
    return {
      usuario: {
        uid: user.uid,
        email: emailNormalized,
        nombre,
        rol: 'super_usuario',
        activo: true,
        photoURL: user.photoURL || undefined,
      },
      negocio: null,
      pendingActivation: false,
    };
  }

  // Check if user is primary owner of a business created by Super Usuario
  let matchedNegocio: Negocio | null = null;
  let matchedRole: 'admin' | 'vendedor' | null = null;
  let matchedActivo = false;
  let matchedMiembroId: string | null = null;

  const ownerNegSnap = await getDocs(
    query(collection(db, 'negocios'), where('duenoPrincipalEmail', '==', emailNormalized))
  );
  if (!ownerNegSnap.empty) {
    matchedNegocio = ownerNegSnap.docs[0].data() as Negocio;
    matchedRole = 'admin';
    matchedActivo = true;
  } else {
    // Check if user was invited by a business owner in miembros_equipo
    const memSnap = await getDocs(
      query(collection(db, 'miembros_equipo'), where('email', '==', emailNormalized))
    );
    if (!memSnap.empty) {
      const memDoc = memSnap.docs[0];
      const memData = memDoc.data() as MiembroEquipo;
      matchedMiembroId = memDoc.id;
      matchedRole = memData.rol;
      matchedActivo = memData.activo;
      if (memData.uid !== user.uid) {
        await updateDoc(doc(db, 'miembros_equipo', memDoc.id), {
          uid: user.uid,
          updatedAtMs: Date.now(),
        });
      }
      const negSnap = await getDoc(doc(db, 'negocios', memData.negocioId));
      if (negSnap.exists()) {
        matchedNegocio = negSnap.data() as Negocio;
      }
    }
  }

  const userSnap = await getDoc(userRef);
  if (matchedNegocio && matchedRole) {
    const syncFields = {
      nombre,
      rol: matchedRole,
      activo: matchedActivo,
      negocioId: matchedNegocio.id,
      ...(matchedMiembroId ? { miembroId: matchedMiembroId } : {}),
      ...(user.photoURL ? { photoURL: sanitizeString(user.photoURL, 500) } : {}),
      updatedAt: serverTimestamp(),
    };

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: emailNormalized,
        ...syncFields,
        fechaCreacion: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, syncFields);
    }

    return {
      usuario: {
        uid: user.uid,
        email: emailNormalized,
        nombre,
        rol: matchedRole,
        activo: matchedActivo,
        negocioId: matchedNegocio.id,
        miembroId: matchedMiembroId || undefined,
        photoURL: user.photoURL || undefined,
      },
      negocio: matchedNegocio,
      pendingActivation: !matchedActivo,
    };
  }

  // User not yet enabled by Super Usuario or Owner
  if (!userSnap.exists()) {
    await setDoc(userRef, {
      uid: user.uid,
      email: emailNormalized,
      nombre,
      rol: 'vendedor',
      activo: false,
      ...(user.photoURL ? { photoURL: sanitizeString(user.photoURL, 500) } : {}),
      fechaCreacion: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const fallbackData = userSnap.exists() ? (userSnap.data() as Usuario) : null;
  let fallbackNegocio: Negocio | null = null;
  if (fallbackData?.negocioId) {
    const negSnap = await getDoc(doc(db, 'negocios', fallbackData.negocioId));
    if (negSnap.exists()) fallbackNegocio = negSnap.data() as Negocio;
  }

  return {
    usuario: fallbackData || {
      uid: user.uid,
      email: emailNormalized,
      nombre,
      rol: 'vendedor',
      activo: false,
      photoURL: user.photoURL || undefined,
    },
    negocio: fallbackNegocio,
    pendingActivation: !(fallbackData?.activo && fallbackNegocio),
  };
}
