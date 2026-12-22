/** Bordets egne mål, før SCALE gjør dem til meter. Origo er midt i spilleren i radhøyde, -z er rett fram. */
export const RADIUS = 0.65;
/** Meter fra spilleren til steinene. Prøvd på Quest 2: 0,65 og 0,85 var for nært for armene. */
const DISTANCE = 1.05;
/** Hele bordet skaleres om øynene. Alt ser da like stort ut, og strålen krever samme håndbevegelse. */
export const SCALE = DISTANCE / RADIUS;
/** Største stein. Lange rekker krymper så de ytterste ikke havner utenfor synsfeltet. */
export const TILE = 0.117;
const MAX_PITCH = 0.135;
const MAX_ANGLE = 0.94;

/** Hvor langt over, under, foran eller bak raden en hånd kan være og fortsatt treffe. */
const REACH = 0.12;

export const pitchFor = (count: number): number => Math.min(MAX_PITCH, (2 * MAX_ANGLE * RADIUS) / Math.max(1, count - 1));

export const tileFor = (count: number): number => TILE * (pitchFor(count) / MAX_PITCH);

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Et punkt målt langs buen: `along` fra midten mot høyre, `depth` utover fra raden. */
export interface ArcPoint {
  readonly along: number;
  readonly y: number;
  readonly depth: number;
}

const alongOf = (slot: number, count: number): number => (slot - (count - 1) / 2) * pitchFor(count);

export const slotPose = (slot: number, count: number): Vec3 & { readonly angle: number } => {
  const angle = alongOf(slot, count) / RADIUS;
  return { x: RADIUS * Math.sin(angle), y: 0, z: -RADIUS * Math.cos(angle), angle };
};

export const toArc = (p: Vec3): ArcPoint => ({
  along: Math.atan2(p.x, -p.z) * RADIUS,
  y: p.y,
  depth: Math.hypot(p.x, p.z) - RADIUS,
});

/** Der strålen treffer sylinderflaten steinene står på. */
export const rayToArc = (origin: Vec3, dir: Vec3): ArcPoint | null => {
  const a = dir.x * dir.x + dir.z * dir.z;
  if (a < 1e-9) return null;
  const b = origin.x * dir.x + origin.z * dir.z;
  const c = origin.x * origin.x + origin.z * origin.z - RADIUS * RADIUS;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b + Math.sqrt(disc)) / a;
  if (t <= 0) return null;
  return toArc({ x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t });
};

export const slotAt = (p: ArcPoint, count: number): number | null => {
  if (Math.abs(p.y) > REACH || Math.abs(p.depth) > REACH) return null;
  const slot = Math.round(p.along / pitchFor(count) + (count - 1) / 2) + 0;
  return slot >= 0 && slot < count ? slot : null;
};
