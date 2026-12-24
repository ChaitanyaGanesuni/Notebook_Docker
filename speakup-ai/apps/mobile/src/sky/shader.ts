/** One full-screen triangle; everything is painted in the fragment shader. */
export const VERTEX = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

/**
 * A horizon made of voice lines under a sky that brightens as you speak.
 * All distances are in points, so it looks the same on every screen density.
 */
export const FRAGMENT = `
precision highp float;
uniform vec2 uSize;      // points
uniform float uScale;    // pixels per point
uniform float uTravel;   // how far the waves have moved; grows faster when someone speaks
uniform float uLevel;    // loudness now, 0..1
uniform float uMe;       // 0..1, the learner is speaking
uniform float uPartner;  // 0..1, the partner is speaking
uniform float uThink;    // 0..1, waiting for an answer
uniform vec2 uSun;       // points from the top left
uniform float uSunSize;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uLow;
uniform vec3 uGround;
uniform vec3 uGlow;
uniform float uLineAlpha;

const vec3 CORAL = vec3(1.0, 0.36, 0.22);
const vec3 AMBER = vec3(1.0, 0.72, 0.33);
const vec3 AQUA = vec3(0.36, 0.86, 0.84);
const vec3 AZURE = vec3(0.24, 0.56, 0.98);

float hash(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  float up = clamp(at.y / uSun.y, 0.0, 1.0);
  vec3 sky = mix(uTop, uMid, smoothstep(0.0, 0.62, up));
  sky = mix(sky, uLow, smoothstep(0.45, 1.0, up));

  // Light around the sun: warm for the learner, cool while the partner has the word.
  vec3 light = mix(uGlow, mix(AQUA, AZURE, 0.35), uPartner * 0.85);
  vec2 d = (at - uSun) / vec2(1.25, 1.0);
  float far = length(d);
  float swell = 1.0 + 0.55 * uLevel * uMe + 0.18 * uPartner;
  float halo = exp(-far / (uSunSize * 1.15 * swell));
  float wide = exp(-abs(at.y - uSun.y) / (uSize.y * 0.13 * swell)) * exp(-abs(at.x - uSun.x) / (uSize.x * 0.62));
  float glow = halo * (0.75 + 0.5 * uLevel * uMe) + wide * (0.42 + 0.3 * uMe);

  // Under the horizon the light lies on still water.
  float below = at.y - uSun.y;
  vec3 color = sky;
  if (below > 0.0) {
    float deep = clamp(below / max(1.0, uSize.y - uSun.y), 0.0, 1.0);
    color = mix(mix(uLow, uGround, 0.55), uGround, smoothstep(0.0, 0.5, deep));
    float ripple = 0.5 + 0.5 * sin(below * 0.55 - uTravel * 1.3 + sin(at.x * 0.045 + uTravel * 0.4) * 1.6);
    glow *= 0.5 + 0.5 * ripple * (1.0 - deep);
  }
  color = mix(color, light, clamp(glow, 0.0, 0.94));

  // The partner's voice lights the room from above.
  color += mix(AZURE, AQUA, 0.4) * uPartner * 0.2 * exp(-at.y / (uSize.y * 0.3));

  // The voice: lines that leave the sun and settle towards the edges.
  float reach = (at.x - uSun.x) / (uSize.x * 0.5);
  float calm = exp(-reach * reach * 1.7);
  float loud = uMe * (0.1 + uLevel * 1.15) + uPartner * 0.46;
  float swing = (3.0 + loud * 92.0) * calm * (0.86 + 0.14 * sin(at.x * 0.03 + uTravel));
  if (abs(below) < swing + 26.0) {
    float side = sqrt((at.x - uSun.x) * (at.x - uSun.x) + 1600.0);
    for (int n = 0; n < 11; n++) {
      float i = float(n);
      float k = i / 10.0;
      float a = sin(side * (0.021 + 0.0016 * i) - uTravel * (1.0 + 0.05 * i) + i * 0.42);
      float b = sin(side * (0.047 - 0.0012 * i) - uTravel * 1.7 - i * 0.65);
      float line = (a * 0.68 + b * 0.32) * swing * (1.0 - 0.075 * i);
      float off = abs(below - line);
      float thin = smoothstep(1.25, 0.25, off);
      float soft = exp(-off / (3.5 + 6.0 * loud)) * 0.16;
      // While waiting, a spark runs outwards along the line.
      float spark = uThink * exp(-pow((side - mod(uTravel * 46.0 + i * 5.0, uSize.x * 0.6)) / 26.0, 2.0));
      vec3 warm = mix(CORAL, AMBER, k);
      vec3 cool = mix(AZURE, AQUA, k);
      vec3 ink = mix(mix(warm, vec3(1.0, 0.93, 0.8), 0.3 + 0.45 * uMe), cool + 0.12, uPartner);
      ink = mix(ink, vec3(1.0, 0.97, 0.9), clamp(spark, 0.0, 1.0));
      float strength = (thin * (0.42 + 0.75 * loud) + soft * (0.3 + loud) * step(0.02, loud)) * (0.45 + 0.55 * calm) + thin * spark;
      color = mix(color, ink, clamp(strength * uLineAlpha, 0.0, 1.0));
    }
  }
  // Fine grain keeps large gradients from banding.
  color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(color, 1.0);
}`;
