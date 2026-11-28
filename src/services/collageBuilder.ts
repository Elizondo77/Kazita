import type { Producto } from '../types';
import { fetchProductImageBlob } from './aiAndStorageService';

export type CollageAspect = 'cuadrado' | 'historia';
export type CollageTheme = 'claro' | 'oscuro' | 'verde';

export interface CollageOptions {
  productos: Producto[];
  aspect: CollageAspect;
  theme: CollageTheme;
  titulo: string;
  subtitulo: string;
  vendedorNombre: string;
  mostrarPrecios: boolean;
  mostrarColores: boolean;
}

interface ThemePalette {
  bg: string;
  cardBg: string;
  cardBorder: string;
  headerText: string;
  mutedText: string;
  accentBg: string;
  accentText: string;
  footerBg: string;
  footerBorder: string;
  placeholderBg: string;
}

const THEMES: Record<CollageTheme, ThemePalette> = {
  claro: {
    bg: '#F8FAFC',
    cardBg: '#FFFFFF',
    cardBorder: '#E2E8F0',
    headerText: '#0F172A',
    mutedText: '#475569',
    accentBg: '#047857',
    accentText: '#FFFFFF',
    footerBg: '#FFFFFF',
    footerBorder: '#E2E8F0',
    placeholderBg: '#E2E8F0',
  },
  oscuro: {
    bg: '#0F172A',
    cardBg: '#1E293B',
    cardBorder: '#334155',
    headerText: '#F8FAFC',
    mutedText: '#94A3B8',
    accentBg: '#10B981',
    accentText: '#022C22',
    footerBg: '#1E293B',
    footerBorder: '#334155',
    placeholderBg: '#334155',
  },
  verde: {
    bg: '#ECFDF5',
    cardBg: '#FFFFFF',
    cardBorder: '#A7F3D0',
    headerText: '#064E3B',
    mutedText: '#047857',
    accentBg: '#065F46',
    accentText: '#FFFFFF',
    footerBg: '#064E3B',
    footerBorder: '#065F46',
    placeholderBg: '#D1FAE5',
  },
};

function formatPrice(val: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(val);
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawTruncatedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  let output = text;
  if (ctx.measureText(output).width <= maxWidth) {
    ctx.fillText(output, x, y);
    return;
  }
  while (output.length > 1 && ctx.measureText(output + '…').width > maxWidth) {
    output = output.slice(0, -1);
  }
  ctx.fillText(output + '…', x, y);
}

interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function computeGridRects(
  count: number,
  areaX: number,
  areaY: number,
  areaW: number,
  areaH: number,
  aspect: CollageAspect,
  gap: number
): TileRect[] {
  if (count <= 1) {
    return [{ x: areaX, y: areaY, w: areaW, h: areaH }];
  }

  if (count === 2) {
    if (aspect === 'historia') {
      const h = (areaH - gap) / 2;
      return [
        { x: areaX, y: areaY, w: areaW, h },
        { x: areaX, y: areaY + h + gap, w: areaW, h },
      ];
    }
    const w = (areaW - gap) / 2;
    return [
      { x: areaX, y: areaY, w, h: areaH },
      { x: areaX + w + gap, y: areaY, w, h: areaH },
    ];
  }

  if (count === 3) {
    if (aspect === 'historia') {
      const topH = Math.round(areaH * 0.56);
      const botH = areaH - topH - gap;
      const halfW = (areaW - gap) / 2;
      return [
        { x: areaX, y: areaY, w: areaW, h: topH },
        { x: areaX, y: areaY + topH + gap, w: halfW, h: botH },
        { x: areaX + halfW + gap, y: areaY + topH + gap, w: halfW, h: botH },
      ];
    }
    const leftW = Math.round(areaW * 0.55);
    const rightW = areaW - leftW - gap;
    const halfH = (areaH - gap) / 2;
    return [
      { x: areaX, y: areaY, w: leftW, h: areaH },
      { x: areaX + leftW + gap, y: areaY, w: rightW, h: halfH },
      { x: areaX + leftW + gap, y: areaY + halfH + gap, w: rightW, h: halfH },
    ];
  }

  if (count === 4) {
    const w = (areaW - gap) / 2;
    const h = (areaH - gap) / 2;
    return [
      { x: areaX, y: areaY, w, h },
      { x: areaX + w + gap, y: areaY, w, h },
      { x: areaX, y: areaY + h + gap, w, h },
      { x: areaX + w + gap, y: areaY + h + gap, w, h },
    ];
  }

  // 5 or 6 items
  const cols = aspect === 'historia' ? 2 : count === 5 ? 3 : 3;
  const rows = aspect === 'historia' ? 3 : 2;
  const rects: TileRect[] = [];

  if (count === 5 && aspect === 'cuadrado') {
    const topH = Math.round(areaH * 0.52);
    const botH = areaH - topH - gap;
    const topW = (areaW - gap) / 2;
    const botW = (areaW - gap * 2) / 3;
    rects.push(
      { x: areaX, y: areaY, w: topW, h: topH },
      { x: areaX + topW + gap, y: areaY, w: topW, h: topH },
      { x: areaX, y: areaY + topH + gap, w: botW, h: botH },
      { x: areaX + botW + gap, y: areaY + topH + gap, w: botW, h: botH },
      { x: areaX + (botW + gap) * 2, y: areaY + topH + gap, w: botW, h: botH }
    );
    return rects;
  }

  if (count === 5 && aspect === 'historia') {
    const topH = Math.round(areaH * 0.36);
    const remH = areaH - topH - gap;
    const rowH = (remH - gap) / 2;
    const halfW = (areaW - gap) / 2;
    rects.push(
      { x: areaX, y: areaY, w: areaW, h: topH },
      { x: areaX, y: areaY + topH + gap, w: halfW, h: rowH },
      { x: areaX + halfW + gap, y: areaY + topH + gap, w: halfW, h: rowH },
      { x: areaX, y: areaY + topH + gap + rowH + gap, w: halfW, h: rowH },
      { x: areaX + halfW + gap, y: areaY + topH + gap + rowH + gap, w: halfW, h: rowH }
    );
    return rects;
  }

  const cellW = (areaW - gap * (cols - 1)) / cols;
  const cellH = (areaH - gap * (rows - 1)) / rows;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    rects.push({
      x: areaX + c * (cellW + gap),
      y: areaY + r * (cellH + gap),
      w: cellW,
      h: cellH,
    });
  }
  return rects;
}

async function loadImageBitmapFromUrl(url: string): Promise<ImageBitmap | HTMLImageElement | null> {
  try {
    const blob = await fetchProductImageBlob(url);
    if (typeof createImageBitmap === 'function') {
      return await createImageBitmap(blob);
    }
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = objUrl;
      });
      return img;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export async function drawCollageToCanvas(
  canvas: HTMLCanvasElement,
  options: CollageOptions
): Promise<void> {
  const width = 1080;
  const height = options.aspect === 'historia' ? 1620 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo del collage.');
  }

  const palette = THEMES[options.theme];
  const pad = 48;
  const headerH = 128;
  const footerH = 92;
  const gap = 22;

  // Canvas background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Header
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.headerText;
  ctx.font = '700 42px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
  drawTruncatedText(ctx, options.titulo.trim() || 'Catálogo Disponible', pad, pad, width - pad * 2);

  ctx.fillStyle = palette.mutedText;
  ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
  const totalCount = options.productos.length;
  const subtitleLine =
    options.subtitulo.trim() ||
    `${totalCount} ${totalCount === 1 ? 'producto seleccionado' : 'productos seleccionados'} · Envíos y pedidos directos`;
  drawTruncatedText(ctx, subtitleLine, pad, pad + 56, width - pad * 2);

  // Hairline divider under header
  ctx.fillStyle = palette.cardBorder;
  ctx.fillRect(pad, pad + headerH - 18, width - pad * 2, 2);

  // Grid area
  const featured = options.productos.slice(0, 6);
  const gridY = pad + headerH;
  const gridH = height - gridY - footerH - pad;
  const gridW = width - pad * 2;
  const rects = computeGridRects(
    featured.length,
    pad,
    gridY,
    gridW,
    gridH,
    options.aspect,
    gap
  );

  // Fetch images in parallel
  const loadedImages = await Promise.all(
    featured.map((prod) => (prod.fotos[0] ? loadImageBitmapFromUrl(prod.fotos[0]) : Promise.resolve(null)))
  );

  for (let i = 0; i < featured.length; i++) {
    const prod = featured[i];
    const rect = rects[i];
    const img = loadedImages[i];
    const cardRadius = 22;

    // Card frame & clip
    ctx.save();
    roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, cardRadius);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.clip();

    if (img) {
      const imgW = 'width' in img ? img.width : 1;
      const imgH = 'height' in img ? img.height : 1;
      const scale = Math.max(rect.w / imgW, rect.h / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const drawX = rect.x + (rect.w - drawW) / 2;
      const drawY = rect.y + (rect.h - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      if ('close' in img && typeof img.close === 'function') {
        img.close();
      }
    } else {
      ctx.fillStyle = palette.placeholderBg;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = palette.mutedText;
      ctx.font = '700 72px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        (prod.nombre[0] || 'P').toUpperCase(),
        rect.x + rect.w / 2,
        rect.y + rect.h / 2 - 24
      );
      ctx.textAlign = 'left';
    }

    // Bottom contrast scrim for text legibility
    const scrimH = Math.min(rect.h * 0.52, 175);
    const scrimGrad = ctx.createLinearGradient(0, rect.y + rect.h - scrimH, 0, rect.y + rect.h);
    scrimGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    scrimGrad.addColorStop(0.55, 'rgba(15, 23, 42, 0.72)');
    scrimGrad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(rect.x, rect.y + rect.h - scrimH, rect.w, scrimH);

    // Card typography
    const innerPad = Math.max(18, Math.min(26, Math.round(rect.w * 0.05)));
    const compact = rect.w < 360 || rect.h < 320;
    const titleSize = compact ? 21 : 27;
    const metaSize = compact ? 16 : 19;

    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif`;

    const hasSubRow = options.mostrarColores && prod.colores.length > 0;
    const titleY = rect.y + rect.h - innerPad - (hasSubRow ? metaSize + 8 : 0);
    const priceReserve = options.mostrarPrecios ? (compact ? 120 : 155) : 0;

    drawTruncatedText(
      ctx,
      prod.nombre,
      rect.x + innerPad,
      titleY,
      rect.w - innerPad * 2 - priceReserve
    );

    if (hasSubRow) {
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 ${metaSize}px "DM Sans", system-ui, sans-serif`;
      drawTruncatedText(
        ctx,
        `${prod.categoria} · ${prod.colores.slice(0, 3).join(', ')}`,
        rect.x + innerPad,
        rect.y + rect.h - innerPad,
        rect.w - innerPad * 2 - priceReserve
      );
    }

    // Price badge bottom-right inside tile
    if (options.mostrarPrecios) {
      const priceText = formatPrice(prod.precioVenta);
      ctx.font = `700 ${compact ? 20 : 24}px "JetBrains Mono", monospace`;
      const textW = ctx.measureText(priceText).width;
      const badgeW = textW + 24;
      const badgeH = compact ? 38 : 44;
      const badgeX = rect.x + rect.w - innerPad - badgeW;
      const badgeY = rect.y + rect.h - innerPad - badgeH;

      roundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 10);
      ctx.fillStyle = palette.accentBg;
      ctx.fill();

      ctx.fillStyle = palette.accentText;
      ctx.textBaseline = 'middle';
      ctx.fillText(priceText, badgeX + 12, badgeY + badgeH / 2 + 1);
    }

    ctx.restore();

    // Hairline card border
    ctx.save();
    roundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, cardRadius);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Footer strip
  const footerY = height - pad - footerH + 14;
  const footerHBox = footerH - 14;
  ctx.save();
  roundedRectPath(ctx, pad, footerY, width - pad * 2, footerHBox, 16);
  ctx.fillStyle = palette.footerBg;
  ctx.fill();
  ctx.strokeStyle = palette.footerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const footerTextColor = options.theme === 'verde' ? '#FFFFFF' : palette.headerText;
  const footerSubColor = options.theme === 'verde' ? '#A7F3D0' : palette.mutedText;

  ctx.textBaseline = 'middle';
  ctx.fillStyle = footerTextColor;
  ctx.font = '600 22px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
  const extraCount = options.productos.length > 6 ? ` · +${options.productos.length - 6} productos más` : '';
  drawTruncatedText(
    ctx,
    `Asesor: ${options.vendedorNombre}${extraCount}`,
    pad + 24,
    footerY + footerHBox / 2,
    width - pad * 2 - 360
  );

  ctx.fillStyle = footerSubColor;
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Escríbeme por WhatsApp', width - pad - 24, footerY + footerHBox / 2);
  ctx.textAlign = 'left';
}

export async function renderCollageBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo exportar la imagen del collage.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      0.95
    );
  });
}
