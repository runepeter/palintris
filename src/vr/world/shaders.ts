import { EYE, HORIZON, MOON, WATER } from './light';

const vec3 = (v: readonly number[]): string => `vec3(${v.map((x) => x.toFixed(4)).join(',')})`;

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s / .97; }
`;

/** Posisjon i verdenens egne koordinater, så «Sentrer» kan snu hele verdenen uten at noe bakes på nytt. */
const LOCAL_VIEW = /* glsl */ `
vec3 localView(vec3 p) { return p - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; }
`;

export const WAKE_COLOR = vec3([0.36, 0.95, 0.84]);

/** Tegnes én gang ved oppstart. Alfa er nordlyset som tennes ved seier. */
export const SKY_BAKE = {
  vertex: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `
varying vec3 vDir;
${NOISE}
const vec3 MOON = ${vec3(MOON)};
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.);
  // pow() med negativt grunntall er udefinert i GLSL og kan gi svarte flater på brillene.
  float facing = clamp(-d.z / max(1e-4, length(d.xz)) * .5 + .5, 0., 1.);
  facing *= facing * facing;
  vec3 horizon = mix(${vec3(HORIZON.back)}, ${vec3(HORIZON.front)}, facing);
  vec3 c = mix(horizon, vec3(.045, .17, .245), smoothstep(0., .3, up));
  c = mix(c, vec3(.018, .062, .115), smoothstep(.2, .85, up));
  float across = dot(d, normalize(vec3(.55, .35, .75))) * 3.2;
  float band = exp(-across * across);
  float dust = fbm(d * 3.1 + 4.);
  c += band * smoothstep(.3, .8, dust) * vec3(.10, .19, .24);
  c += smoothstep(.45, .85, fbm(d * 2.2 + 11.)) * vec3(.09, .06, .20);
  float moon = dot(d, MOON);
  c += vec3(.16, .3, .34) * exp((moon - 1.) * 26.) + vec3(.1, .14, .14) * exp((moon - 1.) * 260.);
  // Gjenskinnet fra portalen.
  c += vec3(.03, .17, .17) * exp((dot(d, normalize(vec3(0., .16, -1.))) - 1.) * 13.);
  float disc = smoothstep(.99895, .9991, moon);
  float dark = smoothstep(.99885, .9992, dot(d, normalize(MOON + vec3(.021, .012, .006))));
  float crescent = disc * (1. - dark);
  c = mix(c, vec3(.05, .13, .17), disc * .8);
  c = mix(c, vec3(.86, .95, .93) * (.86 + .14 * noise(d * 90.)), crescent);
  vec2 sheet = d.xz / (up + .22);
  float cloud = smoothstep(.42, .72, fbm(vec3(sheet * 1.7, 2.)) * .8 + .2 * exp(-up * 4.));
  float edge = fbm(vec3(sheet * 1.7 + MOON.xz * .12, 2.));
  vec3 cloudColor = mix(vec3(.09, .22, .29), vec3(.36, .55, .6), clamp(.25 + exp((moon - 1.) * 5.) * .8 + (.5 - edge) * .9, 0., 1.));
  c = mix(c, mix(cloudColor, horizon, exp(-up * 9.)), cloud * .78 * smoothstep(0., .1, up));
  // Leses på en sirkel, så nordlyset møter seg selv uten skjøt bak spilleren.
  vec2 turn = d.xz / max(1e-4, length(d.xz));
  float veil = fbm(vec3(turn * 3.2 + 9., up * 1.1));
  float curtain = smoothstep(.42, .8, veil) * smoothstep(.12, .34, up) * (1. - smoothstep(.55, .98, up)) * (.6 + .4 * noise(vec3(turn * 42. + 60., up * 2.)));
  // Støy på én fargetrinns bredde fjerner striper i de mørke overgangene.
  float dither = (hash(gl_FragCoord.xyz * 1.7) - .5) / 128.;
  gl_FragColor = vec4(c + dither, curtain * (1. - cloud * .6));
}`,
};

export const SKY = {
  vertex: /* glsl */ `
varying vec3 vDir;
${LOCAL_VIEW}
void main() { vDir = localView(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `
uniform samplerCube uSky;
uniform float uWake;
varying vec3 vDir;
void main() {
  vec4 s = textureCube(uSky, vDir);
  vec3 aurora = mix(vec3(.12, .75, .55), vec3(.42, .3, .85), smoothstep(.2, .75, normalize(vDir).y));
#ifdef CAPTURE
  gl_FragColor = vec4(s.rgb, s.a * .55);
#else
  gl_FragColor = vec4(s.rgb + aurora * s.a * (.1 + .75 * uWake), 1.);
#endif
}`,
};

/** Stein og blader. All lyssetting ligger i hjørnene; her kommer bare mønster og oppvåkning. */
export const SURFACE = {
  vertex: /* glsl */ `
attribute vec4 night;
attribute vec4 wake;
uniform float uTime, uWake, uReach;
varying vec4 vNight;
varying vec3 vWake;
varying vec3 vUv;
varying float vHeight;
void main() {
  vNight = night;
  vUv = vec3(uv + vec2(0., uTime * .32 * wake.a), wake.a);
  // Lyset brer seg utover fra portalen.
  float d = distance(position, vec3(0., 2.75, -9.5));
#ifdef CAPTURE
  vWake = wake.rgb;
#else
  vWake = wake.rgb * uWake * smoothstep(d - 5., d, uReach);
#endif
  vHeight = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
  fragment: /* glsl */ `
uniform sampler2D uPattern;
varying vec4 vNight;
varying vec3 vWake;
varying vec3 vUv;
varying float vHeight;
void main() {
  vec4 t = texture2D(uPattern, vUv.xy);
  float grain = mix(1., mix(t.r, t.g, vUv.z) * 2., vNight.a);
#ifdef CAPTURE
  if (vHeight < ${WATER.toFixed(3)}) discard;
  gl_FragColor = vec4(vNight.rgb * grain, dot(vWake, vec3(.33)));
#else
  gl_FragColor = vec4((vNight.rgb + vWake) * grain, 1.);
#endif
}`,
};

export const WATER_SURFACE = {
  vertex: /* glsl */ `
varying vec3 vView;
varying vec2 vAt;
${LOCAL_VIEW}
void main() { vView = localView(position); vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `
uniform samplerCube uMirror;
uniform sampler2D uPattern;
uniform float uTime, uWake;
varying vec3 vView;
varying vec2 vAt;
void main() {
  vec2 a = texture2D(uPattern, vAt * .17 + uTime * vec2(.007, .011)).ba;
  vec2 b = texture2D(uPattern, vAt.yx * .29 - uTime * vec2(.012, .006)).ba;
  vec2 ripple = a + b - 1.;
  vec3 v = normalize(vView);
  float steep = -v.y;
  // Bølger strekker speilbildet mest i høyden, slik det gjør på en rolig sjø.
  vec4 seen = textureCube(uMirror, v + vec3(ripple.x * .05, ripple.y * .16 * (.35 + steep), ripple.y * .03));
  float mirror = .3 + .7 * pow(clamp(1. - steep, 0., 1.), 2.5);
  vec3 deep = vec3(.012, .075, .095) + ripple.x * vec3(.01, .035, .04);
  vec3 c = mix(deep, seen.rgb, mirror);
  c += seen.a * uWake * mirror * ${WAKE_COLOR} * .75;
  // Myk kant der plattformen møter vannet.
  float rim = length(vAt) - 3.35;
  c += vec3(.02, .1, .1) * exp(-rim * rim * 5.) * (.8 + ripple.y) * (1. + 1.5 * uWake);
  gl_FragColor = vec4(c, 1.);
}`,
};

export const PORTAL_VIEW = {
  vertex: /* glsl */ `
varying vec3 vView;
varying vec2 vAt;
${LOCAL_VIEW}
void main() { vView = localView(position); vAt = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `
uniform sampler2D uBeyond, uPattern;
uniform float uTime, uWake, uRadius;
uniform vec3 uCentre;
varying vec3 vView;
varying vec2 vAt;
const float DEPTH = 16., SEAT = 9.5;
void main() {
  // Bildet ligger langt bak ringen. Flytter hodet seg, ser en lenger inn, som gjennom et vindu.
  vec2 hit = vAt * uRadius + vView.xy / max(.1, -vView.z) * DEPTH;
#ifdef CAPTURE
  // Speilbildet ses fra øyets speiling under vannet. Uten dette havner motivet utenfor bildet.
  const float EYE = ${(2 * WATER - EYE).toFixed(3)};
#else
  const float EYE = ${EYE.toFixed(3)};
#endif
  vec2 seated = vec2(0., uCentre.y - EYE) * DEPTH / SEAT;
  vec2 at = (hit - seated) / (uRadius * (SEAT + DEPTH) / SEAT * 1.1);
  vec2 drift = texture2D(uPattern, vAt * .22 + uTime * .008).ba - .5;
  vec3 c = texture2D(uBeyond, at * .5 + .5 + drift * .018).rgb;
  float r = length(vAt);
  c = c * (.62 + .75 * uWake) + vec3(.16, .5, .48) * smoothstep(.72, 1., r) * (.45 + .8 * uWake) + ${WAKE_COLOR} * uWake * .1;
#ifdef CAPTURE
  gl_FragColor = vec4(c, .75);
#else
  gl_FragColor = vec4(c, 1.);
#endif
}`,
};

/** Glorier, ildfluer og stjerner. Størrelsen er i meter, så den er lik i begge øyne og på skjerm. */
export const GLIMMER = {
  vertex: /* glsl */ `
attribute vec3 tint;
attribute vec3 trait;
uniform float uTime, uWake, uPixels;
varying vec3 vTint;
void main() {
  float phase = trait.z;
  vec3 p = position + trait.y * vec3(sin(uTime * .31 + phase), .7 * sin(uTime * .43 + phase * 1.7), cos(uTime * .27 + phase * 2.3));
  vec4 eye = modelViewMatrix * vec4(p, 1.);
  float alive = trait.y > 0. ? .65 + .35 * sin(uTime * .8 + phase * 3.) : 1.;
  vTint = tint * alive * (1. + .5 * uWake);
  gl_Position = projectionMatrix * eye;
  gl_PointSize = trait.x * (1. + .25 * uWake) * projectionMatrix[1][1] * uPixels * .5 / max(.1, -eye.z);
}`,
  fragment: /* glsl */ `
varying vec3 vTint;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float f = max(0., 1. - dot(p, p));
  gl_FragColor = vec4(vTint * f * f * f, 1.);
}`,
};
