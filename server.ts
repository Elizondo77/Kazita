import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

// Server-side Admin PIN state (scrypt hash when claimed in preview; process.env.ADMIN_PIN always takes precedence)
let claimedPinRecord: { salt: string; hashHex: string } | null = null;
const pinAttempts = new Map<string, { count: number; resetAt: number }>();

function hashPin(pin: string, salt: string): Buffer {
  return crypto.scryptSync(pin, salt, 32);
}

function getEnvPin(): string {
  return (process.env.ADMIN_PIN || '').trim();
}

function verifyPinValue(candidatePin: string): boolean {
  const envPin = getEnvPin();
  if (envPin.length > 0) {
    const a = crypto.createHash('sha256').update(candidatePin).digest();
    const b = crypto.createHash('sha256').update(envPin).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (!claimedPinRecord) return false;
  const candidateHash = hashPin(candidatePin, claimedPinRecord.salt);
  const storedHash = Buffer.from(claimedPinRecord.hashHex, 'hex');
  return candidateHash.length === storedHash.length && crypto.timingSafeEqual(candidateHash, storedHash);
}

async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Falta token de autenticación.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token vacío.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'El correo del usuario no está verificado.' });
      return;
    }
    req.authUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Sesión de Firebase inválida o expirada.' });
  }
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // =========================================================================
  // Admin PIN Routes (protects costoCompra & exact stock fields)
  // =========================================================================
  app.get('/api/admin-pin/status', requireVerifiedAuth, (_req, res) => {
    const envPin = getEnvPin();
    if (envPin.length > 0) {
      res.json({ configured: true, source: 'env' });
      return;
    }
    if (claimedPinRecord) {
      res.json({ configured: true, source: 'claimed' });
      return;
    }
    res.json({ configured: false, source: 'unset' });
  });

  app.post('/api/admin-pin/setup', requireVerifiedAuth, (req: AuthenticatedRequest, res) => {
    if (getEnvPin().length > 0 || claimedPinRecord) {
      res.status(409).json({ error: 'El PIN de administrador ya está configurado.' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^[0-9a-zA-Z]{4,12}$/.test(pin)) {
      res.status(400).json({ error: 'El PIN debe tener entre 4 y 12 caracteres alfanuméricos.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPin(pin, salt).toString('hex');
    claimedPinRecord = { salt, hashHex };
    res.json({ configured: true, source: 'claimed' });
  });

  app.post('/api/admin-pin/verify', requireVerifiedAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.authUser?.uid || 'anon';
    const now = Date.now();
    const record = pinAttempts.get(uid);
    if (record && now < record.resetAt && record.count >= 5) {
      res.status(429).json({
        error: 'Demasiados intentos fallidos. Espera 60 segundos antes de volver a intentar.',
      });
      return;
    }

    if (getEnvPin().length === 0 && !claimedPinRecord) {
      res.status(400).json({ error: 'El PIN aún no ha sido configurado.' });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: 'Ingresa el PIN de administrador.' });
      return;
    }

    if (verifyPinValue(pin)) {
      pinAttempts.delete(uid);
      res.json({ verified: true });
      return;
    }

    const current = record && now < record.resetAt ? record : { count: 0, resetAt: now + 60_000 };
    current.count += 1;
    pinAttempts.set(uid, current);
    res.status(403).json({ error: 'PIN incorrecto.' });
  });

  app.post('/api/admin-pin/change', requireVerifiedAuth, (req: AuthenticatedRequest, res) => {
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    if (!/^[0-9a-zA-Z]{4,12}$/.test(newPin)) {
      res.status(400).json({ error: 'El nuevo PIN debe tener entre 4 y 12 caracteres alfanuméricos.' });
      return;
    }
    if ((getEnvPin().length > 0 || claimedPinRecord) && !verifyPinValue(currentPin)) {
      res.status(403).json({ error: 'El PIN actual es incorrecto.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hashHex = hashPin(newPin, salt).toString('hex');
    claimedPinRecord = { salt, hashHex };
    res.json({ configured: true, source: 'claimed' });
  });

  // =========================================================================
  // Gemini Vision & Text Generation Routes
  // =========================================================================
  app.post('/api/gemini/detect-colors', requireVerifiedAuth, async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY no está configurada en Secrets.',
      });
      return;
    }

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';

    if (!imageBase64 || imageBase64.length > 8_000_000 || !ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Imagen inválida o formato no compatible (JPG, PNG, WEBP).' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: 'Identifica entre 2 y 4 colores dominantes del producto principal en esta fotografía. Responde con nombres cortos y naturales en español con inicial mayúscula (por ejemplo: "Blanco Marfil", "Gris Pizarra", "Negro Mate", "Azul Marino"). Ignora el fondo si es neutro.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              colores: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Lista de 2 a 4 colores dominantes del producto en español.',
              },
            },
            required: ['colores'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"colores":[]}').trim()) as {
        colores?: unknown[];
      };
      const colores = Array.isArray(parsed.colores)
        ? parsed.colores
            .filter((c): c is string => typeof c === 'string')
            .map((c) => c.trim().slice(0, 50))
            .filter(Boolean)
            .slice(0, 6)
        : [];

      res.json({ colores });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al analizar colores con Gemini.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/gemini/generate-description', requireVerifiedAuth, async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY no está configurada en Secrets.',
      });
      return;
    }

    const nombre = typeof req.body?.nombre === 'string' ? req.body.nombre.trim().slice(0, 120) : '';
    const categoria =
      typeof req.body?.categoria === 'string' ? req.body.categoria.trim().slice(0, 80) : 'General';
    const colores = Array.isArray(req.body?.colores)
      ? req.body.colores.filter((c: unknown): c is string => typeof c === 'string').slice(0, 10)
      : [];
    const precioVenta = Number(req.body?.precioVenta) || 0;
    const notas = typeof req.body?.notas === 'string' ? req.body.notas.trim().slice(0, 300) : '';
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';

    if (!nombre) {
      res.status(400).json({ error: 'Ingresa el nombre del producto antes de generar la descripción.' });
      return;
    }

    const promptText = [
      'Redacta una descripción comercial atractiva, clara y persuasiva en español para este producto de tienda.',
      `Nombre: ${nombre}`,
      `Categoría: ${categoria}`,
      colores.length > 0 ? `Colores: ${colores.join(', ')}` : '',
      precioVenta > 0 ? `Precio de venta: $${precioVenta.toFixed(2)} USD` : '',
      notas ? `Notas adicionales: ${notas}` : '',
      'Extensión: 2 a 3 oraciones concisas (máximo 380 caracteres), tono profesional y cercano, sin usar markdown, asteriscos ni comillas.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && imageBase64.length <= 8_000_000 && ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
      });

      const descripcion = (response.text ?? '').trim().slice(0, 2000);
      if (!descripcion) {
        res.status(502).json({ error: 'Gemini no devolvió contenido para la descripción.' });
        return;
      }
      res.json({ descripcion });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al generar descripción con Gemini.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/gemini/generate-whatsapp-post', requireVerifiedAuth, async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY no está configurada en Secrets.',
      });
      return;
    }

    const formato =
      typeof req.body?.formato === 'string' ? req.body.formato.trim().slice(0, 40) : 'destacado';
    const vendedorNombre =
      typeof req.body?.vendedorNombre === 'string'
        ? req.body.vendedorNombre.trim().slice(0, 120)
        : 'Asesor';
    const notaExtra =
      typeof req.body?.notaExtra === 'string' ? req.body.notaExtra.trim().slice(0, 400) : '';

    interface RawProductInput {
      nombre?: unknown;
      categoria?: unknown;
      precioVenta?: unknown;
      descripcion?: unknown;
      colores?: unknown;
      stock?: unknown;
    }

    const rawProductos: RawProductInput[] = Array.isArray(req.body?.productos)
      ? req.body.productos.slice(0, 12)
      : [];

    const productos = rawProductos
      .map((p) => ({
        nombre: typeof p.nombre === 'string' ? p.nombre.trim().slice(0, 120) : '',
        categoria: typeof p.categoria === 'string' ? p.categoria.trim().slice(0, 80) : 'General',
        precioVenta: Number(p.precioVenta) || 0,
        descripcion: typeof p.descripcion === 'string' ? p.descripcion.trim().slice(0, 400) : '',
        colores: Array.isArray(p.colores)
          ? p.colores.filter((c): c is string => typeof c === 'string').slice(0, 6)
          : [],
        stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
      }))
      .filter((p) => p.nombre.length > 0);

    if (productos.length === 0) {
      res.status(400).json({ error: 'Selecciona al menos un producto para generar la publicación.' });
      return;
    }

    const formatLabel =
      formato === 'oferta'
        ? 'Oferta flash / urgencia'
        : formato === 'catalogo' || productos.length > 1
          ? 'Catálogo / combo multi-producto'
          : 'Producto destacado con gancho comercial';

    const productsText = productos
      .map((p, i) => {
        const parts = [
          `${i + 1}. ${p.nombre} (${p.categoria})`,
          `Precio: $${p.precioVenta.toFixed(2)} USD`,
          p.colores.length > 0 ? `Colores: ${p.colores.join(', ')}` : '',
          p.descripcion ? `Detalle: ${p.descripcion}` : '',
          p.stock > 0 && p.stock <= 5 ? `Disponibilidad: Últimas ${p.stock} unidades` : '',
        ].filter(Boolean);
        return parts.join(' | ');
      })
      .join('\n');

    const promptText = [
      `Genera una publicación lista para copiar y pegar en WhatsApp (chats o Estados) en español.`,
      `Estilo solicitado: ${formatLabel}.`,
      `Nombre del vendedor / tienda: ${vendedorNombre}.`,
      notaExtra ? `Indicaciones / llamado a la acción deseado: ${notaExtra}` : '',
      '',
      'Productos seleccionados:',
      productsText,
      '',
      'Reglas de formato:',
      '- Usa formato nativo de WhatsApp (*negritas* con un solo asterisco, saltos de línea limpios, viñetas claras). NO uses sintaxis Markdown de doble asterisco ** ni encabezados #.',
      '- Incluye emojis atractivos con moderación y buen gusto.',
      '- Muestra claramente el precio de cada producto y una descripción corta persuasiva.',
      '- Termina con un llamado a la acción directo y cercano mencionando al asesor/vendedor.',
      '- Devuelve únicamente el texto final de la publicación listo para WhatsApp, sin explicaciones previas.',
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction:
            'Eres un especialista en comercio conversacional para WhatsApp. Redactas mensajes claros, escaneables, persuasivos y naturales en español latinoamericano.',
        },
      });

      const texto = (response.text ?? '').trim();
      if (!texto) {
        res.status(502).json({ error: 'Gemini no devolvió texto para la publicación.' });
        return;
      }
      res.json({ texto });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al generar publicación de WhatsApp con Gemini.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/image-proxy', requireVerifiedAuth, async (req, res) => {
    const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 1500) {
      res.status(400).json({ error: 'URL de imagen inválida.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'URL mal formada.' });
      return;
    }

    if (parsed.protocol !== 'https:') {
      res.status(400).json({ error: 'Solo se permiten URLs HTTPS externas.' });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    const isBlockedHost =
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      net.isIP(host) !== 0;

    if (isBlockedHost) {
      res.status(403).json({ error: 'Host no permitido para proxy de imagen.' });
      return;
    }

    try {
      const upstream = await fetch(parsed.toString(), {
        signal: AbortSignal.timeout(10_000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'No se pudo descargar la imagen remota.' });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      if (!contentType.startsWith('image/')) {
        res.status(400).json({ error: 'El recurso remoto no es una imagen válida.' });
        return;
      }
      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'La imagen supera el límite de 10 MB.' });
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'Error al obtener la imagen para compartir o crear collage.' });
    }
  });

  const httpServer = http.createServer(app);

  // =========================================================================
  // Vite Dev Middleware or Production Static Bundle
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });

    if (!enableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
