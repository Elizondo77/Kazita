import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onRequest } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';

initializeApp();

const DATABASE_ID = 'ai-studio-b51a5e9c-097f-45db-80cd-4f9058900593';
const db = getFirestore(DATABASE_ID);
const messaging = getMessaging();

interface EncargoNotifInput {
  encargoId: string;
  negocioId?: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  totalEncargo: number;
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono: string;
  vendedorId: string;
  vendedorNombre: string;
  vendedorEmail?: string;
  duenoEmail?: string;
  origen: 'catalogo' | 'manual';
  notifId?: string;
}

async function resolveOwnerAndSellerTokens(input: EncargoNotifInput): Promise<{
  tokens: string[];
  duenoEmail: string;
  vendedorEmail: string;
}> {
  const tokenSet = new Set<string>();
  let duenoEmail = (input.duenoEmail || '').trim().toLowerCase();
  let vendedorEmail = (input.vendedorEmail || '').trim().toLowerCase();

  if (input.negocioId && !duenoEmail) {
    const negSnap = await db.collection('negocios').doc(input.negocioId).get();
    if (negSnap.exists) {
      duenoEmail = String(negSnap.data()?.duenoPrincipalEmail || '').trim().toLowerCase();
    }
  }

  if (!vendedorEmail && input.vendedorId) {
    const vendSnap = await db.collection('vendedores').doc(input.vendedorId).get();
    if (vendSnap.exists) {
      vendedorEmail = String(vendSnap.data()?.email || '').trim().toLowerCase();
    }
  }

  const tokensQuery = input.negocioId
    ? await db.collection('fcm_tokens').where('negocioId', '==', input.negocioId).get()
    : await db.collection('fcm_tokens').limit(100).get();

  tokensQuery.forEach((docSnap) => {
    const data = docSnap.data();
    const token = typeof data.token === 'string' ? data.token.trim() : '';
    if (!token || token.startsWith('web_local_')) return;

    const docRole = String(data.rol || '');
    const docEmail = String(data.email || '').trim().toLowerCase();
    const docUid = String(data.uid || '');
    const docVendedorId = String(data.vendedorId || '');

    const isOwnerTarget =
      docRole === 'admin' || (Boolean(duenoEmail) && docEmail === duenoEmail);
    const isSpecificSellerTarget =
      (Boolean(input.vendedorId) &&
        (docVendedorId === input.vendedorId || docUid === input.vendedorId)) ||
      (Boolean(vendedorEmail) && docEmail === vendedorEmail);

    if (isOwnerTarget || isSpecificSellerTarget) {
      tokenSet.add(token);
    }
  });

  return {
    tokens: Array.from(tokenSet),
    duenoEmail,
    vendedorEmail,
  };
}

async function dispatchFcmForEncargo(input: EncargoNotifInput): Promise<{
  successCount: number;
  failureCount: number;
  tokensTargeted: number;
  notifId: string;
}> {
  const { tokens, duenoEmail, vendedorEmail } = await resolveOwnerAndSellerTokens(input);
  const title = `Nuevo encargo: ${input.cantidad}x ${input.productoNombre}`;
  const body = `Cliente ${input.clienteNombre} (${input.clienteTelefono}) · Vendedor: ${input.vendedorNombre}`;
  const notifId = input.notifId || `notif_${input.encargoId}`;

  let successCount = 0;
  let failureCount = 0;

  if (tokens.length > 0) {
    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: {
        title,
        body,
      },
      data: {
        tipo: 'nuevo_encargo',
        encargoId: input.encargoId,
        negocioId: input.negocioId || '',
        productoId: input.productoId,
        clienteId: input.clienteId || '',
        clienteNombre: input.clienteNombre,
        vendedorId: input.vendedorId,
        vendedorNombre: input.vendedorNombre,
        origen: input.origen,
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'kazita_encargos_channel',
          sound: 'default',
        },
      },
      webpush: {
        headers: {
          Urgency: 'high',
        },
        notification: {
          title,
          body,
          icon: '/assets/aistudio/1795956175874_7ce237a6.jpg',
        },
      },
    });
    successCount = response.successCount;
    failureCount = response.failureCount;
  }

  await db
    .collection('notificaciones_encargo')
    .doc(notifId)
    .set(
      {
        id: notifId,
        ...(input.negocioId ? { negocioId: input.negocioId } : {}),
        encargoId: input.encargoId,
        productoId: input.productoId,
        productoNombre: input.productoNombre.slice(0, 120),
        cantidad: Math.max(1, Math.min(100, Math.floor(input.cantidad || 1))),
        totalEncargo: Number(input.totalEncargo || 0),
        ...(input.clienteId ? { clienteId: input.clienteId } : {}),
        clienteNombre: input.clienteNombre.slice(0, 120),
        clienteTelefono: input.clienteTelefono.slice(0, 30),
        vendedorId: input.vendedorId,
        vendedorNombre: input.vendedorNombre.slice(0, 120),
        ...(vendedorEmail ? { vendedorEmail } : {}),
        ...(duenoEmail ? { duenoEmail } : {}),
        titulo: title.slice(0, 140),
        cuerpo: body.slice(0, 500),
        origen: input.origen,
        canalEnvio: 'cloud_function_fcm',
        tokensDestinoCount: tokens.length,
        leida: false,
        createdAtMs: Date.now(),
      },
      { merge: true }
    );

  return {
    successCount,
    failureCount,
    tokensTargeted: tokens.length,
    notifId,
  };
}

/**
 * Cloud Function HTTP invocable directamente por `enviarNotificacionEncargo`
 * para enviar notificación FCM al dueño y al vendedor específico del encargo.
 */
export const enviarNotificacionEncargo = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método no permitido. Usa POST.' });
    return;
  }

  try {
    const body = (req.body || {}) as Partial<EncargoNotifInput>;
    if (!body.encargoId || !body.productoId || !body.clienteNombre || !body.vendedorId) {
      res.status(400).json({ error: 'Faltan campos obligatorios del encargo.' });
      return;
    }

    const result = await dispatchFcmForEncargo({
      encargoId: String(body.encargoId),
      negocioId: body.negocioId ? String(body.negocioId) : undefined,
      productoId: String(body.productoId),
      productoNombre: String(body.productoNombre || 'Producto por encargo'),
      cantidad: Number(body.cantidad || 1),
      totalEncargo: Number(body.totalEncargo || 0),
      clienteId: body.clienteId ? String(body.clienteId) : undefined,
      clienteNombre: String(body.clienteNombre),
      clienteTelefono: String(body.clienteTelefono || 'Sin teléfono'),
      vendedorId: String(body.vendedorId),
      vendedorNombre: String(body.vendedorNombre || 'Vendedor'),
      vendedorEmail: body.vendedorEmail ? String(body.vendedorEmail) : undefined,
      duenoEmail: body.duenoEmail ? String(body.duenoEmail) : undefined,
      origen: body.origen === 'catalogo' ? 'catalogo' : 'manual',
      notifId: body.notifId ? String(body.notifId) : undefined,
    });

    res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('Error en enviarNotificacionEncargo:', err);
    res.status(500).json({ error: 'No se pudo despachar la notificación FCM.' });
  }
});

/**
 * Trigger automático en segundo plano cada vez que se crea un documento en /encargos/{encargoId}.
 */
export const onEncargoCreatedNotify = onDocumentCreated(
  {
    document: 'encargos/{encargoId}',
    database: DATABASE_ID,
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    await dispatchFcmForEncargo({
      encargoId: String(data.id || event.params.encargoId),
      negocioId: data.negocioId ? String(data.negocioId) : undefined,
      productoId: String(data.productoId || ''),
      productoNombre: String(data.productoNombre || 'Producto por encargo'),
      cantidad: Number(data.cantidad || 1),
      totalEncargo: Number(data.totalEncargo || 0),
      clienteId: data.clienteId ? String(data.clienteId) : undefined,
      clienteNombre: String(data.clienteNombre || 'Cliente'),
      clienteTelefono: String(data.clienteTelefono || 'Sin teléfono'),
      vendedorId: String(data.vendedorId || ''),
      vendedorNombre: String(data.vendedorNombre || 'Vendedor'),
      origen: data.origen === 'catalogo' ? 'catalogo' : 'manual',
    });
  }
);
