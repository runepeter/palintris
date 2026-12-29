import {
  Group, InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Quaternion, Raycaster, Scene, SphereGeometry,
  Vector3, WebGLRenderer, CylinderGeometry,
} from 'three';
import { audio } from '../audio/sound';
import { getCampaignLevel } from '../content/campaign';
import type { Command } from '../core/commands';
import { createSolverPort } from '../scenes/services';
import { COLORS } from '../theme/theme';
import { rayToArc, slotAt, slotPose, tileFor, toArc, type ArcPoint } from './arc';
import { FrameMeter } from './frameMeter';
import { BoardGestures, type HandId } from './gestures';
import { QUEST_LEVELS, QuestGame } from './game';
import { HAND_JOINTS, ScreenInput, XrInput, type InputEvents, type Pointer } from './input';
import { Table, type ButtonId } from './table';
import { loadStoneFaces } from './textures';
import { loadBeyond, World } from './world/world';
import type { VrHook } from './hookTypes';

const HEAD_HEIGHT = 1.2;
/** Skjermen må vise både panelet og knappene samtidig; i VR snur spilleren hodet. */
const SCREEN_FOV = 80;
/** Andel av steinens bredde. Romsligere enn steinen, for håndsporing bommer oftere enn en kontroller. */
const NEAR_STONE = 0.7;
const NEAR_BUTTON = 0.05;

const params = new URLSearchParams(window.location.search);

const element = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Mangler #${id}`);
  return el as T;
};

type Hit = { readonly kind: 'stone'; readonly slot: number; readonly near: boolean } | { readonly kind: 'button'; readonly id: ButtonId };

const start = async (): Promise<void> => {
  const status = element<HTMLParagraphElement>('status');
  const enter = element<HTMLButtonElement>('enter');
  const device = import.meta.env.DEV && params.has('emulator') ? (await import('./emulator')).installEmulator() : null;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [faces, beyond] = await Promise.all([
    loadStoneFaces([...new Set(QUEST_LEVELS.flatMap((id) => getCampaignLevel(id)?.tiles.map((t) => t.symbol) ?? []))]),
    loadBeyond(),
  ]);

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  // Steinene ytterst i buen må forbli lesbare, så kantene får bare lett reduksjon.
  renderer.xr.setFoveation(0.3);
  document.body.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(SCREEN_FOV, 1, 0.05, 220);
  const aimCamera = (): void => {
    camera.position.set(0, HEAD_HEIGHT, 0);
    camera.lookAt(0, HEAD_HEIGHT - 0.12, -0.6);
  };
  aimCamera();
  scene.add(camera);
  const table = new Table(scene, faces, reducedMotion);
  const world = new World(renderer, beyond, reducedMotion);
  scene.add(world.root);
  /** Verdenen følger bordet, så portalen alltid står rett bak steinene. */
  const settle = (position: Vector3, facing: Quaternion): void => {
    table.place(position, facing);
    world.follow(table.root);
  };
  settle(camera.position, new Quaternion());

  const worker = new Worker(new URL('../core/solver.worker.ts', import.meta.url), { type: 'module' });
  const game = new QuestGame(createSolverPort(worker));
  const gestures = new BoardGestures({ count: () => game.view.tiles.length, allowed: () => game.level.rules.allowedOps, segmentLength: () => game.level.rules.segmentLength });
  const near = new Map<HandId, boolean>();
  const raycaster = new Raycaster();
  let recenter = false;

  const local = (v: Vector3): Vector3 => table.root.worldToLocal(v.clone());
  const rayPoint = (p: Pointer): ArcPoint | null => {
    const origin = local(p.origin);
    return rayToArc(origin, local(p.origin.clone().add(p.direction)).sub(origin));
  };
  const visibleButtons = (): [ButtonId, Mesh][] => [...table.buttons].filter(([, b]) => b.mesh.visible).map(([id, b]) => [id, b.mesh]);

  const hitTest = (p: Pointer): Hit | null => {
    const count = game.view.tiles.length;
    if (p.grasp !== null) {
      const g = local(p.grasp);
      const slot = slotAt(toArc(g), count);
      if (slot !== null) {
        const home = slotPose(slot, count);
        if (g.distanceTo(new Vector3(home.x, home.y, home.z)) <= tileFor(count) * NEAR_STONE) return { kind: 'stone', slot, near: true };
      }
      for (const [id, mesh] of visibleButtons()) {
        const { width } = (mesh.geometry as unknown as { parameters: { width: number } }).parameters;
        const b = mesh.worldToLocal(p.grasp.clone());
        if (Math.abs(b.x) <= width / 2 && Math.abs(b.y) <= 0.04 && Math.abs(b.z) <= NEAR_BUTTON) return { kind: 'button', id };
      }
    }
    raycaster.set(p.origin, p.direction);
    const buttons = visibleButtons();
    const hit = raycaster.intersectObjects(buttons.map(([, m]) => m), false)[0];
    const button = buttons.find(([, m]) => m === hit?.object);
    if (button !== undefined) return { kind: 'button', id: button[0] };
    const at = rayPoint(p);
    const slot = at === null || Math.abs(at.y) > tileFor(count) * NEAR_STONE ? null : slotAt(at, count);
    return slot === null ? null : { kind: 'stone', slot, near: false };
  };

  const play = (cmd: Command, hand: HandId | null = null): void => {
    if (!game.play(cmd)) {
      audio.playError();
      table.shake(cmd);
      if (hand !== null) xr.pulse(hand, 0.8, 90);
      return;
    }
    if (game.reward !== null) for (const id of ['left', 'right'] as const) xr.pulse(id, game.reward.solved ? 0.9 : 0.6, game.reward.solved ? 260 : 80);
    else if (hand !== null) xr.pulse(hand, 0.4, 35);
    if (game.view.solved) audio.playAchievement();
    else if (game.reward !== null) audio.playPalindrome();
    else if (cmd.type === 'swap') audio.playSwap();
    else if (cmd.type === 'rotate') audio.playRotate();
    else if (cmd.type === 'mirror') audio.playMirror();
    else audio.playUndo();
  };

  const pressButton = (id: ButtonId, hand: HandId): void => {
    if (id === 'center') recenter = true;
    else if (id === 'next') {
      gestures.cancel();
      game.next();
      audio.playClick();
    } else if (id === 'undo' || id === 'reset') {
      gestures.cancel();
      play({ type: id }, hand);
    } else {
      const cmd = gestures.act(id);
      if (cmd !== null) play(cmd, hand);
    }
  };

  const pointOf = (p: Pointer, isNear: boolean): ArcPoint | null => (isNear && p.grasp !== null ? toArc(local(p.grasp)) : rayPoint(p));

  const events: InputEvents = {
    press: (p): boolean => {
      const hit = hitTest(p);
      if (hit === null) return false;
      if (hit.kind === 'button') {
        pressButton(hit.id, p.hand);
        return false;
      }
      const point = pointOf(p, hit.near);
      if (point === null || game.view.solved) return false;
      const result = gestures.grab(p.hand, hit.slot, point);
      if (result === 'held') {
        near.set(p.hand, hit.near);
        audio.playSelect();
        xr.pulse(p.hand, 0.25, 20);
      } else game.say(result === 'taken' ? 'Den steinen holder du allerede' : 'Her kan du bare bytte naboer, én stein om gangen');
      return result === 'held';
    },
    release: (hand, at): void => {
      const last = at === undefined ? null : pointOf(at, near.get(hand) === true);
      if (last !== null) gestures.move(hand, last);
      const outcome = gestures.release(hand);
      if (outcome === 'dropped') game.say('Slipp steinen over en nabo');
      else if (outcome !== null) play(outcome, hand);
      else if (gestures.selection !== null) {
        const { from, to } = gestures.selection;
        game.say(from === to ? 'Velg en stein til' : 'Velg hva utsnittet skal gjøre');
      }
    },
    cancel: () => gestures.cancel(),
  };
  const xr = new XrInput(renderer, events);
  const screen = new ScreenInput(renderer.domElement, camera, () => !renderer.xr.isPresenting, events);

  const hands = new InstancedMesh(new SphereGeometry(0.008, 8, 6), new MeshBasicMaterial({ color: COLORS.inkMuted }), HAND_JOINTS * 2);
  hands.frustumCulled = false;
  const wands = new Map<HandId, Group>((['left', 'right'] as const).map((hand) => {
    const wand = new Group();
    const ray = new Mesh(new CylinderGeometry(0.0015, 0.0015, 0.5, 6), new MeshBasicMaterial({ color: COLORS.glow, transparent: true, opacity: 0.5 }));
    ray.rotation.x = -Math.PI / 2;
    ray.position.z = -0.25;
    wand.add(ray, new Mesh(new SphereGeometry(0.018, 12, 8), new MeshBasicMaterial({ color: COLORS.gold })));
    wand.visible = false;
    scene.add(wand);
    return [hand, wand];
  }));
  scene.add(hands);

  const drawHands = (): void => {
    let n = 0;
    for (const [hand, wand] of wands) {
      const p = xr.pointers.get(hand);
      wand.visible = p !== undefined;
      if (p === undefined) continue;
      wand.position.copy(p.origin);
      wand.quaternion.setFromUnitVectors(new Vector3(0, 0, -1), p.direction);
      const [ray, knob] = wand.children;
      if (ray !== undefined) ray.visible = near.get(hand) !== true || !gestures.held.some((g) => g.hand === hand);
      if (knob !== undefined) knob.visible = p.joints === null;
      if (p.joints === null) continue;
      hands.instanceMatrix.array.set(p.joints, n * 16);
      n += HAND_JOINTS;
    }
    hands.count = n;
    hands.instanceMatrix.needsUpdate = true;
  };

  const resize = (): void => {
    if (renderer.xr.isPresenting) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    // Smale skjermer må fortsatt vise hele buen.
    const half = Math.tan((SCREEN_FOV * Math.PI) / 360);
    camera.fov = camera.aspect >= 1.2 ? SCREEN_FOV : (Math.atan(half * (1.2 / camera.aspect)) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();

  // Kameraet følger hodet i VR og blir ellers stående i siste hoderetning.
  renderer.xr.addEventListener('sessionend', () => {
    aimCamera();
    resize();
    settle(camera.position, new Quaternion());
    enter.disabled = false;
  });

  /** Et grep regnes i bordets koordinater, så det må slippes før bordet flyttes. */
  const placeAt = (position: Vector3, facing: Quaternion): void => {
    gestures.cancel();
    settle(position, facing);
    recenter = false;
  };

  let previous = 0;
  const meter = params.has('fps') ? new FrameMeter() : null;
  renderer.setAnimationLoop((time, frame?: XRFrame) => {
    // Brillene og siden har hver sin bildeklokke, så tiden kan gå bakover når VR avsluttes.
    const dt = Math.max(0, Math.min((time - previous) / 1000, 0.1));
    previous = time;
    if (frame !== undefined) {
      xr.sample(frame);
      const space = renderer.xr.getReferenceSpace();
      const pose = recenter && space !== null ? frame.getViewerPose(space) ?? null : null;
      if (pose !== null) {
        const { position: p, orientation: q } = pose.transform;
        placeAt(new Vector3(p.x, p.y, p.z), new Quaternion(q.x, q.y, q.z, q.w));
      }
    } else if (recenter) placeAt(camera.position, new Quaternion());
    const active = renderer.xr.isPresenting ? [...xr.pointers.values()] : screen.pointer === null ? [] : [screen.pointer];
    const hoverStones = new Set<number>();
    const hoverButtons = new Set<ButtonId>();
    for (const p of active) {
      if (gestures.held.some((g) => g.hand === p.hand)) {
        const point = pointOf(p, near.get(p.hand) === true);
        if (point !== null) gestures.move(p.hand, point);
      } else {
        const hit = hitTest(p);
        if (hit?.kind === 'stone') hoverStones.add(hit.slot);
        else if (hit?.kind === 'button') hoverButtons.add(hit.id);
      }
    }
    meter?.tick(time);
    table.update(game, gestures, hoverStones, hoverButtons, dt, meter?.text(renderer.info.render.calls) ?? '');
    world.update(game.view.solved, dt);
    drawHands();
    renderer.render(scene, camera);
  });

  renderer.domElement.addEventListener('webglcontextlost', () => {
    status.textContent = 'Bildet stoppet. Last siden på nytt.';
  });

  const supported = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false) ?? false;
  enter.hidden = !supported;
  status.textContent = supported ? 'Sett deg godt til rette før du starter.' : 'VR er ikke tilgjengelig her. Prøv med mus, eller åpne siden i nettleseren på brillene.';
  const enterVr = (): void => {
    enter.disabled = true;
    const request = navigator.xr?.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    void (async (): Promise<void> => {
      try {
        const session = await request;
        if (session === undefined) return;
        gestures.cancel();
        xr.attach(session);
        try {
          await renderer.xr.setSession(session);
        } catch (e) {
          await session.end();
          throw e;
        }
        renderer.xr.getReferenceSpace()?.addEventListener('reset', () => { recenter = true; });
        recenter = true;
      } catch {
        enter.disabled = false;
        status.textContent = 'Fikk ikke startet VR. Prøv igjen.';
      }
    })();
  };
  enter.addEventListener('click', enterVr);
  // Finnes bare i den installerte appen. Der teller trykket på ikonet som brukerens ja til VR.
  if (supported && 'getDigitalGoodsService' in window) enterVr();

  if (import.meta.env.DEV) {
    const toScreen = (v: Vector3): { x: number; y: number } => {
      const p = v.clone().project(camera);
      return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
    };
    window.__palintrisVr = {
      device,
      levelId: () => game.level.id,
      view: () => game.view,
      message: () => game.message,
      selection: () => gestures.selection,
      held: () => gestures.held.length,
      slot: (i) => ({ ...table.slotWorld(i, game.view.tiles.length) }),
      slotScreen: (i) => toScreen(table.slotWorld(i, game.view.tiles.length)),
      button: (id): ReturnType<VrHook['button']> => {
        const mesh = table.buttons.get(id)?.mesh;
        if (mesh === undefined) throw new Error(`Mangler knappen ${id}`);
        const p = mesh.getWorldPosition(new Vector3());
        return { x: p.x, y: p.y, z: p.z, visible: mesh.visible, screen: toScreen(p) };
      },
      world: () => ({ floor: world.root.position.y, portal: { ...world.portalAt() }, awake: world.awake }),
      drawCalls: () => renderer.info.render.calls,
      triangles: () => renderer.info.render.triangles,
    };
  }
};

void start().catch(() => {
  element('status').textContent = 'Spillet kunne ikke starte. Last siden på nytt.';
});
