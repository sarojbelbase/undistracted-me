/**
 * Draws a sky (look.js) on a canvas with WebGL 2, see shaders.js.
 *
 *   const sky = openSky(canvas, { still, onFrame });   // null without WebGL 2
 *   sky.resize(width, height); sky.show(look, { lines, tint }); sky.play(true); sky.close();
 *
 * It costs little on purpose: 30 frames a second and 10 for the clouds, which are
 * drawn on a small picture. Nothing runs while the card is out of sight or the tab
 * is in the background. A computer without a graphics card gets one still frame.
 */
import { CLOUDS, CORNERS, SKY } from './shaders';

const FRAME_MS = 30; // every second frame at 60 Hz
const CLOUD_FRAMES = 3; // drawn frames for one of the clouds
const MAX_RATIO = 2;
const MAX_CLOUD_WIDTH = 300;
const NOISE = 32;

const LAND = -0.6; // how high the hills reach, on a card from -1 to 1
const MOST_LINES = 9; // as in shaders.js
const LENS = 0.52; // the same two as in shaders.js
const PITCH = 0.36;

const OPTIONS = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };

const linear = (color, by = 1) => color.map((v) => v ** 2.2 * by);
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Values of noise at the corners of a cube that repeats. The same in every tab. */
const cube = () => {
  const data = new Uint8Array(NOISE ** 3);
  let seed = 20081;
  for (let i = 0; i < data.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  return data;
};

const build = (gl, source) => {
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
};

/** Sets uniforms by name, by how many numbers they have. */
const putter = (gl, program) => {
  const places = new Map();
  return (values) => {
    gl.useProgram(program);
    for (const [name, value] of Object.entries(values)) {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
      const place = places.get(name);
      if (value instanceof Float32Array) gl.uniform3fv(place, value);
      else if (Array.isArray(value)) gl[`uniform${value.length}f`](place, ...value);
      else gl.uniform1f(place, value);
    }
  };
};

/** Two quick flashes and a glow that fades, every six to twelve seconds. Never three in a second. */
const lightning = () => {
  let start = 2.5;
  let place = 0.4;
  let seed = 1;
  return (time, wide) => {
    const t = time - start;
    if (t > 1.2) {
      start = time + 6 + Math.random() * 6;
      place = wide * (0.05 + 0.6 * Math.random());
      seed = Math.floor(Math.random() * 24);
    }
    if (t < 0 || t > 1.2) return [0, place, seed];
    const strength = Math.exp(-t * 9) + (t > 0.22 ? 0.75 * Math.exp(-(t - 0.22) * 5) : 0);
    return [Math.min(1, t * 30) * strength, place, seed];
  };
};

export function openSky(canvas, { still = false, onFrame } = {}) {
  let gl = canvas.getContext('webgl2', { ...OPTIONS, failIfMajorPerformanceCaveat: true });
  let moves = !still;
  if (!gl) { // drawn by the processor: once is fine, thirty times a second is not
    gl = canvas.getContext('webgl2', OPTIONS);
    moves = false;
  }
  if (!gl) return null;

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programs = [build(gl, CLOUDS), build(gl, SKY)];
  const [putClouds, putSky] = programs.map((program) => putter(gl, program));

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, NOISE, NOISE, NOISE, 0, gl.RED, gl.UNSIGNED_BYTE, cube());
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  gl.activeTexture(gl.TEXTURE1);
  const picture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const target = gl.createFramebuffer();

  let look = null;
  let lines = []; // see `show`
  let tint = null;
  let box = null; // { width, height } in css pixels
  let clouds = [0, 0];
  let ready = false;
  let playing = false;
  let frame = 0;
  let last = 0;
  let drawn = 0;
  let closed = false;
  const flash = lightning();
  // From tab to tab the clouds go on where they were.
  const from = (Date.now() / 1000) % 3600 - performance.now() / 1000;

  /** The numbers of the picture that follow from where the letters are. */
  const layOut = () => {
    const px = 2 / box.height;
    const wide = box.width / box.height;
    const uLines = new Float32Array(3 * MOST_LINES).fill(-9); // an unused one is far away
    lines.slice(0, MOST_LINES).forEach(([right, top, bottom], i) => {
      uLines.set([right * px - wide, 1 - top * px, 1 - bottom * px], 3 * i);
    });
    // The sun stands in the open beside the first line that leaves room for it, and
    // sets on the hills.
    const [right = 0, top = 0.3 * box.height, bottom = top] = lines.find(([end]) => wide - (end * px - wide) > 0.64) ?? [];
    const x = Math.max(wide - 0.62, Math.min(wide - 0.3, (right * px + wide) / 3));
    const low = LAND + 0.1;
    const high = 1 - (top + bottom) * px / 2;
    const at = [x, low + (Math.max(low, high) - low) * Math.min(1, Math.abs(look.height) * 1.6)];
    return { px, at, uLines };
  };

  /** How bright the open sky is, 0 to 1. */
  const brightness = () => {
    const [r, g, b] = linear(blend(look.horizon, look.zenith, 0.55));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /** A card with a color of its own: which one the dark, the middle and the light of the sky get. */
  const colors = () => {
    if (!tint) return { uDark: [0, 0, 0, 0] };
    return {
      uDark: [...tint.dark, 1],
      uDarkOpen: tint.open.dark,
      uMiddle: tint.fill,
      uBrightOpen: tint.open.light,
      uBright: [...tint.light, brightness() ** (1 / 2.2) + tint.lift],
    };
  };

  const compose = () => {
    const { px, at, uLines } = layOut();
    const day = look.day;
    const light = linear(look.light, look.power);
    const zenith = linear(look.zenith);
    const horizon = linear(look.horizon);
    // Clouds are lit from the side of the sun, a little from our side too: straight
    // from behind they would only show their shadow. Under a closed sky from above.
    const closedSky = look.cover > 0.55;
    const x = at[0] * LENS + 0.25;
    const y = at[1] * LENS + PITCH + (closedSky ? 1.6 : 0.35);
    const z = closedSky ? 0.6 : 0.05;
    const length = Math.hypot(x, y, z);
    const top = blend(zenith, horizon, 0.45).map((v, i) => v * (closedSky ? 1.5 : 1.15) + light[i] * (closedSky ? 0.10 : 0.16));
    const sun = Math.min(1, Math.max(0, (look.height + 0.08) * 12)) * (look.fog ? 0.45 : Math.max(0, 1 - look.grey * 1.15));
    const dark = look.grey > 0.5 ? 0 : Math.min(1, Math.max(0, (-look.height - 0.08) * 4));
    // Around sunset only the side of the sun is red, and the hills lie in the shade.
    const dusk = Math.max(0, 1 - Math.abs(look.height - 0.02) * 4.5);
    const shade = blend(horizon, zenith, 0.72 * dusk);
    putClouds({
      uCloud: [look.cover, 0.72, look.thick, look.dense],
      uSun: [x / length, y / length, z / length],
      uLight: light.map((v) => v * (closedSky ? 1.1 : 1.9)),
      uTop: top,
      uUnder: top.map((v) => v * (closedSky ? 0.42 : 0.5)),
      uHaze: horizon,
    });
    putSky({
      uPx: px,
      uLines,
      uLand: LAND,
      uDim: Math.min(0.7, 0.026 / brightness()),
      ...colors(),
      uAt: at,
      uZenith: zenith,
      uHorizon: horizon,
      uGlow: light,
      uRidge: linear(look.ridge),
      uShade: shade,
      uMist: blend(shade, linear(look.ridge), 0.12),
      uBody: [sun, dark, dark, look.moon],
      uFall: [look.rain, look.snow, look.glass, 0.04 + 0.3 * look.wind],
      uAir: [look.high, look.mist, look.fog],
      uFlakes: blend(horizon, [1, 1, 1], 0.25 + 0.5 * day),
    });
    gl.useProgram(programs[0]);
    gl.uniform1i(gl.getUniformLocation(programs[0], 'uNoise'), 0);
    gl.useProgram(programs[1]);
    gl.uniform1i(gl.getUniformLocation(programs[1], 'uNoise'), 0);
    gl.uniform1i(gl.getUniformLocation(programs[1], 'uClouds'), 1);
  };

  const draw = (now) => {
    const time = now / 1000 + from;
    const wide = box.width / box.height;
    if (drawn % CLOUD_FRAMES === 0 && look.cover > 0) {
      const drift = time * (0.014 + 0.07 * look.wind);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.viewport(0, 0, ...clouds);
      putClouds({ uRes: clouds, uTime: time, uDrift: [drift, -time * 0.004, drift * 0.35] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    const strike = !look.storm ? [0, 0, 0] : moves ? flash(now / 1000, wide) : [0.42, wide * 0.34, 7];
    putSky({ uRes: [canvas.width, canvas.height], uTime: time, uFlash: strike });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawn += 1;
    if (drawn === 1) onFrame?.();
  };

  const tick = (now) => {
    frame = 0;
    if (closed || gl.isContextLost()) return;
    if (!ready) {
      // Compiling happens elsewhere. Asking for anything else would wait for it.
      ready = !parallel || programs.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));
      if (ready && !programs.every((p) => gl.getProgramParameter(p, gl.LINK_STATUS))) {
        closed = true;
        return;
      }
      if (ready) compose();
    } else if (now - last >= FRAME_MS) {
      last = now;
      draw(now);
      if (!moves) return;
    }
    next();
  };
  const next = () => {
    if (!frame && !closed && look && box && (playing || !drawn)) frame = requestAnimationFrame(tick);
  };
  /** Something changed: a still sky needs one more frame. */
  const refresh = () => {
    if (!look || !box) return;
    if (ready) compose();
    drawn = drawn ? CLOUD_FRAMES : 0;
    last = 0;
    if (!frame && !closed) frame = requestAnimationFrame(tick);
  };

  return {
    /**
     * `value` is a look. `words.lines` says where the letters are, in css pixels:
     * [right end, top, bottom] of every line. `words.tint` is from `skyTint`.
     */
    show(value, words) {
      look = value;
      lines = words?.lines ?? [];
      tint = words?.tint ?? null;
      if (box && !look.cover) { // nothing draws into the picture: it has to be empty
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      refresh();
    },
    resize(width, height) {
      if (!width || !height || (box?.width === width && box?.height === height)) return;
      box = { width, height };
      const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const scale = Math.min(1, MAX_CLOUD_WIDTH / width);
      clouds = [Math.round(width * scale), Math.round(height * scale)];
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ...clouds, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      refresh();
    },
    play(on) {
      playing = on && moves;
      if (playing) next();
    },
    close() {
      closed = true;
      cancelAnimationFrame(frame);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // give the memory back now
    },
  };
}
