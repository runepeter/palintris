import {
  AmbientLight, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, QuadraticBezierCurve3, Quaternion, RingGeometry, Scene,
  SRGBColorSpace, TextureLoader, TubeGeometry, Vector3, type CanvasTexture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { matches } from '../core/palindrome';
import { applyMove } from '../core/step';
import type { SegmentAction } from '../game/gestures';
import { segmentOptions } from '../game/operations';
import { COLORS } from '../theme/theme';
import { RADIUS, slotPose, TILE, type ArcPoint } from './arc';
import type { QuestGame } from './game';
import type { BoardGestures } from './gestures';
import { TextSurface, type TextLine } from './textures';

export type ButtonId = SegmentAction | 'undo' | 'reset' | 'center' | 'next';

/** Raden ligger under øyehøyde, så blikket hviler litt ned og armene kan holdes lavt. */
const ROW_BELOW_EYES = 0.38;
const LEAN = -0.45;

interface Button {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly surface: TextSurface;
  label: string;
}

interface Stone {
  readonly group: Group;
  readonly body: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly face: Mesh<BufferGeometry, MeshBasicMaterial>;
}

const ACTION_LABEL: Readonly<Record<SegmentAction, string>> = {
  rotateLeft: '⟲ Roter venstre',
  mirror: '⇋ Speil',
  rotateRight: 'Roter høyre ⟳',
};

const BUTTONS: readonly { readonly id: ButtonId; readonly label: string; readonly x: number; readonly y: number; readonly z: number; readonly w: number }[] = [
  { id: 'rotateLeft', label: ACTION_LABEL.rotateLeft, x: -0.19, y: 0.13, z: -0.62, w: 0.17 },
  { id: 'mirror', label: ACTION_LABEL.mirror, x: 0, y: 0.13, z: -0.62, w: 0.17 },
  { id: 'rotateRight', label: ACTION_LABEL.rotateRight, x: 0.19, y: 0.13, z: -0.62, w: 0.17 },
  { id: 'next', label: 'Neste brett', x: 0, y: 0.13, z: -0.62, w: 0.24 },
  { id: 'undo', label: 'Angre', x: -0.16, y: -0.12, z: -0.5, w: 0.14 },
  { id: 'reset', label: 'Nullstill', x: 0, y: -0.12, z: -0.5, w: 0.14 },
  { id: 'center', label: 'Sentrer', x: 0.16, y: -0.12, z: -0.5, w: 0.14 },
];

export class Table {
  readonly root = new Group();
  readonly buttons = new Map<ButtonId, Button>();
  private readonly stones = new Map<number, Stone>();
  /** Steiner gjenbrukes mellom brett. Kastes alle på en gang, må shaderen bygges på nytt og bildet hakker. */
  private readonly spare: Stone[] = [];
  private readonly boardGroup = new Group();
  private readonly links: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  private readonly panel = new TextSurface(1024, 460, COLORS.background);
  private readonly meter = new TextSurface(640, 48, COLORS.background);
  private readonly meterMesh = new Mesh(new PlaneGeometry(0.6, 0.045), new MeshBasicMaterial({ map: this.meter.texture, transparent: true }));
  private readonly stoneGeometry = new RoundedBoxGeometry(TILE, TILE, 0.022, 2, 0.008);
  private readonly faceGeometry = new PlaneGeometry(TILE * 0.98, TILE * 0.98);
  private readonly faceMaterials: ReadonlyMap<string, MeshBasicMaterial>;
  private levelKey = '';

  constructor(scene: Scene, faces: ReadonlyMap<string, CanvasTexture>, private readonly reducedMotion: boolean) {
    this.faceMaterials = new Map([...faces].map(([s, map]) => [s, new MeshBasicMaterial({ map, transparent: true })]));
    scene.background = new Color(COLORS.background);
    const sun = new DirectionalLight(COLORS.white, 2);
    sun.position.set(0.5, 2, 1);
    scene.add(new AmbientLight(COLORS.white, 1.2), sun, this.makeStars(), this.root);
    this.root.add(this.boardGroup, this.makeShelf(), this.makePortal(), this.makePanel());
    this.meterMesh.position.set(0, 0.25, -1.29);
    this.meterMesh.visible = false;
    this.root.add(this.meterMesh);
    for (const b of BUTTONS) this.addButton(b);
  }

  /** Flytter bordet til spilleren, bare rundt loddrett akse så det alltid står i vater. */
  place(head: Vector3, facing: Quaternion): void {
    const forward = new Vector3(0, 0, -1).applyQuaternion(facing);
    this.root.position.set(head.x, Math.max(0.45, head.y - ROW_BELOW_EYES), head.z);
    this.root.rotation.set(0, Math.atan2(-forward.x, -forward.z), 0);
    this.root.updateMatrixWorld(true);
  }

  update(game: QuestGame, gestures: BoardGestures, hover: ReadonlySet<number>, hoverButton: ReadonlySet<ButtonId>, dt: number, meter: string): void {
    const { tiles, solved } = game.view;
    const levelKey = game.level.id;
    const snap = this.reducedMotion || levelKey !== this.levelKey;
    if (levelKey !== this.levelKey) {
      for (const stone of this.stones.values()) {
        stone.group.visible = false;
        this.spare.push(stone);
      }
      this.stones.clear();
      this.levelKey = levelKey;
      this.buildLinks(tiles.length);
    }
    const ease = snap ? 1 : 1 - Math.exp(-dt * 16);
    const { preview, pending, selection } = gestures;
    const legal = pending === null ? null : applyMove(game.level.rules, { ...game.view, nextId: tiles.length }, pending);
    const offsets = this.carryOffsets(gestures, tiles.length);

    tiles.forEach((tile, i) => {
      const stone = this.stones.get(tile.id) ?? this.addStone(tile.id, tile.symbol);
      const offset = offsets.get(i);
      // En nabo som må vike, viser hvor den havner før spilleren slipper.
      const shown = preview?.kind === 'swap' && offset === undefined && legal?.ok === true
        ? legal.value.tiles.findIndex((t) => t.id === tile.id) : i;
      const home = slotPose(shown, tiles.length);
      const angle = home.angle + (offset?.along ?? 0) / RADIUS;
      const radius = RADIUS + (offset?.depth ?? 0) - (offset === undefined ? 0 : 0.03);
      const lift = solved && !this.reducedMotion ? 0.015 : 0;
      const target = new Vector3(Math.sin(angle) * radius, (offset?.y ?? 0) + lift, -Math.cos(angle) * radius);
      stone.group.position.lerp(target, offset === undefined ? ease : 1);
      stone.group.rotation.set(LEAN, -angle, 0, 'YXZ');
      const inSpan = [selection, preview?.kind === 'segment' ? preview : null].some((s) => s !== null && i >= s.from && i <= s.to);
      const active = inSpan || offset !== undefined;
      const glow = active && legal?.ok === false ? COLORS.danger : active ? COLORS.glow : hover.has(i) ? COLORS.star : 0;
      stone.body.material.emissive.setHex(glow);
      stone.group.scale.setScalar(active ? 1.12 : hover.has(i) ? 1.06 : 1);
    });

    this.links.forEach((link, i) => {
      const a = tiles[i];
      const b = tiles[tiles.length - 1 - i];
      const lit = a !== undefined && b !== undefined && matches(a, b);
      link.material.color.setHex(lit ? COLORS.success : COLORS.line);
      link.material.opacity = lit ? 1 : 0.35;
    });
    this.drawPanel(game, pending?.type ?? null);
    this.meterMesh.visible = meter !== '';
    if (meter !== '') this.meter.draw([{ text: meter, size: 26, color: COLORS.inkMuted }]);
    this.drawButtons(game, gestures, hoverButton);
  }

  slotWorld(slot: number, count: number): Vector3 {
    const p = slotPose(slot, count);
    return this.root.localToWorld(new Vector3(p.x, p.y, p.z));
  }

  private carryOffsets(gestures: BoardGestures, count: number): Map<number, ArcPoint> {
    const out = new Map<number, ArcPoint>();
    const [a, b] = [...gestures.held].sort((x, y) => x.slot - y.slot);
    if (a === undefined) return out;
    const delta = (g: { start: ArcPoint; point: ArcPoint }): ArcPoint =>
      ({ along: g.point.along - g.start.along, y: g.point.y - g.start.y, depth: g.point.depth - g.start.depth });
    const da = delta(a);
    if (b === undefined) return out.set(a.slot, da);
    const db = delta(b);
    for (let i = a.slot; i <= Math.min(b.slot, count - 1); i++) {
      const t = (i - a.slot) / (b.slot - a.slot);
      const mix = (from: number, to: number): number => from + (to - from) * t;
      out.set(i, { along: mix(da.along, db.along), y: mix(da.y, db.y), depth: mix(da.depth, db.depth) });
    }
    return out;
  }

  private addStone(id: number, symbol: string): Stone {
    const face = this.faceMaterials.get(symbol);
    if (face === undefined) throw new Error(`Mangler bilde for ${symbol}`);
    const stone = this.spare.pop() ?? this.makeStone(face);
    stone.face.material = face;
    stone.group.visible = true;
    this.stones.set(id, stone);
    return stone;
  }

  private makeStone(material: MeshBasicMaterial): Stone {
    const body = new Mesh(this.stoneGeometry, new MeshStandardMaterial({ color: COLORS.gold, metalness: 0.3, roughness: 0.5, emissiveIntensity: 0.6 }));
    const face = new Mesh<BufferGeometry, MeshBasicMaterial>(this.faceGeometry, material);
    face.position.z = 0.0125;
    const group = new Group();
    group.add(body, face);
    this.boardGroup.add(group);
    return { group, body, face };
  }

  private buildLinks(count: number): void {
    for (const link of this.links.splice(0)) {
      link.geometry.dispose();
      link.material.dispose();
      link.removeFromParent();
    }
    for (let i = 0; i < Math.floor(count / 2); i++) {
      const a = slotPose(i, count);
      const b = slotPose(count - 1 - i, count);
      const reach = Math.abs(b.x - a.x);
      const curve = new QuadraticBezierCurve3(
        new Vector3(a.x, a.y - 0.03, a.z - 0.02),
        new Vector3(0, 0.1 + reach * 0.35, a.z - 0.12 - reach * 0.3),
        new Vector3(b.x, b.y - 0.03, b.z - 0.02)
      );
      const link = new Mesh(new TubeGeometry(curve, 24, 0.003, 5), new MeshBasicMaterial({ transparent: true }));
      this.links.push(link);
      this.boardGroup.add(link);
    }
  }

  private drawPanel(game: QuestGame, pending: string | null): void {
    const { view, level } = game;
    const muted = COLORS.inkMuted;
    const lines: TextLine[] = [];
    if (view.solved) {
      lines.push(
        { text: 'Speilet er åpnet', size: 84, color: COLORS.success, display: true },
        { text: '★'.repeat(view.stars) + '☆'.repeat(3 - view.stars), size: 84, color: COLORS.star },
        { text: `${view.movesUsed} trekk · mål ${level.target}`, size: 48, color: COLORS.ink },
      );
    } else {
      const preview = pending === null ? null : `Slipp for å ${pending === 'swap' ? 'bytte' : pending === 'mirror' ? 'speile' : 'rotere'}`;
      const stuck = view.solveStatus.kind !== 'deadEnd' ? null
        : view.budgetLeft > 0 ? 'Ingen vei videre. Angre eller nullstill' : 'Tom for trekk. Angre eller nullstill';
      lines.push(
        { text: `Brett ${game.progress} · gjør rekken lik fra begge sider`, size: 44, color: muted },
        { text: `${view.budgetLeft} trekk igjen`, size: 84, color: view.budgetLeft <= 1 ? COLORS.danger : COLORS.star, display: true },
        { text: `Mål: ${level.target} trekk`, size: 48, color: muted },
        { text: stuck ?? preview ?? game.message, size: 54, color: COLORS.ink },
      );
    }
    this.panel.draw(lines, view.solved ? COLORS.success : COLORS.gold);
  }

  private drawButtons(game: QuestGame, gestures: BoardGestures, hover: ReadonlySet<ButtonId>): void {
    const { view, level } = game;
    const span = gestures.selection;
    const actions = span === null || span.from === span.to ? [] : segmentOptions(level.rules.allowedOps, span.to - span.from + 1).filter((o) => o.enabled).map((o) => o.action);
    for (const [id, button] of this.buttons) {
      button.mesh.visible =
        id === 'next' ? view.solved
        : id === 'center' ? true
        : id === 'undo' || id === 'reset' ? view.canUndo && !view.solved
        : actions.includes(id);
      const label = id === 'next' && game.isLast ? 'Spill fra start' : button.label;
      button.surface.draw([{ text: label, size: 44, color: COLORS.ink }]);
      button.mesh.material.color.setHex(hover.has(id) ? COLORS.star : COLORS.white);
    }
  }

  private addButton({ id, label, x, y, z, w }: (typeof BUTTONS)[number]): void {
    const surface = new TextSurface(Math.round(w * 2200), 132, COLORS.panel);
    const mesh = new Mesh(new PlaneGeometry(w, 0.06), new MeshBasicMaterial({ map: surface.texture, transparent: true }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, ROW_BELOW_EYES, 0);
    mesh.visible = false;
    this.root.add(mesh);
    this.buttons.set(id, { mesh, surface, label });
  }

  private makePanel(): Mesh {
    const mesh = new Mesh(new PlaneGeometry(0.98, 0.44), new MeshBasicMaterial({ map: this.panel.texture, transparent: true }));
    mesh.position.set(0, 0.52, -1.3);
    return mesh;
  }

  private makeShelf(): Mesh {
    const half = 1;
    const mesh = new Mesh(
      new RingGeometry(RADIUS - 0.06, RADIUS + 0.06, 48, 1, Math.PI / 2 - half, half * 2),
      new MeshBasicMaterial({ color: COLORS.panel, side: DoubleSide })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = -TILE / 2 - 0.012;
    return mesh;
  }

  private makePortal(): Mesh {
    const map = new TextureLoader().load('./assets/mirror-realm.webp');
    map.colorSpace = SRGBColorSpace;
    const mesh = new Mesh(new PlaneGeometry(2.6, 3.9), new MeshBasicMaterial({ map, color: COLORS.inkMuted }));
    mesh.position.set(0, 0.7, -3.2);
    return mesh;
  }

  private makeStars(): Points {
    const points: number[] = [];
    // Fast fordeling i stedet for tilfeldig, så skjermbilder kan sammenlignes.
    for (let i = 0; i < 400; i++) {
      const y = 1 - (2 * (i + 0.5)) / 400;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      points.push(Math.cos(a) * r * 12, y * 12, Math.sin(a) * r * 12);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    return new Points(geometry, new PointsMaterial({ color: COLORS.line, size: 0.05 }));
  }
}
