/** Mål for resultatskjermen, uten Phaser: teksten skal ligge utenfor portalen i bakgrunnsbildet. */

export interface ResultFrame {
  readonly landscape: boolean;
  readonly summaryX: number;
  readonly summaryWidth: number;
  readonly eyebrowY: number;
  readonly sealY: number;
  /** Linjene under seglet starter helst her, og aldri over `rowsMinTop`. */
  readonly rowsTop: number;
  readonly rowsMinTop: number;
  readonly rowsBottom: number;
  readonly buttonsX: number;
  readonly buttonsTop: number;
}

/** Bildets eget format og portalens plass i det, som andeler av bildehøyden. */
const ART_WIDTH = 1024;
const ART_HEIGHT = 1536;
const PORTAL = { top: 0.069, center: 0.2725, bottom: 0.475, halfWidth: 0.19 } as const;

export interface PortalBox { readonly top: number; readonly center: number; readonly bottom: number; readonly left: number; readonly right: number }

/** Samme skalering som i makeBackdrop: bildet dekker skjermen, og vises i full høyde når den er bred. */
export const portalBox = (w: number, h: number): PortalBox => {
  const height = w > h * 0.8 ? h : Math.max(w / ART_WIDTH, h / ART_HEIGHT) * ART_HEIGHT;
  const y = (part: number): number => h / 2 + (part - 0.5) * height;
  return { top: y(PORTAL.top), center: y(PORTAL.center), bottom: y(PORTAL.bottom), left: w / 2 - PORTAL.halfWidth * height, right: w / 2 + PORTAL.halfWidth * height };
};

/** Seglet er 77 px i radius med skygge. */
const SEAL_CLEARANCE = 80;
export const RESULT_FRAME_WIDTH = { landscape: 720, portrait: 480 } as const;

export const resultFrame = (w: number, h: number): ResultFrame => {
  const landscape = h < 560 && w > h * 1.25;
  const portal = portalBox(w, h);
  if (landscape) {
    const left = Math.max(10, (w - RESULT_FRAME_WIDTH.landscape) / 2) + 14;
    const right = portal.left - 8;
    const sealY = h * 0.52;
    return {
      landscape, summaryX: (left + right) / 2, summaryWidth: right - left, eyebrowY: 42, sealY,
      rowsTop: sealY + SEAL_CLEARANCE, rowsMinTop: sealY + SEAL_CLEARANCE, rowsBottom: h - 18,
      buttonsX: w / 2 + Math.min(170, w * 0.2), buttonsTop: h * 0.39,
    };
  }
  const buttonsTop = h * 0.66;
  const sealY = portal.center;
  const rowsMinTop = sealY + SEAL_CLEARANCE;
  return {
    landscape, summaryX: w / 2, summaryWidth: Math.min(w - 40, RESULT_FRAME_WIDTH.portrait - 40), eyebrowY: Math.max(28, portal.top - 14), sealY,
    rowsTop: Math.max(portal.bottom, rowsMinTop), rowsMinTop, rowsBottom: buttonsTop - 29 - 6,
    buttonsX: w / 2, buttonsTop,
  };
};

/**
 * `drop` sier når linjen kan utelates: `first` så snart blokken ikke får plass under portalen,
 * `last` bare når den heller ikke får plass helt opp mot seglet.
 */
export interface ResultRow<K extends string = string> { readonly key: K; readonly height: number; readonly drop?: 'first' | 'last' }

/** Senter-y for linjene som får plass, sentrert mellom portalen og knappen. */
export const placeResultRows = <K extends string>(frame: Pick<ResultFrame, 'rowsTop' | 'rowsMinTop' | 'rowsBottom'>, rows: readonly ResultRow<K>[]): ReadonlyMap<K, number> => {
  const height = (list: readonly ResultRow<K>[]): number => list.reduce((sum, row) => sum + row.height, 0);
  let kept = rows;
  if (height(kept) > frame.rowsBottom - frame.rowsTop) kept = kept.filter((row) => row.drop !== 'first');
  if (height(kept) > frame.rowsBottom - frame.rowsMinTop) kept = kept.filter((row) => row.drop !== 'last');
  const slack = frame.rowsBottom - frame.rowsTop - height(kept);
  let y = slack >= 0 ? frame.rowsTop + slack / 2 : Math.max(frame.rowsMinTop, frame.rowsBottom - height(kept));
  const centers = new Map<K, number>();
  for (const row of kept) {
    centers.set(row.key, y + row.height / 2);
    y += row.height;
  }
  return centers;
};
