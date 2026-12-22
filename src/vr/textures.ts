import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import { COLORS, cssColor, FONTS } from '../theme/theme';

const FONT_TIMEOUT_MS = 2000;
const FACE = 256;

const canvas = (width: number, height: number): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (ctx === null) throw new Error('Mangler 2D-canvas');
  return { el, ctx };
};

export const sparkTexture = (): CanvasTexture => {
  const { el, ctx } = canvas(32, 32);
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return texture(el);
};

const texture = (el: HTMLCanvasElement): CanvasTexture => {
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const loadImage = async (src: string): Promise<HTMLImageElement> => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** Uten skriftene brukes systemets egne, så de skal aldri stoppe spillet. */
const loadFonts = async (): Promise<void> => {
  const loads = [FONTS.display, FONTS.body].map((font) => document.fonts.load(`700 40px ${font}`));
  await Promise.race([Promise.allSettled(loads), new Promise((done) => setTimeout(done, FONT_TIMEOUT_MS))]);
};

/** Farge og symbol ligger i bildet. Bokstaven er alltid på, så ingen er avhengig av fargen. */
export const loadStoneFaces = async (symbols: readonly string[]): Promise<ReadonlyMap<string, CanvasTexture>> => {
  const [atlas] = await Promise.all([loadImage('./assets/jewel-tiles.webp'), loadFonts()]);
  return new Map(symbols.map((symbol) => {
    const { el, ctx } = canvas(FACE, FACE);
    const i = (symbol.charCodeAt(0) - 65) % 6;
    const row = Math.floor(i / 3);
    ctx.drawImage(atlas, (i % 3) * 512 + 50, row * 512 + (row === 0 ? 62 : 38), 416, 408, 0, 0, FACE, FACE);
    ctx.fillStyle = cssColor(COLORS.shadow);
    ctx.beginPath();
    ctx.arc(FACE - 50, FACE - 50, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cssColor(COLORS.ink);
    ctx.font = `700 58px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, FACE - 50, FACE - 47);
    return [symbol, texture(el)];
  }));
};

export interface TextLine {
  readonly text: string;
  readonly size: number;
  readonly color: number;
  readonly display?: boolean;
}

/** Tegnes bare på nytt når teksten endres; opplasting av teksturer koster bildetid på Quest 2. */
export class TextSurface {
  readonly texture: CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private drawn = '';

  constructor(private readonly width: number, private readonly height: number, private readonly background: number) {
    const { el, ctx } = canvas(width, height);
    this.ctx = ctx;
    this.texture = texture(el);
    // Flatene vises omtrent i full størrelse, så mipmaps gir bare dyrere opplasting.
    this.texture.generateMipmaps = false;
    this.texture.minFilter = LinearFilter;
  }

  draw(lines: readonly TextLine[], accent: number = COLORS.gold): void {
    const key = JSON.stringify([lines, accent]);
    if (key === this.drawn) return;
    this.drawn = key;
    const { ctx, width, height } = this;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = cssColor(this.background);
    ctx.strokeStyle = cssColor(accent);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(4, 4, width - 8, height - 8, 28);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const total = lines.reduce((sum, l) => sum + l.size * 1.35, 0);
    let y = (height - total) / 2;
    for (const line of lines) {
      ctx.font = `700 ${line.size}px ${line.display === true ? FONTS.display : FONTS.body}`;
      ctx.fillStyle = cssColor(line.color);
      ctx.fillText(line.text, width / 2, y + line.size * 0.7, width - 50);
      y += line.size * 1.35;
    }
    this.texture.needsUpdate = true;
  }
}
