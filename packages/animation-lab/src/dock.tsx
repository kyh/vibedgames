import { Separator } from "@base-ui/react/separator";
import { Button } from "@base-ui/react/button";
import { Tabs } from "@base-ui/react/tabs";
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
    setPositions({ right: home, bottom: home });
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

  const tab = settings.get("tab") ?? "motion";

  const setTab = (value: string) => {
    const next = new URLSearchParams(settings);
    next.set("tab", value);
    persist(next);
  };

  return { positions, visible, sections, tab, setTab, update, show, reset, saved };
};

type Layout = ReturnType<typeof useLayout>;

const onButton = (event: React.SyntheticEvent) =>
  event.target instanceof Element && event.target.closest("button") !== null;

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
  const min = bottom ? 560 : 260;
  const max = bottom ? 1440 : 480;
  const limit = (width: number) => Math.round(Math.min(max, Math.max(min, width)));
  const [target, setTarget] = useState<DOMRect | null>(null);

  const pin = () => {
    layout.update(edge, { ...pos, ...home });
  };

  const startPosition = useRef(home);
  const startWidth = useRef(0);

  const drag = useDrag(
    ({ first, last, movement: [dx, dy] }) => {
      const panel = ref.current;

      if (!panel) {
        return;
      }

      const rect = panel.getBoundingClientRect();

      if (first) {
        startPosition.current = { x: rect.left - panel.offsetLeft, y: rect.top - panel.offsetTop };
        setTarget(
          new DOMRect(
            panel.offsetLeft,
            panel.offsetTop,
            rect.width,
            bottom ? rect.height : innerHeight,
          ),
        );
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

  const direction = { right: -1, bottom: 2 }[edge];

  const resize = useDrag(
    ({ first, last, movement: [dx] }) => {
      if (first) {
        startWidth.current = ref.current?.offsetWidth ?? min;
      }

      layout.update(edge, { ...pos, width: limit(startWidth.current + dx * direction) }, last);
    },
    { axis: "x", pointer: { keys: false }, threshold: 0 },
  );

  const bind = drag();

  const handle = {
    ...bind,
    onPointerDown: (event: React.PointerEvent) => {
      if (!onButton(event) && (bottom || !matchMedia("(max-width:760px)").matches)) {
        bind.onPointerDown?.(event);
      }
    },
    tabIndex: 0,
    title: "Drag to move · Double-click or press Home to pin",
    onDoubleClick: (event: React.MouseEvent) => {
      if (!onButton(event)) {
        pin();
      }
    },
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
      aria-valuenow={pos.width ?? (bottom ? 760 : 320)}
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

  const docked = !pos.x && !pos.y;
  const snapping = target && docked ? " snapping" : "";

  return {
    ref,
    style,
    handle,
    size,
    outline,
    docked,
    snapping,
    hideButton,
    showButton,
    handleToggle,
  };
};

const centreStage = (canvas: HTMLCanvasElement, dock: HTMLElement, docked: boolean) => {
  const fit = () => {
    const { offsetWidth: width, offsetHeight: height } = dock;
    const across = width >= innerWidth;
    const side = docked && !across ? width : 0;
    const top = docked && across ? height : 0;

    for (const layer of document.querySelectorAll("canvas")) {
      if (layer.clientWidth === canvas.clientWidth) {
        layer.style.translate = `${-side / 2}px ${top / 3}px`;
      }
    }

    dock.parentElement?.style.setProperty("--dock", `${side}px`);
  };

  const observer = new ResizeObserver(fit);
  observer.observe(dock);
  fit();

  return () => {
    observer.disconnect();

    for (const layer of document.querySelectorAll("canvas")) {
      layer.style.translate = "";
    }
  };
};

export const Dock = ({
  layout,
  title,
  canvas,
  actions,
  children,
}: {
  layout: Layout;
  title: string;
  canvas: HTMLCanvasElement;
  actions: ReactNode;
  children: ReactNode;
}) => {
  const name = "Animation Lab";
  const panel = usePanel(layout, "right", name);
  const open = layout.visible.right;
  const { ref, docked } = panel;

  useLayoutEffect(
    () => (ref.current ? centreStage(canvas, ref.current, docked) : undefined),
    [canvas, ref, docked],
  );

  return (
    <>
      {panel.outline}
      <aside
        ref={panel.ref}
        style={panel.style}
        hidden={!open}
        aria-label={name}
        className={(panel.docked ? "docked" : "") + panel.snapping}
      >
        <Tabs.Root
          className="frame"
          value={layout.tab}
          onValueChange={(value) => {
            layout.setTab(String(value));
          }}
        >
          <header {...panel.handle}>
            <div>
              <strong>{title}</strong>
              <small>{name}</small>
            </div>
            <Button
              aria-label={`Hide ${name}`}
              title={`Hide ${name}`}
              ref={panel.hideButton}
              onClick={panel.handleToggle}
            >
              <Icon path="M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16m-8-11 3 3-3 3" />
            </Button>
            <Tabs.List className={layout.tab === "inspect" ? "segments tabs on" : "segments tabs"}>
              <Tabs.Tab value="motion">Motion</Tabs.Tab>
              <Tabs.Tab value="inspect">Inspect</Tabs.Tab>
            </Tabs.List>
          </header>
          {panel.size}
          {children}
          <div className="actions">{actions}</div>
        </Tabs.Root>
      </aside>
      <Button
        className="show"
        hidden={open}
        aria-label={`Open ${name}`}
        ref={panel.showButton}
        onClick={panel.handleToggle}
      >
        <Icon path={sliders} />
      </Button>
    </>
  );
};
