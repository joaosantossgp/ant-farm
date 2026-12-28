import { useEffect, useRef } from "react";

import type { Look } from "@/lib/look";
import { Loop } from "@/scene/loop";
import { drawFigure } from "@/scene/whoIsWho";

/** The scout of "Quem é quem" on a line of ground, over the words, while the projects are read for the first time. Its place is kept from the start, so no word moves. */
export function Opening({ look }: { look: Look }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const view = canvas.current, context = view?.getContext("2d");
    if (!view || !context) return;
    const draw = drawFigure(look.mode);
    let time = 0;
    const loop = new Loop(() => (look.motion === "little" ? 0 : 1), (passed) => {
      const { clientWidth: width, clientHeight: height } = view, density = Math.min(2, window.devicePixelRatio || 1), wide = Math.round(width * density), high = Math.round(height * density);
      if (view.width !== wide || view.height !== high) Object.assign(view, { width: wide, height: high });
      if (look.motion !== "little") time += passed;
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      draw(context, { work: "scout", x: width / 2, ground: height - 1, scale: height / 90, chosen: 1, time }); // its feelers reach some 85 up
    });
    loop.start();
    return () => { loop.stop(); view.width = view.height = 0; };
  }, [look]);
  return <canvas ref={canvas} aria-hidden="true" className="order-first h-[9rem] w-[17rem] border-b border-edge" />;
}
