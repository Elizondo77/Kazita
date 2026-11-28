import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../firebase';

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para ejecutar esta acción.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fileToResizedBase64(
  file: File,
  maxDimension = 1024
): Promise<{ imageBase64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen en canvas.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, 0.85);
        const commaIdx = dataUrl.indexOf(',');
        resolve({
          imageBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
          mimeType: outputMime,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadProductPhotoToStorage(
  file: File,
  productIdHint: string
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Solo se permiten archivos de imagen.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('La imagen excede el tamaño máximo permitido de 8 MB.');
  }
  const safeFolder = productIdHint.replace(/[^a-zA-Z0-9_\-]/g, '_') || 'catalogo';
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, '_');
  const storageRef = ref(storage, `productos/${safeFolder}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

export async function detectColorsWithGemini(
  imageBase64: string,
  mimeType: string
): Promise<string[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gemini/detect-colors', {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  const data = (await res.json()) as { colores?: string[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Error al detectar colores con Gemini Vision.');
  }
  return data.colores || [];
}

export async function generateDescriptionWithGemini(payload: {
  nombre: string;
  categoria: string;
  colores: string[];
  precioVenta: number;
  notas?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gemini/generate-description', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { descripcion?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Error al generar descripción con Gemini.');
  }
  return data.descripcion || '';
}

export interface WhatsappPostProductInput {
  nombre: string;
  categoria: string;
  precioVenta: number;
  descripcion: string;
  colores: string[];
  stock: number;
}

export async function generateWhatsappPostWithGemini(payload: {
  productos: WhatsappPostProductInput[];
  formato: 'destacado' | 'catalogo' | 'oferta';
  vendedorNombre: string;
  notaExtra?: string;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/gemini/generate-whatsapp-post', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { texto?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Error al generar publicación de WhatsApp con Gemini.');
  }
  return data.texto || '';
}

export async function fetchProductImageBlob(url: string): Promise<Blob> {
  const trimmed = url.trim();
  if (!trimmed) {
    throw new Error('URL de imagen vacía.');
  }
  // Same-origin assets (e.g. /src/assets/images/...) can be fetched directly
  if (trimmed.startsWith('/') || trimmed.startsWith(window.location.origin)) {
    const res = await fetch(trimmed);
    if (!res.ok) {
      throw new Error('No se pudo cargar la imagen local del producto.');
    }
    return res.blob();
  }

  // External HTTPS URLs (e.g. Firebase Storage) are fetched via authenticated proxy to avoid Canvas CORS taint
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/image-proxy?url=${encodeURIComponent(trimmed)}`, { headers });
  if (!res.ok) {
    throw new Error('No se pudo cargar la imagen externa del producto.');
  }
  return res.blob();
}

export {
  changeAdminPin,
  getAdminPinStatus,
  setupAdminPin,
  verifyAdminPin,
  type AdminPinStatus,
} from './adminPinService';
