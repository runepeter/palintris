import {
  AddEquation, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, CubeCamera, CustomBlending, DataTexture, DoubleSide,
  Group, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, Points, RepeatWrapping, RGBAFormat, Scene, ShaderMaterial, SphereGeometry,
  Vector3, Vector4, WebGLCubeRenderTarget, ZeroFactor, type IUniform, type Object3D, type Texture, type WebGLRenderer,
} from 'three';
import { PORTAL, WATER } from './light';
import { fbm, random } from './noise';
import { buildScenery, type Glimmer } from './scenery';
import { GLIMMER, PORTAL_VIEW, SKY, SKY_BAKE, SURFACE, WATER_SURFACE } from './shaders';
import { Wake } from './wake';

const SKY_SIZE = 1024;
const MIRROR_SIZE = 512;
/** Øyehøyde der speilbildet i vannet bakes. Sittende og stående er nær nok på rolig vann. */
const EYE = 1.35;
const STARS = 1500;

/** Speilets indre i webspillets bakgrunn, så portalen åpner seg mot stedet Sir kjenner. */
export const loadBeyond = async (): Promise<CanvasTexture | null> => {
  const image = new Image();
  image.src = './assets/mirror-realm.webp';
  try {
    await image.decode();
  } catch {
    // Verdenen og spillet virker uten bildet; portalen lyser da bare av seg selv.
    return null;
  }
  const el = document.createElement('canvas');
  el.width = el.height = 512;
  el.getContext('2d')?.drawImage(image, 512 - 186, 420 - 186, 372, 372, 0, 0, 512, 512);
  return new CanvasTexture(el);
};

/** R er stein, G er rennende vann, B og A er bølger. */
const makePattern = (): DataTexture => {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const swell = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) swell[y * n + x] = fbm((x / n) * 5, (y / n) * 5, 3, 3, 5);
  const at = (x: number, y: number): number => swell[((y + n) % n) * n + ((x + n) % n)] ?? 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [u, v] = [x / n, y / n];
    const crack = Math.min(1, Math.abs(fbm(u * 4, v * 4, 9, 3, 4) - 0.5) * 16);
    const stone = 0.53 + (fbm(u * 7, v * 7, 1, 3, 7) - 0.5) * 0.3 + (fbm(u * 40, v * 40, 2, 2, 40) - 0.5) * 0.3 - (1 - crack) * 0.11;
    const stream = 0.5 + (fbm(u * 14, v * 2, 5, 3, 14, 2) - 0.5) * 1.3;
    data.set([stone, stream, 0.5 + (at(x + 1, y) - at(x - 1, y)) * 9, 0.5 + (at(x, y + 1) - at(x, y - 1)) * 9].map((c) => Math.min(255, Math.max(0, c * 255))), (y * n + x) * 4);
  }
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
};

const makeGlimmers = (glimmers: readonly Glimmer[]): BufferGeometry => {
  const rnd = random(7);
  const stars: Glimmer[] = Array.from({ length: STARS }, () => {
    const y = 0.06 + rnd() * 0.94;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    const power = 0.18 + 0.82 * rnd() ** 5;
    const warm = rnd();
    return { at: [Math.cos(a) * r * 165, y * 165, Math.sin(a) * r * 165], color: [(0.72 + 0.28 * warm) * power, 0.92 * power, (1 - 0.2 * warm) * power], size: 0.55 + 0.75 * power, drift: 0 };
  });
  const all = [...glimmers, ...stars];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(all.flatMap((s) => [...s.at])), 3));
  g.setAttribute('tint', new BufferAttribute(new Float32Array(all.flatMap((s) => [...s.color])), 3));
  g.setAttribute('trait', new BufferAttribute(new Float32Array(all.flatMap((s, i) => [s.size, s.drift, i * 1.7])), 3));
  return g;
};

/**
 * Omgivelsene i ekte meter med gulv på y = 0. Himmel, lys og speilbilde bakes ved oppstart,
 * så hvert bilde koster seks tegnekall per øye.
 */
export class World {
  readonly root = new Group();
  private readonly wake: Wake;
  private readonly shared: Record<'uTime' | 'uWake' | 'uReach' | 'uPixels', IUniform<number>> = { uTime: { value: 0 }, uWake: { value: 0 }, uReach: { value: 0 }, uPixels: { value: 1 } };

  constructor(renderer: WebGLRenderer, beyond: Texture | null, private readonly reducedMotion: boolean) {
    this.wake = new Wake(reducedMotion);
    const pattern = makePattern();
    const sky = this.bakeSky(renderer);
    const mirror = new WebGLCubeRenderTarget(MIRROR_SIZE, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const { shared } = this;
    const scenery = buildScenery();
    const material = (source: { readonly vertex: string; readonly fragment: string }, uniforms: Record<string, IUniform>): ShaderMaterial =>
      new ShaderMaterial({ vertexShader: source.vertex, fragmentShader: source.fragment, uniforms: { ...shared, ...uniforms } });

    const stone = new Mesh(scenery.stone, material(SURFACE, { uPattern: { value: pattern } }));
    const leaves = new Mesh(scenery.leaves, material(SURFACE, { uPattern: { value: pattern } }));
    leaves.material.side = DoubleSide;
    const portal = new Mesh(
      new CircleGeometry(PORTAL.inner + 0.02, 64).translate(PORTAL.x, PORTAL.y, PORTAL.z),
      material(PORTAL_VIEW, { uBeyond: { value: beyond }, uPattern: { value: pattern }, uRadius: { value: PORTAL.inner }, uCentre: { value: new Vector3(PORTAL.x, PORTAL.y, PORTAL.z) } })
    );
    const water = new Mesh(new CircleGeometry(175, 64).rotateX(-Math.PI / 2).translate(0, WATER, 0), material(WATER_SURFACE, { uMirror: { value: mirror.texture }, uPattern: { value: pattern } }));
    const dome = new Mesh(new SphereGeometry(200, 32, 16), material(SKY, { uSky: { value: sky } }));
    dome.material.side = BackSide;
    const glimmers = new Points(makeGlimmers(scenery.glimmers), material(GLIMMER, {}));
    // Alfa holdes urørt: i speilbildet bærer den oppvåkningen, på skjermen ville den gjort siden gjennomsiktig.
    Object.assign(glimmers.material, { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    const viewport = new Vector4();
    glimmers.onBeforeRender = (r): void => {
      shared.uPixels.value = r.getCurrentViewport(viewport).w;
      glimmers.material.uniformsNeedUpdate = true;
    };

    // Det nærmeste først, himmelen sist, så skjulte punkter aldri fargelegges.
    [stone, leaves, portal, water, dome, glimmers].forEach((part: Object3D, i) => {
      part.renderOrder = i + 1;
      part.frustumCulled = false;
      this.root.add(part);
    });
    this.bakeMirror(renderer, mirror, water, [stone.material, leaves.material, portal.material, dome.material]);
  }

  /** Verdenen flyttes og snus med bordet, men aldri i høyden: gulvet skal ligge der gulvet er. */
  follow(table: Object3D): void {
    this.root.position.set(table.position.x, 0, table.position.z);
    this.root.rotation.y = table.rotation.y;
  }

  get awake(): number {
    return this.wake.level;
  }

  portalAt(): Vector3 {
    this.root.updateMatrixWorld();
    return this.root.localToWorld(new Vector3(PORTAL.x, PORTAL.y, PORTAL.z));
  }

  update(solved: boolean, dt: number): void {
    this.wake.step(solved, dt);
    this.shared.uWake.value = this.wake.level;
    this.shared.uReach.value = this.wake.reach;
    if (!this.reducedMotion) this.shared.uTime.value += dt;
  }

  private bakeSky(renderer: WebGLRenderer): Texture {
    const target = new WebGLCubeRenderTarget(SKY_SIZE, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const paint = new ShaderMaterial({ vertexShader: SKY_BAKE.vertex, fragmentShader: SKY_BAKE.fragment, side: BackSide });
    const ball = new Mesh(new SphereGeometry(10, 32, 16), paint);
    const scene = new Scene();
    scene.add(ball);
    new CubeCamera(0.1, 50, target).update(renderer, scene);
    ball.geometry.dispose();
    paint.dispose();
    return target.texture;
  }

  /** Verdenen snus på hodet om vannflaten og fotograferes fra spillerens øyne. Da stemmer speilbildet uten å tegne alt to ganger. */
  private bakeMirror(renderer: WebGLRenderer, target: WebGLCubeRenderTarget, water: Mesh, materials: readonly ShaderMaterial[]): void {
    const scene = new Scene();
    scene.add(this.root);
    this.root.scale.y = -1;
    this.root.position.y = 2 * WATER;
    water.visible = false;
    const capture = (on: boolean): void => materials.forEach((m) => {
      m.defines = on ? { CAPTURE: '' } : {};
      m.needsUpdate = true;
    });
    capture(true);
    const camera = new CubeCamera(0.1, 400, target);
    camera.position.y = EYE;
    camera.update(renderer, scene);
    capture(false);
    water.visible = true;
    this.root.scale.y = 1;
    this.root.position.y = 0;
    this.root.removeFromParent();
  }
}
