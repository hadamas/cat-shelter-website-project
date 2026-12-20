import { postFontFile } from "@/app/content/posts";

// Desenha os posts do Instagram (1080 × 1350, formato retrato 4:5) num <canvas>:
// foto do gatinho por baixo, moldura por cima (com a janela transparente) e,
// na capa, o nome e a barra de informações.
// As medidas abaixo vêm das molduras em public/images/molduras/.

export const POST_W = 1080;
export const POST_H = 1350;

export type FrameId = "capa" | "tema-1" | "tema-2";
type Rect = { x: number; y: number; w: number; h: number; r: number };

export const FRAMES: Record<FrameId, { src: string; mini: string; label: string; photo: Rect }> = {
  capa: { src: "/images/molduras/capa.webp", mini: "/images/molduras/capa-mini.jpg", label: "Capa", photo: { x: 132, y: 235, w: 815, h: 704, r: 46 } },
  "tema-1": { src: "/images/molduras/tema-1.webp", mini: "/images/molduras/tema-1-mini.jpg", label: "Tema 1", photo: { x: 78, y: 118, w: 925, h: 1089, r: 22 } },
  "tema-2": { src: "/images/molduras/tema-2.webp", mini: "/images/molduras/tema-2-mini.jpg", label: "Tema 2", photo: { x: 82, y: 128, w: 917, h: 1087, r: 22 } },
};

const COLORS = { brown: "#7f3206", divider: "#fea63b", cream: "#fffbf2" };

// Faixa do nome e barra de informações da capa
const NAME = { cx: 506, cy: 943, maxW: 450, maxSize: 66, minSize: 30 };
const BAR = {
  x0: 150,
  x1: 928,
  dividerTop: 1030,
  dividerBottom: 1118,
  iconCy: 1044,
  iconSize: 56,
  labelCy: 1106,
  labelSize: 34,
  padX: 16,
};
export const BAR_MAX_ITEMS = 4;
export const BAR_MIN_ITEMS = 2;

// ---------------------------------------------------------------------------
// Ícones da barra (desenhados em 24 × 24, como os SVGs do site)
// ---------------------------------------------------------------------------

export type InfoIcon = "female" | "male" | "age" | "vet" | "trait";

const ICONS: Record<InfoIcon, { stroke: string[]; dots?: [number, number][] }> = {
  female: { stroke: ["M18 9a6 6 0 1 1-12 0a6 6 0 1 1 12 0", "M12 15v7", "M8.5 19h7"] },
  male: { stroke: ["M16 14a6 6 0 1 1-12 0a6 6 0 1 1 12 0", "M14.3 9.7 20 4", "M15 4h5v5"] },
  age: {
    stroke: ["M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z", "M3 10h18", "M8 3v4", "M16 3v4"],
    dots: [
      [8, 14],
      [12, 14],
      [16, 14],
      [8, 17.5],
      [12, 17.5],
    ],
  },
  vet: { stroke: ["M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6Z", "M12 9v6", "M9 12h6"] },
  trait: { stroke: ["M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z"] },
};

function drawIcon(ctx: CanvasRenderingContext2D, icon: InfoIcon, cx: number, cy: number, size: number) {
  const def = ICONS[icon];
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = COLORS.brown;
  ctx.fillStyle = COLORS.brown;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of def.stroke) ctx.stroke(new Path2D(d));
  for (const [x, y] of def.dots ?? []) {
    ctx.beginPath();
    ctx.arc(x, y, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Carregamento de imagens e da fonte
// ---------------------------------------------------------------------------

const images = new Map<string, Promise<HTMLImageElement>>();
const loaded = new Map<string, HTMLImageElement>();

/** A imagem, se já terminou de carregar (para calcular o arraste sem esperar). */
export const getLoadedImage = (src: string) => loaded.get(src);

/** Carrega uma imagem uma vez só (fotos do Supabase precisam de CORS para o canvas). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        loaded.set(src, img);
        resolve(img);
      };
      img.onerror = () => {
        images.delete(src);
        reject(new Error(`Não foi possível carregar a imagem ${src}`));
      };
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

let fontPromise: Promise<string> | null = null;

/** Devolve a família de fonte pronta para usar no canvas (Childos, se configurada, ou Chewy). */
export function loadPostFont(): Promise<string> {
  fontPromise ??= (async () => {
    if (postFontFile) {
      try {
        const face = new FontFace("Post Childos", `url(${postFontFile})`);
        await face.load();
        document.fonts.add(face);
        return '"Post Childos"';
      } catch {
        console.warn(`Fonte ${postFontFile} não encontrada: usando a Chewy.`);
      }
    }
    // A Chewy vem do next/font: o nome real da família fica na variável CSS.
    const chewy = getComputedStyle(document.body).getPropertyValue("--font-chewy").trim();
    const family = chewy || "cursive";
    await document.fonts.load(`48px ${family}`).catch(() => {});
    return family;
  })();
  return fontPromise;
}

// ---------------------------------------------------------------------------
// Barra de informações da capa
// ---------------------------------------------------------------------------

export type InfoItem = { id: string; icon: InfoIcon; label: string };

let measureCtx: CanvasRenderingContext2D | null = null;

function labelWidth(family: string, label: string) {
  measureCtx ??= document.createElement("canvas").getContext("2d")!;
  measureCtx.font = `${BAR.labelSize}px ${family}`;
  return measureCtx.measureText(label).width;
}

const itemWidth = (family: string, item: InfoItem) =>
  Math.max(BAR.iconSize, labelWidth(family, item.label)) + BAR.padX * 2;

/** Os itens cabem juntos na barra? (usado para desativar opções longas demais) */
export function itemsFit(family: string, items: InfoItem[]) {
  if (items.length > BAR_MAX_ITEMS) return false;
  const total = items.reduce((sum, i) => sum + itemWidth(family, i), 0);
  return total <= BAR.x1 - BAR.x0;
}

function drawInfoBar(ctx: CanvasRenderingContext2D, family: string, items: InfoItem[]) {
  if (!items.length) return;
  const widths = items.map((i) => itemWidth(family, i));
  // espaço que sobra é dividido igualmente entre os itens
  const extra = Math.max(0, (BAR.x1 - BAR.x0 - widths.reduce((a, b) => a + b, 0)) / items.length);
  let x = BAR.x0;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${BAR.labelSize}px ${family}`;

  items.forEach((item, i) => {
    const w = widths[i]! + extra;
    const cx = x + w / 2;
    drawIcon(ctx, item.icon, cx, BAR.iconCy, BAR.iconSize);
    ctx.fillStyle = COLORS.brown;
    ctx.fillText(item.label, cx, BAR.labelCy);
    x += w;
    if (i < items.length - 1) {
      ctx.save();
      ctx.strokeStyle = COLORS.divider;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, BAR.dividerTop);
      ctx.lineTo(x + 1, BAR.dividerBottom); // leve inclinação, como traço feito à mão
      ctx.stroke();
      ctx.restore();
    }
  });
}

function drawName(ctx: CanvasRenderingContext2D, family: string, name: string) {
  let size = NAME.maxSize;
  ctx.font = `${size}px ${family}`;
  while (size > NAME.minSize && ctx.measureText(name).width > NAME.maxW) {
    size -= 2;
    ctx.font = `${size}px ${family}`;
  }
  ctx.fillStyle = COLORS.brown;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, NAME.cx, NAME.cy, NAME.maxW);
}

// ---------------------------------------------------------------------------
// Foto e enquadramento
// ---------------------------------------------------------------------------

/** zoom ≥ 1; x e y de -1 a 1 (posição da foto dentro da janela da moldura). */
export type Framing = { zoom: number; x: number; y: number };
export const DEFAULT_FRAMING: Framing = { zoom: 1, x: 0, y: 0 };

function placePhoto(img: HTMLImageElement, rect: Rect, f: Framing) {
  const scale = Math.max(rect.w / img.naturalWidth, rect.h / img.naturalHeight) * f.zoom;
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const maxX = (w - rect.w) / 2;
  const maxY = (h - rect.h) / 2;
  return { w, h, maxX, maxY, x: rect.x + (rect.w - w) / 2 + f.x * maxX, y: rect.y + (rect.h - h) / 2 + f.y * maxY };
}

/** Quanto a foto pode andar (em pixels do post) para cada lado: usado ao arrastar. */
export function panLimits(img: HTMLImageElement, frame: FrameId, f: Framing) {
  const { maxX, maxY } = placePhoto(img, FRAMES[frame].photo, f);
  return { maxX, maxY };
}

function roundedRect(ctx: CanvasRenderingContext2D, { x, y, w, h, r }: Rect) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export type SlideSpec = {
  photo: string;
  frame: FrameId;
  framing: Framing;
  /** só na capa */
  cover?: { name: string; items: InfoItem[] };
};

/** Desenha um post completo no canvas (1080 × 1350). */
export async function renderSlide(canvas: HTMLCanvasElement, spec: SlideSpec, family: string) {
  const [photo, frame] = await Promise.all([loadImage(spec.photo), loadImage(FRAMES[spec.frame].src)]);
  canvas.width = POST_W;
  canvas.height = POST_H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = COLORS.cream;
  ctx.fillRect(0, 0, POST_W, POST_H);

  const rect = FRAMES[spec.frame].photo;
  const p = placePhoto(photo, rect, spec.framing);
  ctx.save();
  roundedRect(ctx, rect);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, p.x, p.y, p.w, p.h);
  ctx.restore();

  ctx.drawImage(frame, 0, 0, POST_W, POST_H);

  if (spec.frame === "capa" && spec.cover) {
    drawName(ctx, family, spec.cover.name);
    drawInfoBar(ctx, family, spec.cover.items);
  }
}

/** Canvas → arquivo JPG (o Instagram converte tudo para JPG de qualquer forma). */
export function canvasToFile(canvas: HTMLCanvasElement, filename: string): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(new File([blob], filename, { type: "image/jpeg" })) : reject(new Error("Falha ao gerar a imagem"))),
      "image/jpeg",
      0.92,
    ),
  );
}
