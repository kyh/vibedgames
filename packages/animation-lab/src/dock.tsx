/* oxlint-disable outtrue/wrapped-libraries -- published to npm, so it cannot import the private packages/ui */

import { Separator } from "@base-ui/react/separator";
import { Button } from "@base-ui/react/button";
import { useDrag } from "@use-gesture/react";
import { useRef, useState, useEffect, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { home, layoutStore, panelVisibility, setPanel } from "./layout.ts";
import type { Edge, Position } from "./layout.ts";
import { Icon } from "./fields.tsx";

const sliders =
  "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0";

export const useLayout = (title: string) => {
  const store = layoutStore(location.pathname, title, () => localStorage);

  const [positions, setPositions] = useState(() => ({
    left: store.read("left"),
    right: store.read("right"),
    bottom: store.read("bottom"),
  }));

  const [compact, setCompact] = useState(() => matchMedia("(max-width: 760px)").matches);
  const [settings, setSettings] = useState(store.visibility);
  const visible = panelVisibility(settings, compact);

  const [saved, setSaved] = useState(true);

  useEffect(() => {
    const media = matchMedia("(max-width: 760px)");

    const fit = () => {
      setCompact(media.matches);
    };

    media.addEventListener("change", fit);

    return () => {
      media.removeEventListener("change", fit);
    };
  }, []);

  const reset = () => {
    setPositions({ left: home, right: home, bottom: home });
    setSettings(new URLSearchParams());
    setSaved(store.reset());
  };

  const update = (edge: Edge, pos: Position, commit = true) => {
    setPositions((prev) => ({ ...prev, [edge]: pos }));

    if (commit) {
      setSaved(store.write(edge, pos));
    }
  };

  const persist = (next: URLSearchParams) => {
    setSettings(next);
    setSaved(store.saveVisibility(next));
  };

  const show = (edge: Edge, open: boolean) => {
    persist(setPanel(settings, compact, edge, open));
  };

  const sections = (label: string) => ({
    open: !settings.has(`section:${label}`),
    onOpenChange: (open: boolean) => {
      const next = new URLSearchParams(settings);

      if (open) {
        next.delete(`section:${label}`);
      } else {
        next.set(`section:${label}`, "collapsed");
      }

      persist(next);
    },
  });

  return { positions, visible, sections, update, show, reset, saved };
};

type Layout = ReturnType<typeof useLayout>;

export const usePanel = (layout: Layout, edge: Edge, name: string) => {
  const ref = useRef<HTMLElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const transferFocus = useRef(false);
  const visible = layout.visible[edge];

  useLayoutEffect(() => {
    if (transferFocus.current) {
      transferFocus.current = false;
      const target = visible ? hideButton : showButton;
      target.current?.focus({ preventScroll: true });
    }
  }, [visible]);

  const handleToggle = () => {
    transferFocus.current = true;
    layout.show(edge, !visible);
  };

  const pos = layout.positions[edge];
  const bottom = edge === "bottom";
  const min = bottom ? 732 : 240;
  const max = bottom ? 1440 : 480;
  const limit = (width: number) => Math.round(Math.min(max, Math.max(min, width)));
  const [target, setTarget] = useState<DOMRect | null>(null);

  const pin = () => {
    layout.update(edge, { ...pos, ...home });
  };

  const startPosition = useRef(home);
  const startWidth = useRef(0);

  const drag = useDrag(
    ({ first, last, movement: [dx, dy], event, cancel }) => {
      const panel = ref.current;

      if (!panel) {
        return;
      }

      if (
        first &&
        ((!bottom && matchMedia("(max-width:760px)").matches) ||
          (event.target instanceof Element && event.target.closest("button")))
      ) {
        cancel();

        return;
      }

      const rect = panel.getBoundingClientRect();

      if (first) {
        startPosition.current = { x: rect.left - panel.offsetLeft, y: rect.top - panel.offsetTop };
        setTarget(new DOMRect(panel.offsetLeft, panel.offsetTop, rect.width, rect.height));
      }

      const x = Math.round(
        Math.max(
          8 - panel.offsetLeft,
          Math.min(innerWidth - rect.width - panel.offsetLeft - 8, startPosition.current.x + dx),
        ),
      );

      const y = Math.round(
        Math.max(
          8 - panel.offsetTop,
          Math.min(innerHeight - rect.height - panel.offsetTop - 8, startPosition.current.y + dy),
        ),
      );

      const snap = Math.hypot(x, y) <= 28;
      layout.update(edge, { ...pos, ...(snap ? home : { x, y }) }, last);

      if (last) {
        setTarget(null);
      }
    },
    { threshold: 0, pointer: { keys: false } },
  );

  const direction = { left: 1, right: -1, bottom: 2 }[edge];

  const resize = useDrag(
    ({ first, last, movement: [dx] }) => {
      if (first) {
        startWidth.current = ref.current?.offsetWidth ?? min;
      }

      layout.update(edge, { ...pos, width: limit(startWidth.current + dx * direction) }, last);
    },
    { axis: "x", pointer: { keys: false }, threshold: 0 },
  );

  const handle = {
    ...drag(),
    tabIndex: 0,
    title: "Drag to move · Double-click or press Home to pin",
    onDoubleClick: pin,
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Home" && event.target === event.currentTarget) {
        event.preventDefault();
        pin();
      }
    },
  };

  const size = (
    <Separator
      {...resize()}
      className="resize"
      orientation="vertical"
      tabIndex={0}
      aria-label={`Resize ${name}`}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={pos.width ?? (bottom ? 960 : 300)}
      onDoubleClick={() => {
        layout.update(edge, { x: pos.x, y: pos.y });
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();

          const width =
            (ref.current?.offsetWidth ?? min) +
            (e.key === "ArrowRight" ? direction : -direction) * 10;

          layout.update(edge, { ...pos, width: limit(width) });
        }
      }}
    />
  );

  const outline = target && (
    <div
      className="target"
      aria-hidden
      style={{ left: target.left, top: target.top, width: target.width, height: target.height }}
    />
  );

  const style = {
    position: "absolute",
    "--x": `${pos.x}px`,
    "--y": `${pos.y}px`,
    "--width": pos.width === undefined ? undefined : `${limit(pos.width)}px`,
  } satisfies React.CSSProperties & Record<`--${string}`, string | undefined>;

  const snapping = target && !pos.x && !pos.y ? " snapping" : "";

  return { ref, style, handle, size, outline, snapping, hideButton, showButton, handleToggle };
};

export const Dock = ({
  layout,
  side,
  subtitle,
  children,
}: {
  layout: Layout;
  side: "left" | "right";
  subtitle: string;
  children: ReactNode;
}) => {
  const left = side === "left";
  const name = left ? "Animation Lab" : "Inspector";
  const glyph = left ? "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11" : sliders;
  const panel = usePanel(layout, side, name);
  const open = layout.visible[side];

  return (
    <>
      {panel.outline}
      <aside
        ref={panel.ref}
        style={panel.style}
        hidden={!open}
        aria-label={name}
        className={side + panel.snapping}
      >
        <header {...panel.handle}>
          <Icon path={glyph} />
          <div>
            <strong>{name}</strong>
            <small>{subtitle}</small>
          </div>
          <Button
            aria-label={`Hide ${name}`}
            title={`Hide ${name}`}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            ref={panel.hideButton}
            onClick={panel.handleToggle}
          >
            <Icon path="M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16m-8-11 3 3-3 3" />
          </Button>
        </header>
        {panel.size}
        <section>{children}</section>
      </aside>
      <Button
        className={side === "left" ? "show left" : "show right"}
        hidden={open}
        aria-label={`Open ${name}`}
        ref={panel.showButton}
        onClick={panel.handleToggle}
      >
        <Icon path={glyph} />
      </Button>
    </>
  );
};
