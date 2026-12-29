import type { Adapter, Controller } from "./controller.ts";
import { contactWindows } from "./contacts.ts";

export const traces = (root: ShadowRoot, adapter: Adapter, lab: Controller) => {
  const { project } = adapter;

  if (!project) {
    return null;
  }

  const { clip } = lab.current();

  if (!("seek" in clip)) {
    return null;
  }

  const layer = document.createElement("canvas");
  layer.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  root.prepend(layer);
  layer.width = innerWidth;
  layer.height = innerHeight;
  const ctx = layer.getContext("2d");

  if (!ctx) {
    return null;
  }

  const samples = lab.sample();
  const contacts = contactWindows(samples, clip.profile ?? {});

  if (!Object.keys(contacts).length) {
    for (const joint of Object.keys(samples[0]?.points ?? {}).filter((name) =>
      /foot|hand[lr]$/iu.test(name),
    )) {
      contacts[joint] = [];
    }
  }

  const render = () => {
    layer.style.translate = adapter.canvas.style.translate;
    layer.style.scale = adapter.canvas.style.scale;
    ctx.clearRect(0, 0, layer.width, layer.height);

    for (const [joint, windows] of Object.entries(contacts)) {
      const phase = lab.state().time / clip.duration;
      const planted = windows.some(([a, b]) => phase >= a && phase <= b);
      ctx.lineWidth = 3;
      ctx.strokeStyle = joint.endsWith("l") ? "#72ffdb" : "#ffd477";
      ctx.beginPath();

      for (const pose of samples) {
        const point = pose.points?.[joint];

        if (point) {
          const [x, y] = project(point);
          ctx.lineTo(x * layer.width, y * layer.height);
        }
      }

      ctx.stroke();
      const point = lab.state().pose.points?.[joint];

      if (point && planted) {
        const [x, y] = project(point);
        ctx.beginPath();
        ctx.arc(x * layer.width, y * layer.height, 8, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  };

  return {
    render,
    remove: () => {
      layer.remove();
    },
  };
};
