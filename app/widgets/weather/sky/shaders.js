/**
 * The sky in two passes, WebGL 2.
 *
 * CLOUDS marches through a layer of noise above the hills and lights every step
 * of it from the sun or the moon, so clouds have a bright and a dark side, thin
 * edges that glow and get smaller towards the horizon. It is the dear one: it
 * runs on a small picture and a few times a second, clouds are soft and slow.
 *
 * SKY puts the rest around them at full size: air, sun or moon and stars, hills
 * with mist between, rain and snow at several distances, lightning and the drops
 * on the pane in front, which bend what is behind them.
 *
 * Both look through the same lens: `p` is the place on the card, -1 to 1 from
 * bottom to top, and `ray` the direction it shows. textureLod in every loop: a
 * plain texture call there is unrolled by some drivers and compiles for seconds.
 */

const HEAD = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec2 uRes;
uniform float uTime;
out vec4 color;

const float LENS = 0.52;
const float PITCH = 0.36;

vec3 ray(vec2 p) { return normalize(vec3(p.x * LENS, p.y * LENS + PITCH, 1.0)); }

float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0, 0.0).r;
}
`;

export const CORNERS = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0, 1); }`;

export const CLOUDS = `${HEAD}
uniform vec4 uCloud;  // cover, height of the base, thickness, density
uniform vec3 uDrift;
uniform vec3 uSun;    // towards the light
uniform vec3 uLight;
uniform vec3 uTop;    // light from the sky, and from below
uniform vec3 uUnder;
uniform vec3 uHaze;

float density(vec3 p, float cover, bool fine) {
  float h = (p.y - uCloud.y) / uCloud.z;
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = p * 1.75 + uDrift;
  float n = noise(q) * 0.56 + noise(q * 2.3 + 5.1) * 0.27 + noise(q * 5.1 + 2.7) * 0.17;
  // Flat below, round above.
  n -= (1.0 - smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.2, h)) * 0.34;
  float d = n - (1.0 - cover);
  if (fine && d > -0.05) d -= (noise(q * 9.0 + 1.3) * 0.62 + noise(q * 19.0) * 0.38) * 0.11;
  return clamp(d * uCloud.w, 0.0, 1.0);
}

float phase(float c, float g) { return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }

void main() {
  color = vec4(0);
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 rd = ray(p);
  if (rd.y < 0.035 || uCloud.x <= 0.0) return;

  // They leave the corner of the number open.
  float cover = uCloud.x - 0.13 * smoothstep(0.35, -1.0, p.x * uRes.y / uRes.x) * step(uCloud.x, 0.55);
  float near = uCloud.y / rd.y;
  float far = min((uCloud.y + uCloud.z) / rd.y, near + 7.0);
  const int STEPS = 40;
  float size = (far - near) / float(STEPS);
  float t = near + size * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float c = dot(rd, uSun);
  float towards = min(phase(c, 0.68), 3.2) * 0.22 + phase(c, -0.2) * 0.55;

  float through = 1.0;
  vec3 sum = vec3(0);
  float depth = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 at = rd * t;
    float d = density(at, cover, t < 9.0);
    if (d > 0.004) {
      float above = 0.0;
      for (int j = 1; j <= 4; j++) {
        float reach = 0.06 * float(j * j);
        above += density(at + uSun * reach, cover, false) * 0.06 * float(2 * j - 1);
      }
      float lit = max(exp(-above * 13.0), exp(-above * 3.0) * 0.26);
      float h = (at.y - uCloud.y) / uCloud.z;
      vec3 light = uLight * lit * towards * (0.35 + 0.65 * smoothstep(0.0, 0.5, d + h * 0.4)) + mix(uUnder, uTop, h);
      float stopped = 1.0 - exp(-d * size * 9.0);
      sum += through * stopped * light;
      depth += through * stopped * t;
      through *= 1.0 - stopped;
      if (through < 0.02) break;
    }
    t += size;
  }
  float alpha = 1.0 - through;
  if (alpha < 0.002) return;
  // Air in front of the far ones.
  float haze = 1.0 - exp(-0.075 * max(0.0, depth / alpha - 1.5));
  sum = mix(sum, uHaze * alpha, haze);
  float edge = smoothstep(0.035, 0.12, rd.y);
  // As a root of half the light: eight bits are enough for a night then.
  color = vec4(sqrt(sum * edge * 0.5), alpha * edge);
}`;

export const SKY = `${HEAD}
uniform sampler2D uClouds;
uniform float uPx;      // one css pixel in p
uniform vec2 uAt;       // sun or moon on the card
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uRidge;
uniform vec3 uMist;
uniform vec4 uBody;     // sun, moon, stars, phase of the moon
uniform vec4 uFall;     // rain, snow, drops on the pane, tilt
uniform vec3 uAir;      // thin clouds, mist, fog
uniform vec3 uFlash;    // strength, place, seed
uniform vec3 uFlakes;
uniform vec3 uLines[9]; // right end, top and bottom of every line of text
uniform float uDim;     // how much of the light stays behind the letters
uniform float uLand;    // how high the farthest hills are
uniform vec4 uDark;     // a card with a color of its own: what is dark, middle
uniform vec3 uMiddle;   // and bright in the sky. uDark.a is 1 for such a card
uniform vec4 uBright;   // uBright.a is the light that is the middle
uniform vec3 uDarkOpen; // the same two where no words are
uniform vec3 uBrightOpen;
uniform vec3 uShade;    // the horizon away from a low sun

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
float line(float x, float seed) { return noise(vec3(x, seed, 0.5)); }

// ── Light ────────────────────────────────────────────────────────────────────

vec3 stars(vec2 p, float size, float amount) {
  vec2 q = p / size + vec2(uTime * 0.0012, 0.0) / size;
  vec2 id = floor(q);
  vec2 r = hash2(id);
  if (r.x > amount) return vec3(0);
  vec2 f = q - id - 0.2 - 0.6 * hash2(id + 9.0);
  float d = length(f) * size / uPx;
  float bright = 0.07 + 0.93 * pow(hash(id + 3.0), 6.0);
  float twinkle = 0.72 + 0.28 * sin(uTime * (0.7 + r.y * 1.8) + r.x * 80.0);
  vec3 tone = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.7), r.y);
  return tone * bright * twinkle * (exp(-d * d * (3.6 - 2.2 * bright)) * 1.7 + 0.12 * bright * exp(-d * 0.8));
}

vec3 moon(vec2 p, inout float hidden) {
  const float R = 0.21;
  vec2 q = (p - uAt) / R;
  float d = length(q);
  float halo = exp(-max(0.0, d - 1.0) * 1.1) * 0.16 + exp(-max(0.0, d - 1.0) * 5.0) * 0.16;
  float full = 0.5 - 0.5 * cos(uBody.w * 6.28318);
  vec3 col = uGlow * halo * (0.35 + 0.65 * full);
  float disc = smoothstep(1.0, 1.0 - 1.8 * uPx / R, d);
  if (disc > 0.0) {
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - d * d)));
    // The sun goes round it once a month.
    float turn = uBody.w * 6.28318;
    vec3 from = normalize(vec3(sin(turn), 0.18, -cos(turn)));
    float lit = smoothstep(-0.04, 0.22, dot(n, from));
    vec3 m = n * 1.7 + 4.0;
    float seas = smoothstep(0.42, 0.68, noise(m) * 0.65 + noise(m * 2.1) * 0.35);
    float craters = noise(m * 6.0) * 0.6 + noise(m * 13.0) * 0.4;
    float ground = (0.92 - 0.42 * seas) * (0.82 + 0.36 * craters);
    col = mix(col, vec3(1.0, 0.965, 0.9) * ground * (lit * 0.95 + 0.012), disc);
    hidden = disc * (0.25 + 0.75 * lit); // its dark side is as bright as the air before it
  }
  return col;
}

vec3 air(vec2 p, float behind) {
  vec3 rd = ray(p);
  float up = max(rd.y, 0.0);
  vec3 low = mix(uShade, uHorizon, exp(-abs(p.x - uAt.x) * 0.75));
  vec3 col = mix(uZenith, low, exp(-up * 3.4));

  if (uBody.z > 0.0) {
    float band = exp(-pow(dot(p - vec2(0.3, 0.2), vec2(0.6, -0.8)) * 1.9, 2.0));
    float dust = noise(vec3(p * 2.4, 3.0)) * 0.6 + noise(vec3(p * 6.0, 7.0)) * 0.4;
    col += vec3(0.05, 0.06, 0.11) * band * dust * dust * 1.6 * uBody.z;
    vec3 far = stars(p, 7.0 * uPx, 0.3 + 0.4 * band) * 0.65 + stars(p + 4.0, 24.0 * uPx, 0.5) * 1.2; // as many on every card
    col += far * uBody.z * smoothstep(0.02, 0.3, up);
  }
  if (uBody.x > 0.0) {
    vec2 q = p - uAt;
    float d = length(q);
    float around = atan(q.y, q.x);
    float rays = noise(vec3(cos(around) * 3.0, sin(around) * 3.0, uTime * 0.06));
    float burn = 0.0052 / (d * d + 0.0016) + exp(-d * 2.0) * 0.22 + exp(-d * 7.0) * (0.35 + 0.55 * rays);
    float disc = smoothstep(0.17, 0.13, d) * 0.7 + exp(-d * 3.0) * 0.3; // through fog
    col += uGlow * uBody.x * mix(burn * (1.0 - 0.8 * behind), disc, uAir.z);
  }
  float hidden = 0.0;
  if (uBody.y > 0.0) {
    vec3 body = moon(p, hidden);
    col = col * (1.0 - hidden * uBody.y) + body * uBody.y;
  }
  if (uAir.x > 0.0) {
    // Ice clouds, a sheet far above: long threads that the wind pulls.
    vec2 q = rd.xz / (up + 0.18) * vec2(0.9, 2.1) + vec2(uTime * 0.012, 0.0);
    q.y += noise(vec3(q * 0.8, 1.0)) * 1.3;
    float threads = noise(vec3(q * vec2(0.8, 1.8), 2.0)) * 0.55 + noise(vec3(q * vec2(2.2, 5.5), 4.0)) * 0.3 + noise(vec3(q * vec2(5.0, 14.0), 6.0)) * 0.15;
    float veil = smoothstep(0.44, 0.86, threads) * smoothstep(0.02, 0.35, up) * uAir.x;
    float near = exp(-length(p - uAt) * 1.6);
    col = mix(col, uHorizon * 0.55 + uGlow * (0.3 + 0.7 * near), veil * 0.75);
  }
  return col;
}

// ── Land ─────────────────────────────────────────────────────────────────────

void hills(vec2 p, inout vec3 col) {
  float lamp = exp(-pow((p.x - uAt.x) * 0.9, 2.0));
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float x = p.x * (0.55 + 0.42 * n) + n * 13.7;
    float top = uLand - 0.5 * (uLand + 0.86) * n + (0.30 - 0.05 * n) * (line(x * 1.5, n + 2.0) - 0.5)
      + 0.13 * (line(x * 3.7, n + 8.0) - 0.5) + 0.035 * (line(x * 12.0, n + 5.0) - 0.5)
      + 0.013 * n * (line(x * 46.0, n + 6.0) - 0.5);
    float below = top - p.y;
    float inside = smoothstep(-0.9 * uPx, 0.9 * uPx, below);
    if (inside <= 0.0 && uAir.z <= 0.0) continue;
    vec3 ground = mix(uRidge, uShade, 0.30 - 0.14 * n);
    ground *= 0.86 + 0.28 * noise(vec3(p.x * (9.0 + 7.0 * n), below * 26.0, n + 1.0)); // woods
    ground += uGlow * uBody.x * lamp * 0.035 * exp(-below * 11.0) * (3.0 - n);
    // Mist lies in the valley behind the next ridge and moves through it.
    float drift = noise(vec3(p.x * 1.6 - uTime * (0.03 + 0.02 * n), p.y * 3.0, uTime * 0.03 + n * 4.0));
    float mist = smoothstep(0.0, 0.34, below) * (0.35 + 0.95 * drift) * (0.8 - 0.24 * n);
    ground = mix(ground, uMist, clamp(mist * uAir.y, 0.0, 0.85));
    col = mix(col, ground, inside);
    if (uAir.z > 0.0) {
      // Fog lies in banks before every ridge, each with a speed of its own.
      vec3 q = vec3(p.x * (0.8 + 0.5 * n) - uTime * (0.03 + 0.03 * n), p.y * (2.6 + n) + n * 3.0, uTime * 0.035 + n * 9.0);
      q.y += 0.7 * noise(q * vec3(1.3, 0.4, 1.0) + 3.0);
      float bank = noise(q) * 0.58 + noise(q * 2.3) * 0.28 + noise(q * 5.0) * 0.14;
      float height = smoothstep(0.75 - 0.35 * n, -0.05 - 0.3 * n, p.y - uLand);
      col = mix(col, uMist * (1.5 - 0.25 * n), smoothstep(0.34, 0.72, bank) * height * (0.72 - 0.17 * n) * uAir.z);
    }
  }
}

// ── Lightning ────────────────────────────────────────────────────────────────

float bolt(vec2 p, float x0, float seed, float lean, float width) {
  float x = x0 + lean * (0.75 - p.y) + 0.30 * (line(p.y * 1.7, seed) - 0.5) + 0.13 * (line(p.y * 5.3, seed + 3.0) - 0.5) + 0.05 * (line(p.y * 17.0, seed + 6.0) - 0.5);
  float d = abs(p.x - x);
  return exp(-d / width) + 0.16 * exp(-d * 9.0);
}

vec3 scene(vec2 p) {
  vec2 uv = vec2(p.x * uRes.y / uRes.x, p.y) * 0.5 + 0.5;
  vec4 clouds = texture(uClouds, uv);
  vec3 col = air(p, clouds.a);
  col = col * (1.0 - clouds.a) + clouds.rgb * clouds.rgb * 2.0;
  if (uFlash.x > 0.0) {
    // The cloud lights up from inside, then the channel below it.
    vec2 q = (p - vec2(uFlash.y, 0.55)) * vec2(0.8, 1.3);
    float body = noise(vec3(p * 2.6, uFlash.z)) * 0.7 + 0.5;
    col += vec3(0.62, 0.70, 1.0) * uFlash.x * exp(-dot(q, q) * 1.5) * (0.25 + 0.75 * clouds.a) * body * 0.75;
    float reach = smoothstep(0.72, 0.5, p.y);
    float main = bolt(p, uFlash.y, uFlash.z, 0.10, 0.008);
    float side = bolt(p, uFlash.y + 0.02, uFlash.z + 20.0, -0.42, 0.005) * smoothstep(0.22, 0.12, p.y) * smoothstep(-0.32, 0.0, p.y);
    col += vec3(0.85, 0.89, 1.0) * uFlash.x * reach * (main * 1.7 + side * 0.8);
  }
  hills(p, col);
  // The sun shines into the lens a little, hills or not.
  col += uGlow * uBody.x * exp(-length(p - uAt) * 3.2) * 0.07 * (1.0 - clouds.a * 0.5);
  return col;
}

// ── What falls ───────────────────────────────────────────────────────────────

float rain(vec2 p, float z, float fall) {
  vec2 q = p * z;
  q.x = (q.x + q.y * uFall.w) * 6.5;
  float id = floor(q.x);
  float r = hash(vec2(id, z * 7.0));
  float y = q.y * 0.42 + fall * (0.9 + 0.35 * r) + r * 9.0;
  float cell = floor(y);
  vec2 s = hash2(vec2(id + 0.5, cell + z * 13.0));
  if (s.x > uFall.x * 0.85) return 0.0;
  float x = abs(fract(q.x) - 0.2 - 0.6 * s.y);
  float thin = max(0.03, uPx * z * 6.5 * 0.55);
  float f = y - cell;
  float length = 0.16 + 0.22 * s.y;
  return smoothstep(thin, 0.0, x) * smoothstep(0.0, 0.03, f) * smoothstep(length, 0.02, f) * min(1.0, 0.045 / thin + 0.25);
}

float snow(vec2 p, float z, float soft) {
  vec2 q = p * z + vec2(uTime * uFall.w * 1.3 + 0.12 * sin(uTime * 0.5 + p.y * 3.0 + z), uTime * 0.52);
  vec2 id = floor(q);
  vec2 r = hash2(id + z * 17.0);
  if (r.x > 0.66) return 0.0;
  vec2 f = q - id - 0.5 - (hash2(id + 5.0) - 0.5) * 0.5;
  f.x -= 0.13 * sin(uTime * (0.8 + r.y) + r.x * 40.0);
  float size = 0.055 + 0.09 * r.y;
  return smoothstep(size, size * soft, length(f)) * (0.55 + 0.45 * r.y);
}

// ── The pane ─────────────────────────────────────────────────────────────────

/** xy: from the middle of the drop to here, in its radius. z: its radius, 0 for none. */
vec3 beads(vec2 p, float size, float amount) {
  vec2 q = p / size;
  vec2 id = floor(q);
  vec2 r = hash2(id + size * 90.0);
  if (r.x > amount) return vec3(0);
  float life = fract(uTime * (0.035 + 0.03 * r.y) + r.y * 7.0);
  float radius = (0.10 + 0.19 * r.x / amount) * smoothstep(0.0, 0.16, life) * smoothstep(1.0, 0.93, life);
  vec2 f = q - id - 0.35 - 0.3 * hash2(id + 31.0);
  f.y *= 0.86;
  float bend = 1.0 + 0.22 * (noise(vec3(f * 7.0 + id, 0.0)) - 0.5);
  float d = length(f) * bend / max(radius, 1e-4);
  return d < 1.0 ? vec3(f / radius, radius * size) : vec3(0);
}

vec3 runners(vec2 p) {
  const float WIDE = 0.34;
  float id = floor(p.x / WIDE);
  float r = hash(vec2(id, 4.0));
  float pace = 0.045 + 0.04 * r;
  float round = floor(uTime * pace + r * 8.0);
  float go = fract(uTime * pace + r * 8.0);
  if (hash(vec2(id, round)) > 0.55 * uFall.z) return vec3(0);
  // It sticks, lets go and sticks again.
  float way = go + 0.035 * sin(go * 31.0 + r * 20.0) + 0.012 * sin(go * 73.0);
  float y = 1.15 - 2.5 * way;
  float path = (id + 0.3 + 0.4 * hash(vec2(id, round + 9.0))) * WIDE;
  float x = path + 0.022 * sin(p.y * 9.0 + id) + 0.010 * sin(p.y * 23.0);
  vec2 f = p - vec2(x, y);
  float radius = 0.042 + 0.018 * r;
  f.y *= f.y > 0.0 ? 0.62 : 1.0;
  if (length(f) < radius) return vec3(f / radius, radius);
  // Small ones it leaves behind.
  if (p.y > y + 0.07) {
    float step = 0.105;
    float k = floor(p.y / step);
    float s = hash(vec2(id * 3.0, k + round * 5.0));
    float left = (0.010 + 0.014 * s) * smoothstep(1.1, 0.1, p.y - y);
    vec2 g = vec2(p.x - x - 0.012 * (s - 0.5), p.y - (k + 0.5) * step);
    if (s > 0.25 && length(g) < left) return vec3(g / left, left);
  }
  return vec3(0);
}

// ── The words ────────────────────────────────────────────────────────────────

/** 1 where the letters are, falling softly to 0 around them. Text starts at the left. */
float words(vec2 p) {
  float open = 1.0;
  for (int i = 0; i < 9; i++) {
    vec2 d = max(vec2(p.x - uLines[i].x, max(p.y - uLines[i].y, uLines[i].z - p.y)), 0.0);
    open *= 1.0 - exp(-5.0 * dot(d, d));
  }
  return 1.0 - open;
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 drop = vec3(0);
  if (uFall.z > 0.0) {
    drop = runners(p);
    if (drop.z <= 0.0) drop = beads(p, 0.24, 0.42 * uFall.z);
    if (drop.z <= 0.0) drop = beads(p + 3.3, 0.115, 0.34 * uFall.z);
  }
  vec3 col;
  if (drop.z > 0.0) {
    // A drop is a lens: it shows a wide view, upside down.
    vec2 n = drop.xy;
    float d = length(n);
    vec2 seen = p - n * drop.z - n * (0.32 + 0.45 * d * d);
    seen.y = max(seen.y, -0.42);
    col = scene(seen) * (1.18 - 0.62 * smoothstep(0.55, 1.0, d) * smoothstep(-0.5, 0.9, n.y));
    float shine = smoothstep(0.30, 0.0, length(n - vec2(-0.34, 0.42)));
    col += (uHorizon + 0.25) * shine * 0.5 * smoothstep(0.018, 0.045, drop.z);
    float edge = smoothstep(1.0, 1.0 - 1.6 * uPx / drop.z, d);
    if (edge < 1.0) col = mix(scene(p), col, edge);
  } else {
    col = scene(p);
  }

  if (uFall.x > 0.0) {
    float t = uTime * 1.9;
    float drops = rain(p, 1.0, t * 1.05) * 0.30 + rain(p + 1.7, 1.8, t * 1.2) * 0.42
      + rain(p + 5.1, 2.9, t * 1.45) * 0.36 + rain(p + 8.3, 4.4, t * 1.8) * 0.26;
    col += (uMist * 0.9 + 0.10 + uFlash.x * 0.5) * drops * (0.55 + 0.45 * uFall.x);
  }

  // Film: bright light rolls off instead of clipping. Then a little grain, against bands.
  col = col * (1.0 + col * 0.18) / (1.0 + col * 0.62);

  float text = words(p);
  float own = uDark.a;

  // White letters need a dark ground. Around them the light falls, by day further
  // than at night, and what is still bright, a cloud or the sun, stops at a ceiling.
  col *= mix(0.9 * pow(uDim, text), 1.0, own);
  float ceiling = mix(1.2 * pow(0.055, text), 2.0, own);
  float bright = dot(col, vec3(0.2126, 0.7152, 0.0722)) / ceiling;
  float shade = pow(1.0 + bright * bright * bright, -1.0 / 3.0);
  col *= shade * mix(vec3(0.6, 0.97, 1.5), vec3(1), shade); // shade is blue, not grey

  if (uFall.y > 0.0) {
    float flakes = snow(p, 1.35, 0.0) * 0.42 + snow(p + 2.3, 2.3, 0.25) * 0.72 + snow(p + 6.1, 3.6, 0.35) * 0.72
      + snow(p + 9.7, 5.6, 0.3) * 0.55 + snow(p + 4.4, 8.5, 0.2) * 0.42;
    col = mix(col, uFlakes * mix(1.0, 0.12, text * (1.0 - own)), clamp(flakes * uFall.y, 0.0, 0.92));
  }

  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  if (own > 0.0) {
    // A relief in the card's own color: only the light of the sky is left.
    float light = (dot(col, vec3(0.2126, 0.7152, 0.0722)) - uBright.a) / 0.42;
    float near = smoothstep(0.25, 0.85, text);
    col = light < 0.0
      ? mix(uMiddle, mix(uDarkOpen, uDark.rgb, near), min(1.0, -light))
      : mix(uMiddle, mix(uBrightOpen, uBright.rgb, near), min(1.0, light));
  }
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) / 110.0;
  color = vec4(col, 1);
}`;
