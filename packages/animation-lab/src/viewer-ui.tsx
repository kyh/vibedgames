/* oxlint-disable outtrue/wrapped-libraries -- published to npm, so it cannot import the private packages/ui */

import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Dock, frameStage, useLayout } from "./dock.tsx";
import { action, Sections, Choices, Group, Picker, Scrub, Switch } from "./fields.tsx";
import { Timeline } from "./timeline.tsx";
import type { Clock } from "./timeline.tsx";
import { buildTracks } from "./tracks.ts";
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

type Findings = ReturnType<Lab["analyze"]>;

const Diagnostics = ({
  lab,
  findings,
  setFindings,
}: {
  lab: Lab;
  findings: Findings;
  setFindings: (findings: Findings) => void;
}) => (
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

const useTracks = (lab: Lab, revision: string) => {
  const { clip } = lab.current();
  const busy = lab.busy();

  const [baked, setBaked] = useState<{
    revision: string;
    tracks: ReturnType<typeof buildTracks>;
  }>();

  useEffect(() => {
    const bake = () => {
      if (!busy && "seek" in clip && clip.duration > 0) {
        const count = Math.min(240, Math.max(30, Math.ceil(clip.duration * 60)));
        setBaked({ revision, tracks: buildTracks(clip, lab.sample(count)) });
      }
    };

    const timer = setTimeout(bake, 150);

    return () => {
      clearTimeout(timer);
    };
  }, [lab, clip, busy, revision]);

  if (!("seek" in clip) || clip.duration === 0) {
    return [];
  }

  if (baked?.revision === revision) {
    return baked.tracks;
  }

  const pending = baked?.tracks.filter((track) => track.kind === "joint") ?? [];

  return [...buildTracks(clip, []), ...pending.map((track) => ({ ...track, curve: [] }))];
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
  const container = useRef<HTMLDivElement>(null);
  const { character, clip, clips } = lab.current();
  const live = !("seek" in clip);
  const views = Object.keys(adapter.views ?? {});
  const { message, task } = useTasks(lab);
  const { parameters, speed } = lab.state();
  const revision = JSON.stringify([character.id, clip.id, parameters]);
  const tracks = useTracks(lab, revision);
  const [checked, setChecked] = useState<{ revision: string; findings: Findings }>();
  const findings = checked?.revision === revision ? checked.findings : [];

  useLayoutEffect(
    () => (container.current ? frameStage(adapter.canvas, container.current) : undefined),
    [adapter],
  );

  return (
    <div ref={container}>
      <style>{style}</style>
      <Sections value={layout.sections}>
        <Dock
          layout={layout}
          side="left"
          name="actions"
          title={adapter.title}
          subtitle="Animation Lab"
        >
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
            items={clips.map((a) => ({
              ...a,
              group: a.group ?? ("seek" in a ? "Animations" : "Scenarios"),
            }))}
            value={clip.id}
            choose={(id) => {
              lab.select(character.id, id);
            }}
          />
        </Dock>
        <Dock
          layout={layout}
          side="right"
          name="inspector"
          title={clip.label ?? clip.id}
          subtitle={character.label ?? character.id}
        >
          <div className="panel">
            <p>{info}</p>
            <Group label="Playback">
              <Scrub
                label="Speed"
                min={0.1}
                step={0.05}
                max={2}
                value={speed}
                change={lab.setSpeed}
              />
            </Group>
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
                lab={lab}
                findings={findings}
                setFindings={(next) => {
                  setChecked({ revision, findings: next });
                }}
              />
            )}
            <Capture root={root} lab={lab} live={live} task={task} />
          </div>
          <div className="actions">
            <output>{message}</output>
            {action("Reset stage and playback", "M3 4v6h6M3 10a9 9 0 1 1 1 7", () => {
              setTrail(false);
              reset();
            })}
            {action("Reset layout", "M3 4h18v16H3zM3 15h18M8 4v11M16 4v11", layout.reset)}
            {task("Screenshot", async () => {
              save(await lab.screenshot(), "pose.png");
            })}
          </div>
        </Dock>
        <Timeline
          lab={lab}
          layout={layout}
          clock={clock}
          tracks={tracks}
          failures={findings.filter((f) => f.status === "fail" && f.time !== undefined)}
        />
      </Sections>
    </div>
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
      s.range,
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
