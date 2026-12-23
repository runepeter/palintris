import { Matrix4, Raycaster, Vector2, Vector3, type Camera, type WebGLRenderer } from 'three';
import type { HandId } from './gestures';

export interface Pointer {
  readonly hand: HandId;
  readonly origin: Vector3;
  readonly direction: Vector3;
  /** Der hånden griper: mellom tommel og pekefinger, eller grepet på kontrolleren. */
  readonly grasp: Vector3 | null;
  /** Avstand mellom tommel og pekefinger. Null for kontrollere og skjerm. */
  readonly gap: number;
  /** Én 4×4-matrise per ledd, eller null når hånden ikke er sporet. */
  readonly joints: Float32Array | null;
}

export interface InputEvents {
  /** Sann bare når hånden nå holder en stein. */
  press(pointer: Pointer): boolean;
  release(hand: HandId, at?: Pointer): void;
  cancel(): void;
}

type Press = 'select' | 'squeeze';

export const HAND_JOINTS = 25;

/** Grepet slipper først når fingrene er flere centimeter fra hverandre, og da har punktet mellom dem flyttet seg. */
const OPENING = 0.012;

/** Mangler i typene, men gir alle leddene i ett kall uten nye objekter per bilde. */
type PoseFrame = XRFrame & { fillPoses?(spaces: Iterable<XRSpace>, base: XRSpace, out: Float32Array): boolean };

const MATRIX = 16;
/** Rekkefølgen på leddene er fast i WebXR Hand Input. */
const THUMB_TIP = 4;
const INDEX_TIP = 9;

const isHand = (h: XRHandedness): h is HandId => h === 'left' || h === 'right';

/** WebXR gir null for det som mangler eller ikke kan spores, selv om typene bare nevner undefined. */
const known = <T>(value: T | null | undefined): T | null => value ?? null;

const position = (pose: XRPose | null): Vector3 | null =>
  pose === null ? null : new Vector3().setFromMatrixPosition(new Matrix4().fromArray(pose.transform.matrix));

const jointPosition = (joints: Float32Array, joint: number): Vector3 => new Vector3().fromArray(joints, joint * MATRIX + 12);

/** Leser hender og kontrollere fra WebXR. */
export class XrInput {
  readonly pointers = new Map<HandId, Pointer>();
  private readonly pressed = new Map<HandId, Press>();
  private readonly firm = new Map<HandId, Pointer>();
  private readonly jointBuffers = { left: new Float32Array(HAND_JOINTS * MATRIX), right: new Float32Array(HAND_JOINTS * MATRIX) };
  private session: XRSession | null = null;

  constructor(private readonly renderer: WebGLRenderer, private readonly events: InputEvents) {}

  attach(session: XRSession): void {
    this.session = session;
    for (const kind of ['select', 'squeeze'] as const) {
      session.addEventListener(`${kind}start`, (e: XRInputSourceEvent) => this.start(e, kind));
      // `select` kommer bare når grepet fullføres. `selectend` alene betyr avbrutt, for eksempel mistet sporing.
      session.addEventListener(kind, (e: XRInputSourceEvent) => this.finish(e.inputSource, kind, true));
      session.addEventListener(`${kind}end`, (e: XRInputSourceEvent) => this.finish(e.inputSource, kind, false));
    }
    session.addEventListener('inputsourceschange', (e) => {
      if (e.removed.length > 0) this.cancel();
    });
    session.addEventListener('visibilitychange', () => {
      if (session.visibilityState !== 'visible') this.cancel();
    });
    session.addEventListener('end', () => {
      this.cancel();
      this.pointers.clear();
      this.session = null;
    });
  }

  sample(frame: XRFrame): void {
    this.pointers.clear();
    const space = this.renderer.xr.getReferenceSpace();
    if (this.session === null || space === null || this.session.visibilityState !== 'visible') return;
    for (const source of this.session.inputSources) {
      if (!isHand(source.handedness)) continue;
      const pointer = this.read(frame, space, source, source.handedness);
      if (pointer !== null) this.pointers.set(source.handedness, this.steady(pointer));
      else if (this.pressed.has(source.handedness)) this.cancel();
    }
  }

  private steady(pointer: Pointer): Pointer {
    const firm = this.firm.get(pointer.hand);
    if (firm === undefined || !this.pressed.has(pointer.hand)) return pointer;
    const lostFingers = pointer.grasp === null && firm.grasp !== null;
    if (lostFingers || pointer.gap > firm.gap + OPENING) return { ...firm, joints: pointer.joints };
    this.firm.set(pointer.hand, { ...pointer, gap: Math.min(pointer.gap, firm.gap) });
    return pointer;
  }

  pulse(hand: HandId, strength: number, ms: number): void {
    const source = [...(this.session?.inputSources ?? [])].find((s) => s.handedness === hand);
    const actuator = source?.gamepad?.hapticActuators?.[0] as { pulse?: (v: number, ms: number) => Promise<boolean> } | undefined;
    void actuator?.pulse?.(strength, ms);
  }

  private read(frame: XRFrame, space: XRReferenceSpace, source: XRInputSource, hand: HandId): Pointer | null {
    const pose = known(frame.getPose(source.targetRaySpace, space));
    if (pose === null) return null;
    const matrix = new Matrix4().fromArray(pose.transform.matrix);
    let joints: Float32Array | null = null;
    let gap = 0;
    const grip = known(source.gripSpace);
    const fingers = known(source.hand);
    let grasp = grip === null ? null : position(known(frame.getPose(grip, space)));
    if (fingers !== null) {
      const buffer = this.jointBuffers[hand];
      joints = (frame as PoseFrame).fillPoses?.(fingers.values(), space, buffer) === true ? buffer : null;
      grasp = null;
      if (joints !== null) {
        const thumb = jointPosition(joints, THUMB_TIP);
        const index = jointPosition(joints, INDEX_TIP);
        gap = thumb.distanceTo(index);
        grasp = thumb.add(index).multiplyScalar(0.5);
      }
    }
    return {
      hand, grasp, gap, joints,
      origin: new Vector3().setFromMatrixPosition(matrix),
      direction: new Vector3(0, 0, -1).transformDirection(matrix),
    };
  }

  private start({ inputSource, frame }: XRInputSourceEvent, kind: Press): void {
    const hand = inputSource.handedness;
    const space = this.renderer.xr.getReferenceSpace();
    if (!isHand(hand) || this.pressed.has(hand) || space === null || this.session?.visibilityState !== 'visible') return;
    const pointer = this.read(frame, space, inputSource, hand);
    if (pointer === null) return;
    if (!this.events.press(pointer)) return;
    this.pressed.set(hand, kind);
    this.firm.set(hand, pointer);
  }

  private finish(source: XRInputSource, kind: Press, completed: boolean): void {
    const hand = source.handedness;
    if (!isHand(hand) || this.pressed.get(hand) !== kind) return;
    if (!completed) return this.cancel();
    this.pressed.delete(hand);
    this.events.release(hand);
  }

  private cancel(): void {
    this.pressed.clear();
    this.events.cancel();
  }
}

/** Mus eller finger på skjermen virker som én hånd med stråle, for spill og utvikling uten briller. */
export class ScreenInput {
  pointer: Pointer | null = null;
  private down: number | null = null;

  constructor(canvas: HTMLCanvasElement, camera: Camera, enabled: () => boolean, events: InputEvents) {
    const read = (e: PointerEvent): Pointer => {
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      const at = { x: ((e.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((e.clientY - box.top) / box.height) * 2 };
      ray.setFromCamera(new Vector2(at.x, at.y), camera);
      return { hand: 'right', origin: ray.ray.origin, direction: ray.ray.direction, grasp: null, gap: 0, joints: null };
    };
    canvas.addEventListener('pointermove', (e) => {
      if (enabled() && (this.down === null || this.down === e.pointerId)) this.pointer = read(e);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!enabled() || this.down !== null || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      this.down = e.pointerId;
      this.pointer = read(e);
      events.press(this.pointer);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (this.down !== e.pointerId) return;
      this.down = null;
      this.pointer = read(e);
      events.release('right', this.pointer);
    });
    // Kommer også etter pointerup, men da er `down` allerede tømt.
    for (const lost of ['pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(lost, (e) => {
        if (this.down !== e.pointerId) return;
        this.down = null;
        events.cancel();
      });
    }
  }
}
