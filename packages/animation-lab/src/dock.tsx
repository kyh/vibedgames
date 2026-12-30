/* oxlint-disable outtrue/wrapped-libraries -- published to npm, so it cannot import the private packages/ui */

import { Separator } from "@base-ui/react/separator";
import { Button } from "@base-ui/react/button";
import { useDrag } from "@use-gesture/react";
import { useRef, useState, useEffect, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { clampSize, layoutStore, panelVisibility, setPanel, sizes } from "./layout.ts";
import type { Edge } from "./layout.ts";
import { Icon } from "./fields.tsx";

const CROP = 1.25;

const COMPACT = "(max-width:760px),(max-height:500px)";

export const useLayout = (title: string) => {
  const store = layoutStore(location.pathname, title, () => localStorage);

  const [size, setSize] = useState(() => ({
    left: store.read("left"),
    right: store.read("right"),
    bottom: store.read("bottom"),
  }));

  const [compact, setCompact] = useState(() => matchMedia(COMPACT).matches);
  const [settings, setSettings] = useState(store.visibility);
  const visible = panelVisibility(settings, compact);
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const media = matchMedia(COMPACT);

    const fit = () => {
      setCompact(media.matches);
    };

    media.addEventListener("change", fit);

    return () => {
      media.removeEventListener("change", fit);
    };
  }, []);

  const reset = () => {
    setSize({
      left: sizes.left.initial,
      right: sizes.right.initial,
      bottom: sizes.bottom.initial,
    });

    setSettings(new URLSearchParams());
    setSaved(store.reset());
  };

  const resize = (edge: Edge, value: number, commit = true) => {
    const next = clampSize(edge, value);
    setSize((prev) => ({ ...prev, [edge]: next }));

    if (commit) {
      setSaved(store.write(edge, next));
    }
  };

  const persist = (next: URLSearchParams) => {
    setSettings(next);
    setSaved(store.saveVisibility(next));
  };

  const show = (edge: Edge, open: boolean) => {
    persist(setPanel(settings, compact, edge, open));
  };

  const sections = (id: string) => ({
    open: !settings.has(`section:${id}`),
    onOpenChange: (open: boolean) => {
      const next = new URLSearchParams(settings);

      if (open) {
        next.delete(`section:${id}`);
      } else {
        next.set(`section:${id}`, "collapsed");
      }

      persist(next);
    },
  });

  return { size, visible, sections, resize, show, reset, saved };
};

export type Layout = ReturnType<typeof useLayout>;

/** Hides and shows a panel, moving keyboard focus to the button that undoes it. */
export const usePanel = (layout: Layout, edge: Edge) => {
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const transferFocus = useRef(false);
  const open = layout.visible[edge];

  useLayoutEffect(() => {
    if (transferFocus.current) {
      transferFocus.current = false;
      const target = open ? hideButton : showButton;
      target.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const handleToggle = () => {
    transferFocus.current = true;
    layout.show(edge, !open);
  };

  return { open, handleToggle, hideButton, showButton };
};

const keys = {
  left: { ArrowLeft: -10, ArrowRight: 10 },
  right: { ArrowLeft: 10, ArrowRight: -10 },
  bottom: { ArrowUp: 10, ArrowDown: -10 },
};

const largest = (edge: Edge) =>
  Math.round(Math.min(sizes[edge].max, edge === "bottom" ? innerHeight * 0.6 : innerWidth * 0.34));

export const Resize = ({ layout, edge, name }: { layout: Layout; edge: Edge; name: string }) => {
  const max = largest(edge);
  const size = Math.min(layout.size[edge], max);
  const start = useRef(size);

  const resize = (value: number, commit?: boolean) => {
    layout.resize(edge, Math.min(value, max), commit);
  };

  const drag = useDrag(
    ({ first, last, movement: [dx, dy] }) => {
      if (first) {
        start.current = size;
      }

      resize(start.current + { left: dx, right: -dx, bottom: -dy }[edge], last);
    },
    { pointer: { keys: false }, threshold: 0 },
  );

  return (
    <Separator
      {...drag()}
      className="resize"
      orientation={edge === "bottom" ? "horizontal" : "vertical"}
      tabIndex={0}
      aria-label={`Resize ${name}`}
      aria-valuemin={sizes[edge].min}
      aria-valuemax={max}
      aria-valuenow={size}
      onDoubleClick={() => {
        resize(sizes[edge].initial);
      }}
      onKeyDown={(event) => {
        const step = Object.entries(keys[edge]).find(([key]) => key === event.key)?.[1];

        if (step !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          resize(size + step);
        }
      }}
    />
  );
};

/**
 * Fits the game into the space the panels leave, centred, cropping a tenth off the top and bottom at most.
 * Every canvas as wide as the stage moves with it, so label layers stay lined up. A game may
 * place its canvas again after the scale changes, as Phaser does, so each style change refits.
 */
export const frameStage = (canvas: HTMLCanvasElement, container: HTMLElement) => {
  const panels = [...container.querySelectorAll<HTMLElement>("aside,footer")];

  const layers = [...document.querySelectorAll("canvas")].flatMap((layer) =>
    layer.clientWidth === canvas.clientWidth ? [{ layer, x: 0, y: 0 }] : [],
  );

  const fit = () => {
    const inset = { left: 0, right: 0, top: 0, bottom: 0 };

    for (const panel of panels) {
      const { offsetWidth: width, offsetHeight: height, className, localName } = panel;

      if (localName === "footer") {
        inset.bottom = height;
      } else if (width >= innerWidth) {
        inset.top = height;
      } else {
        inset[className === "left" ? "left" : "right"] = width;
      }
    }

    container.style.setProperty("--left", `${inset.left}px`);
    container.style.setProperty("--bottom", `${inset.bottom}px`);

    const width = innerWidth - inset.left - inset.right;
    const height = innerHeight - inset.top - inset.bottom;
    const whole = height / innerHeight;
    const scale = String(Math.min(Math.max(width / innerWidth, whole), whole * CROP));

    for (const placed of layers) {
      const { layer } = placed;
      const box = layer.getBoundingClientRect();
      placed.x += Math.round(inset.left + width / 2 - box.x - box.width / 2);
      placed.y += Math.round(inset.top + height / 2 - box.y - box.height / 2);
      const translate = `${placed.x}px ${placed.y}px`;

      if (layer.style.translate !== translate || layer.style.scale !== scale) {
        layer.style.translate = translate;
        layer.style.scale = scale;
      }
    }
  };

  const resized = new ResizeObserver(fit);
  const moved = new MutationObserver(fit);

  for (const target of [canvas, ...panels]) {
    resized.observe(target);
  }

  for (const { layer } of layers) {
    moved.observe(layer, { attributeFilter: ["style"] });
  }

  fit();

  return () => {
    resized.disconnect();
    moved.disconnect();

    for (const { layer } of layers) {
      layer.style.translate = "";
      layer.style.scale = "";
    }
  };
};

const glyphs = {
  left: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  right:
    "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
};

export const Dock = ({
  layout,
  side,
  name,
  title,
  subtitle,
  children,
}: {
  layout: Layout;
  side: "left" | "right";
  name: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) => {
  const panel = usePanel(layout, side);

  return (
    <>
      <aside
        hidden={!panel.open}
        aria-label={name}
        className={side}
        style={{ width: layout.size[side] }}
      >
        <header>
          <div>
            <strong>{title}</strong>
            <small>{subtitle}</small>
          </div>
          <Button
            aria-label={`Hide ${name}`}
            title={`Hide ${name}`}
            ref={panel.hideButton}
            onClick={panel.handleToggle}
          >
            <Icon path="M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16m-8-11 3 3-3 3" />
          </Button>
        </header>
        <Resize layout={layout} edge={side} name={name} />
        {children}
      </aside>
      <Button
        className={side === "left" ? "show left" : "show right"}
        hidden={panel.open}
        aria-label={`Open ${name}`}
        title={`Open ${name}`}
        ref={panel.showButton}
        onClick={panel.handleToggle}
      >
        <Icon path={glyphs[side]} />
      </Button>
    </>
  );
};
