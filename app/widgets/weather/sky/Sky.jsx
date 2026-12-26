import { useEffect, useMemo, useRef } from "react";
import { backdrop, skyLook } from "./look";

const RETRIES = 3;
const calm = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The sky behind the weather, filling its card. The gradient is there with the
 * first paint. The real one (renderer.js) loads after it and fades in on top. It
 * rests while it cannot be seen and stays a still picture under reduced motion.
 * Where it cannot be drawn the gradient stays.
 *
 * `lines` say where the letters are (`show` in renderer.js) and `tint` is from
 * `skyTint`: the sky is a relief on the card's own color then.
 */
export const Sky = ({ code, height, gust, lines, tint }) => {
  const box = useRef(null);
  const sky = useRef(null);
  const look = useMemo(() => skyLook({ code, height, gust }), [code, height, gust]);
  const latest = useRef(null);

  useEffect(() => {
    latest.current = [look, { lines, tint }];
    sky.current?.show(...latest.current);
  }, [look, lines, tint]);

  useEffect(() => {
    const element = box.current;
    let gone = false;
    let seen = true;
    let lost = 0;
    let timer;

    const open = async () => {
      const { openSky } = await import("./renderer");
      if (gone) return;
      const canvas = document.createElement("canvas");
      const drawing = openSky(canvas, { still: calm(), onFrame: () => canvas.classList.add("is-on") });
      if (!drawing) return;
      sky.current = drawing;
      element.append(canvas);
      // A computer that slept may take the graphics away: the gradient until they are back.
      canvas.addEventListener("webglcontextlost", () => {
        canvas.remove();
        if (gone) return;
        sky.current = null;
        lost += 1;
        if (lost < RETRIES) timer = setTimeout(start, 1000 * lost);
      });
      drawing.resize(element.clientWidth, element.clientHeight);
      drawing.show(...latest.current);
      drawing.play(seen);
    };
    const start = () => open().catch(() => {}); // the gradient stays

    const sizes = typeof ResizeObserver === "function"
      && new ResizeObserver(() => sky.current?.resize(element.clientWidth, element.clientHeight));
    const sight = typeof IntersectionObserver === "function"
      && new IntersectionObserver(([entry]) => {
        seen = entry.isIntersecting;
        sky.current?.play(seen);
      });
    start();
    if (sizes) sizes.observe(element);
    if (sight) sight.observe(element);

    return () => {
      gone = true;
      clearTimeout(timer);
      if (sizes) sizes.disconnect();
      if (sight) sight.disconnect();
      sky.current?.close();
      sky.current = null;
    };
  }, []);

  return (
    <div
      ref={box}
      className={tint ? "wthr__sky wthr__sky--own" : "wthr__sky"}
      style={tint ? undefined : { backgroundImage: backdrop(look) }}
      aria-hidden="true"
    />
  );
};
