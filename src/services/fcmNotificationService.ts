import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { app, auth, db } from '../firebase';
import type { Encargo, NotificacionEncargo, UserRole } from '../types';

export interface EnviarNotificacionEncargoParams {
  encargo: Encargo;
  negocioId?: string;
  duenoEmail?: string;
  vendedorEmail?: string;
  storeName?: string;
}

export interface EnviarNotificacionEncargoResult {
  notifId: string;
  canalEnvio: 'cloud_function_fcm' | 'cliente_fcm_firestore';
  tokensDestinoCount: number;
  cloudFunctionInvoked: boolean;
}

const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim() || '';
const CLOUD_FUNCTION_URL =
  (import.meta.env.VITE_FCM_ENVIAR_NOTIFICACION_URL as string | undefined)?.trim() || '';

function sanitizeId(raw: string, maxLen = 128): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return clean || `id_${Date.now().toString(36)}`;
}

async function showBrowserPushNotification(
  title: string,
  body: string,
  data: Record<string, string>
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/assets/aistudio/1795956175874_7ce237a6.jpg',
          badge: '/assets/aistudio/1795956175874_7ce237a6.jpg',
          tag: data.encargoId ? `encargo_${data.encargoId}` : 'kazita_encargo',
          data,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: '/assets/aistudio/1795956175874_7ce237a6.jpg',
      tag: data.encargoId ? `encargo_${data.encargoId}` : 'kazita_encargo',
    });
  } catch {
    // ignore notification API errors inside restricted iframes
  }
}

export async function registrarDispositivoFcm(params: {
  uid: string;
  email: string;
  rol: UserRole;
  negocioId?: string;
  vendedorId?: string;
  interactive?: boolean;
  onForegroundMessage?: (payload: { title: string; body: string; data?: Record<string, string> }) => void;
}): Promise<{
  status: 'granted' | 'denied' | 'default' | 'unsupported';
  token?: string;
  unsubscribeForeground?: () => void;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { status: 'unsupported' };
  }

  let permission = Notification.permission;
  if (permission === 'default' && params.interactive) {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return { status: permission };
  }

  let swRegistration: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    } catch {
      swRegistration = undefined;
    }
  }

  let fcmToken = `web_local_${sanitizeId(params.uid, 64)}_${Date.now().toString(36)}`;
  let unsubscribeForeground: (() => void) | undefined;

  try {
    const supported = await isSupported();
    if (supported) {
      const messaging = getMessaging(app);
      if (VAPID_KEY) {
        const realToken = await getToken(messaging, {
          vapidKey: VAPID_KEY,
          serviceWorkerRegistration: swRegistration,
        });
        if (realToken && realToken.length >= 10) {
          fcmToken = realToken;
        }
      }
      unsubscribeForeground = onMessage(messaging, (payload: MessagePayload) => {
        const title = payload.notification?.title || payload.data?.titulo || 'Nuevo encargo en Kazita';
        const body =
          payload.notification?.body ||
          payload.data?.cuerpo ||
          'Se registró un nuevo encargo para tu comercio.';
        params.onForegroundMessage?.({
          title,
          body,
          data: payload.data,
        });
      });
    }
  } catch {
    // Keep deterministic fallback registration so Firestore routing & SW alerts work
  }

  if (auth.currentUser?.uid === params.uid) {
    const tokenDocId = sanitizeId(`${params.uid}_web`, 160);
    await setDoc(
      doc(db, 'fcm_tokens', tokenDocId),
      {
        id: tokenDocId,
        uid: params.uid,
        email: params.email.trim().toLowerCase().slice(0, 200),
        rol: params.rol,
        ...(params.negocioId ? { negocioId: sanitizeId(params.negocioId, 128) } : {}),
        ...(params.vendedorId ? { vendedorId: sanitizeId(params.vendedorId, 128) } : {}),
        token: fcmToken.slice(0, 512),
        plataforma: 'web',
        updatedAtMs: Date.now(),
      },
      { merge: true }
    );
  }

  return {
    status: 'granted',
    token: fcmToken,
    unsubscribeForeground,
  };
}

/**
 * Función utilitaria `enviarNotificacionEncargo`:
 * Invoca la Cloud Function FCM (`VITE_FCM_ENVIAR_NOTIFICACION_URL`) si está configurada,
 * o ejecuta la lógica equivalente en el cliente resolviendo los tokens FCM del Dueño y del
 * Vendedor específico en `/fcm_tokens` y registrando el evento en `/notificaciones_encargo`.
 */
export async function enviarNotificacionEncargo(
  params: EnviarNotificacionEncargoParams
): Promise<EnviarNotificacionEncargoResult> {
  const { encargo } = params;
  const negocioId = params.negocioId || encargo.negocioId || '';
  const notifId = sanitizeId(`notif_${encargo.id}`, 128);
  const storeLabel = params.storeName ? ` (${params.storeName})` : '';
  const titulo = `Nuevo encargo${storeLabel}: ${encargo.cantidad}x ${encargo.productoNombre}`.slice(
    0,
    140
  );
  const cuerpo = `Cliente ${encargo.clienteNombre} (${encargo.clienteTelefono}) · Vendedor: ${encargo.vendedorNombre}`.slice(
    0,
    500
  );

  // 1. Try Cloud Function HTTPS endpoint if configured
  if (CLOUD_FUNCTION_URL) {
    try {
      const response = await fetch(CLOUD_FUNCTION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          encargoId: encargo.id,
          negocioId: negocioId || undefined,
          productoId: encargo.productoId,
          productoNombre: encargo.productoNombre,
          cantidad: encargo.cantidad,
          totalEncargo: encargo.totalEncargo,
          clienteId: encargo.clienteId || undefined,
          clienteNombre: encargo.clienteNombre,
          clienteTelefono: encargo.clienteTelefono,
          vendedorId: encargo.vendedorId,
          vendedorNombre: encargo.vendedorNombre,
          vendedorEmail: params.vendedorEmail,
          duenoEmail: params.duenoEmail,
          origen: encargo.origen,
          notifId,
        }),
      });
      if (response.ok) {
        const json = (await response.json()) as {
          tokensTargeted?: number;
          notifId?: string;
        };
        return {
          notifId: json.notifId || notifId,
          canalEnvio: 'cloud_function_fcm',
          tokensDestinoCount: Number(json.tokensTargeted || 0),
          cloudFunctionInvoked: true,
        };
      }
    } catch {
      // Fallback transparently to client-equivalent FCM + Firestore dispatch
    }
  }

  // 2. Client-equivalent FCM routing: resolve Owner + Specific Seller device tokens
  let tokensDestinoCount = 0;
  const duenoEmailNorm = (params.duenoEmail || '').trim().toLowerCase();
  const vendedorEmailNorm = (params.vendedorEmail || '').trim().toLowerCase();

  if (auth.currentUser && negocioId) {
    try {
      const snap = await getDocs(
        query(collection(db, 'fcm_tokens'), where('negocioId', '==', negocioId))
      );
      const matchedTokens = new Set<string>();
      snap.forEach((d) => {
        const data = d.data() as {
          token?: string;
          rol?: string;
          email?: string;
          uid?: string;
          vendedorId?: string;
        };
        const isOwner =
          data.rol === 'admin' ||
          (Boolean(duenoEmailNorm) && (data.email || '').toLowerCase() === duenoEmailNorm);
        const isTargetSeller =
          data.vendedorId === encargo.vendedorId ||
          data.uid === encargo.vendedorId ||
          (Boolean(vendedorEmailNorm) && (data.email || '').toLowerCase() === vendedorEmailNorm);
        if ((isOwner || isTargetSeller) && data.token) {
          matchedTokens.add(data.token);
        }
      });
      tokensDestinoCount = matchedTokens.size;
    } catch {
      tokensDestinoCount = 0;
    }
  }

  // 3. Persist notification event in Firestore so background Cloud Function trigger & live Owner/Seller listeners react
  const notifDoc: NotificacionEncargo = {
    id: notifId,
    ...(negocioId ? { negocioId } : {}),
    encargoId: sanitizeId(encargo.id, 128),
    productoId: sanitizeId(encargo.productoId, 128),
    productoNombre: encargo.productoNombre.slice(0, 120),
    cantidad: Math.max(1, Math.min(100, Math.floor(encargo.cantidad || 1))),
    totalEncargo: Number(encargo.totalEncargo || 0),
    ...(encargo.clienteId ? { clienteId: sanitizeId(encargo.clienteId, 128) } : {}),
    clienteNombre: encargo.clienteNombre.slice(0, 120),
    clienteTelefono: encargo.clienteTelefono.slice(0, 30),
    vendedorId: sanitizeId(encargo.vendedorId, 128),
    vendedorNombre: encargo.vendedorNombre.slice(0, 120),
    ...(vendedorEmailNorm ? { vendedorEmail: vendedorEmailNorm.slice(0, 200) } : {}),
    ...(duenoEmailNorm ? { duenoEmail: duenoEmailNorm.slice(0, 200) } : {}),
    titulo,
    cuerpo,
    origen: encargo.origen,
    canalEnvio: 'cliente_fcm_firestore',
    tokensDestinoCount,
    leida: false,
    createdAtMs: Date.now(),
  };

  try {
    await setDoc(doc(db, 'notificaciones_encargo', notifId), notifDoc);
  } catch {
    // Allow local demo or offline operation without interrupting encargo creation
  }

  await showBrowserPushNotification(titulo, cuerpo, {
    encargoId: encargo.id,
    vendedorId: encargo.vendedorId,
    clienteNombre: encargo.clienteNombre,
  });

  return {
    notifId,
    canalEnvio: 'cliente_fcm_firestore',
    tokensDestinoCount,
    cloudFunctionInvoked: false,
  };
}

export function subscribeNotificacionesEncargo(params: {
  negocioId: string;
  isOwner: boolean;
  userUid: string;
  userEmail: string;
  onNotificacion: (notif: NotificacionEncargo) => void;
}): Unsubscribe {
  const emailNorm = params.userEmail.trim().toLowerCase();
  const q = query(
    collection(db, 'notificaciones_encargo'),
    where('negocioId', '==', params.negocioId),
    orderBy('createdAtMs', 'desc'),
    limit(15)
  );

  const seenIds = new Set<string>();
  let initialized = false;

  return onSnapshot(
    q,
    (snap) => {
      if (!initialized) {
        snap.docs.forEach((d) => seenIds.add(d.id));
        initialized = true;
        return;
      }

      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const notif = change.doc.data() as NotificacionEncargo;
        if (seenIds.has(notif.id) || notif.leida) return;
        seenIds.add(notif.id);

        const isAssignedSeller =
          notif.vendedorId === params.userUid ||
          (Boolean(notif.vendedorEmail) && notif.vendedorEmail?.toLowerCase() === emailNorm);

        if (params.isOwner || isAssignedSeller) {
          params.onNotificacion(notif);
          void showBrowserPushNotification(notif.titulo, notif.cuerpo, {
            encargoId: notif.encargoId,
            vendedorId: notif.vendedorId,
            clienteNombre: notif.clienteNombre,
          });
        }
      });
    },
    () => {
      // Ignore permission/offline subscription noise
    }
  );
}

export async function marcarNotificacionEncargoLeida(notifId: string): Promise<void> {
  if (!auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'notificaciones_encargo', notifId), {
      leida: true,
    });
  } catch {
    // ignore non-critical update errors
  }
}
