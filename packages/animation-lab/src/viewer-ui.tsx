import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Tabs } from "@base-ui/react/tabs";
import { useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Dock, useLayout, usePanel } from "./dock.tsx";
import { Sections, Choices, Group, Icon, Picker, Scrub, Switch } from "./fields.tsx";
import { traces } from "./traces.ts";
import type { Adapter, Controller } from "./controller.ts";
import type { captureTools } from "./capture.ts";
import { style } from "./style.ts";

type Lab = Controller & ReturnType<typeof captureTools>;

const save = (url: string, name: string) => {
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
};

const useTasks = (lab: Lab) => {
  const [message, setMessage] = useState("");

  const task = (label: string, run: () => Promise<void>, disabled = false) => (
    <Button
      disabled={disabled || lab.busy()}
      onClick={() => {
        if (lab.busy()) {
          return;
        }

        setMessage("Capturing…");

        const execute = async () => {
          try {
            await run();
            setMessage("Done");
          } catch (error) {
            setMessage(String(error));
          }
        };

        void execute();
      }}
    >
      {label}
    </Button>
  );

  return { message, task };
};

const Capture = ({
  root,
  lab,
  live,
  task,
}: {
  root: ShadowRoot;
  lab: Lab;
  live: boolean;
  task: ReturnType<typeof useTasks>["task"];
}) => {
  const [images, setImages] = useState<string[]>([]);
  const caption = images.length === 2 ? "Baseline / Current" : "Previous / current / next";

  return (
    <Group label="Capture & compare">
      {task("Record 3 seconds", async () => {
        const blob = await lab.record();
        const url = URL.createObjectURL(blob);
        save(url, blob.type.includes("mp4") ? "clip.mp4" : "clip.webm");
        URL.revokeObjectURL(url);
      })}
      {task(
        "Contact sheet",
        async () => {
          save(await lab.captureContactSheet(), "poses.jpg");
        },
        live,
      )}
      {task(
        "Save baseline",
        async () => {
          await lab.baseline();
        },
        live,
      )}
      {task(
        "Compare",
        async () => {
          const { before, after } = await lab.compare();

          if (!before.image.startsWith("data:image/jpeg")) {
            throw new Error("Invalid baseline");
          }

          setImages([before.image, after.image]);
        },
        live,
      )}
      {task(
        "Onion skin",
        async () => {
          setImages([await lab.onionSkin()]);
        },
        live || lab.state().duration === 0,
      )}
      <Dialog.Root
        open={images.length > 0}
        onOpenChange={(open) => {
          if (!open) {
            setImages([]);
          }
        }}
      >
        <Dialog.Portal container={root}>
          <Dialog.Backdrop className="backdrop" />
          <Dialog.Popup className="modal" aria-label={caption}>
            <Dialog.Close>{caption} · Close ×</Dialog.Close>
            {images.map((src, i) => (
              <img
                key={i}
                alt={caption}
                src={src}
                style={{ width: images.length === 1 ? "100%" : "50%" }}
              />
            ))}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </Group>
  );
};

const Diagnostics = ({ lab }: { lab: Lab }) => {
  const [findings, setFindings] = useState<ReturnType<Lab["analyze"]>>([]);

  return (
    <Group label="Diagnostics">
      <Button
        onClick={() => {
          setFindings(lab.analyze());
        }}
      >
        Run checks
      </Button>
      <div className="results">
        {findings.map((f, i) => (
          <Button
            key={i}
            className={f.status}
            title={f.detail}
            onClick={() => {
              if (f.time !== undefined) {
                lab.seek(f.time);
              }
            }}
          >
            {[f.status, f.check, f.joint, f.measured?.toFixed(2)].join(" ")}
            {f.status === "fail" && <small>{f.detail}</small>}
          </Button>
        ))}
      </div>
    </Group>
  );
};

interface Clock {
  subscribe: (fn: () => void) => () => void;
  read: () => number;
}

const action = (label: string, path: string, click: () => void, disabled = false) => (
  <Button title={label} aria-label={label} disabled={disabled} onClick={click}>
    <Icon path={path} />
  </Button>
);

const readout = (duration: number | null, time: number) => {
  if (duration === null) {
    return "Live";
  }

  return duration === 0 ? "Held pose" : `${time.toFixed(2)} / ${duration.toFixed(2)} s`;
};

const Playback = ({
  lab,
  clock,
  layout,
}: {
  lab: Lab;
  clock: Clock;
  layout: ReturnType<typeof useLayout>;
}) => {
  const { character, clip } = lab.current();
  const bar = usePanel(layout, "bottom", "Playback");
  const time = useSyncExternalStore(clock.subscribe, clock.read);
  const s = lab.state();
  const live = s.duration === null;
  const still = live || s.duration === 0;

  return (
    <>
      {bar.outline}
      <footer
        hidden={!layout.visible.bottom}
        aria-label="Playback"
        ref={bar.ref}
        className={(still ? "live" : "") + bar.snapping}
        style={bar.style}
      >
        <div {...bar.handle} className="grip" aria-label="Move playback bar" />
        {bar.size}
        <div className="bar">
          {action("Restart", "M3 4v6h6M3 10a9 9 0 1 1 1 7", () => {
            lab.select(s.character, s.clip);
          })}
          {action(
            "Previous frame",
            "M5 5v14M19 5 9 12l10 7Z",
            () => {
              lab.step(-1);
            },
            still,
          )}
          {s.playing
            ? action("Pause", "M6 4h4v16H6zM14 4h4v16h-4z", () => {
                lab.play(false);
              })
            : action("Play", "M6 4v16l13-8Z", () => {
                lab.play(true);
              })}
          {action(
            "Next frame",
            "M19 5v14M5 5l10 7-10 7Z",
            () => {
              lab.step(1);
            },
            still,
          )}
          <div title={`${character.label ?? character.id} · ${clip.label ?? clip.id}`}>
            <strong>{clip.label ?? clip.id}</strong>
            <small>{readout(s.duration, time)}</small>
          </div>
        </div>
        <Scrub
          label="Time (s)"
          min={0}
          step={0.001}
          max={s.duration ?? 1}
          value={time}
          change={(n) => {
            lab.seek(n);
          }}
        />
        <Scrub label="Speed" min={0.1} step={0.05} max={2} value={s.speed} change={lab.setSpeed} />
        <Switch label="Loop" enabled={s.loop} set={lab.setLoop} disabled={still} />
        <Button
          className="hide-bar"
          ref={bar.hideButton}
          title="Hide playback"
          aria-label="Hide playback"
          onClick={() => {
            bar.handleToggle();
          }}
        >
          <Icon path="M5 9l7 7 7-7" />
        </Button>
        {!layout.saved && (
          <output className="storage">Layout cannot be saved in this browser</output>
        )}
      </footer>
      <Button
        className="show bottom"
        title="Open playback"
        aria-label="Open playback"
        hidden={layout.visible.bottom}
        ref={bar.showButton}
        onClick={bar.handleToggle}
      >
        <Icon path="M5 15l7-7 7 7" />
      </Button>
    </>
  );
};

interface Props {
  root: ShadowRoot;
  adapter: Adapter;
  lab: Lab;
  reset: () => void;
  clock: Clock;
  trail: boolean;
  setTrail: (value: boolean) => void;
  info: string;
}

const Viewer = ({ root, adapter, lab, reset, clock, trail, setTrail, info }: Props) => {
  const layout = useLayout(adapter.title);
  const { character, clip, clips } = lab.current();
  const live = !("seek" in clip);
  const views = Object.keys(adapter.views ?? {});
  const { message, task } = useTasks(lab);
  const [query, setQuery] = useState("");

  return (
    <>
      <style>{style}</style>
      <Sections value={layout.sections}>
        <Dock
          layout={layout}
          title={adapter.title}
          canvas={adapter.canvas}
          actions={
            <>
              <output>{message}</output>
              {action("Reset stage and playback", "M3 4v6h6M3 10a9 9 0 1 1 1 7", () => {
                setTrail(false);
                reset();
              })}
              {action("Reset layout", "M3 4h18v16H3zM3 15h18M8 4v11M16 4v11", layout.reset)}
              {task("Screenshot", async () => {
                save(await lab.screenshot(), "pose.png");
              })}
            </>
          }
        >
          <Tabs.Panel className="panel" value="motion">
            <div className="rows">
              <Picker
                label="Character"
                items={adapter.characters}
                value={character.id}
                root={root}
                choose={(id) => {
                  lab.select(id);
                }}
              />
            </div>
            <Choices
              label="Actions"
              query={query}
              setQuery={setQuery}
              items={clips.map((a) => ({
                ...a,
                group: a.group ?? ("seek" in a ? "Animations" : "Scenarios"),
              }))}
              value={clip.id}
              choose={(id) => {
                lab.select(character.id, id);
              }}
            />
            <div className="events">
              {!live &&
                clip.events?.map((event) => (
                  <Button
                    key={event.label}
                    onClick={() => {
                      lab.seek(event.time);
                    }}
                  >
                    {event.label}
                  </Button>
                ))}
            </div>
            <p>{info}</p>
          </Tabs.Panel>
          <Tabs.Panel className="panel" value="inspect" keepMounted>
            <Group label="Stage">
              {Object.entries(adapter.parameters ?? {}).map(([name, param]) => (
                <Scrub
                  key={name}
                  label={name}
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={param.value}
                  change={(n) => {
                    lab.setParameters({ [name]: n });
                  }}
                />
              ))}
              {views.length > 0 && (
                <Picker
                  label="Camera"
                  items={views.map((id) => ({ id }))}
                  root={root}
                  choose={lab.view}
                />
              )}
              {Object.entries(adapter.toggles ?? {}).map(([name, t]) => (
                <Switch
                  key={name}
                  label={name}
                  enabled={t.get()}
                  set={t.set}
                  disabled={t.disabled?.()}
                />
              ))}
              {adapter.project && (
                <Switch label="Trails" enabled={trail} set={setTrail} disabled={live} />
              )}
              {Object.entries(adapter.controls ?? {}).map(([key, fn]) => (
                <Button
                  key={key}
                  onClick={() => {
                    fn();
                  }}
                >
                  {key}
                </Button>
              ))}
            </Group>
            {!live && (
              <Diagnostics
                key={JSON.stringify([character.id, clip.id, lab.state().parameters])}
                lab={lab}
              />
            )}
            <Capture root={root} lab={lab} live={live} task={task} />
          </Tabs.Panel>
        </Dock>
      </Sections>
      <Playback lab={lab} layout={layout} clock={clock} />
    </>
  );
};

export const renderViewer = (root: ShadowRoot, adapter: Adapter, lab: Lab, reset: () => void) => {
  const container = document.createElement("div");
  root.append(container);
  const app = createRoot(container);
  let trail: ReturnType<typeof traces> = null;

  const setTrail = (enabled: boolean) => {
    trail?.remove();
    trail = enabled ? traces(root, adapter, lab) : null;
  };

  const listeners = new Set<() => void>();

  const clock = {
    read: () => lab.state().time,
    subscribe: (fn: () => void) => {
      listeners.add(fn);

      return () => {
        listeners.delete(fn);
      };
    },
  };

  let last = lab.current().clip;
  let snapshot = "";

  const refresh = () => {
    container.inert = lab.busy();
    const { clip } = lab.current();
    const s = lab.state();

    if (last !== clip) {
      setTrail(false);
      last = clip;
      snapshot = "";
    }

    trail?.render();
    const info = [clip.detail, adapter.info?.()].filter(Boolean).join("\n");

    const next = JSON.stringify([
      lab.busy(),
      s.character,
      s.clip,
      s.loop,
      s.playing,
      s.speed,
      s.parameters,
      info,
      Boolean(trail),
      Object.values(adapter.toggles ?? {}).map((t) => [t.get(), t.disabled?.()]),
    ]);

    if (snapshot !== next) {
      snapshot = next;
      app.render(
        <Viewer
          root={root}
          adapter={adapter}
          lab={lab}
          reset={reset}
          clock={clock}
          trail={Boolean(trail)}
          setTrail={setTrail}
          info={info}
        />,
      );
    }

    for (const fn of listeners) {
      fn();
    }
  };

  refresh();

  return {
    refresh,
    dispose() {
      setTrail(false);
      app.unmount();
    },
  };
};
