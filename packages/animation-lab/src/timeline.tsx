/* oxlint-disable outtrue/wrapped-libraries -- published to npm, so it cannot import the private packages/ui */
import { Button } from "@base-ui/react/button";
import { Collapsible } from "@base-ui/react/collapsible";
import { Slider } from "@base-ui/react/slider";
import { Toggle } from "@base-ui/react/toggle";
import { useContext, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Finding } from "./analysis.ts";
import type { Controller } from "./controller.ts";
import { Resize, usePanel } from "./dock.tsx";
import type { Layout } from "./dock.tsx";
import { action, Icon, NumberField, Sections } from "./fields.tsx";
import { rulerTicks } from "./tracks.ts";
import type { Track } from "./tracks.ts";

export interface Clock {
  subscribe: (fn: () => void) => () => void;
  read: () => number;
}

const useTime = (clock: Clock) => useSyncExternalStore(clock.subscribe, clock.read);

const percent = (share: number) => `${share * 100}%`;

const Row = ({ kind, label, children }: { kind: string; label: string; children: ReactNode }) => (
  <div className="line" data-kind={kind}>
    <span title={label}>{label}</span>
    <div className="lane">{children}</div>
  </div>
);

const Mark = ({ at, label, seek }: { at: number; label: string; seek: () => void }) => (
  <Button
    className="mark"
    style={{ left: percent(at) }}
    title={label}
    onPointerDown={(event) => {
      event.stopPropagation();
    }}
    onClick={seek}
  >
    <span>{label}</span>
  </Button>
);

const curvePath = (curve: number[]) =>
  `M0 1${curve.map((n, i) => `L${(i + 0.5) / curve.length} ${1 - n}`).join("")}L1 1Z`;

const Lane = ({
  track,
  duration,
  seek,
}: {
  track: Track;
  duration: number;
  seek: (time: number) => void;
}) => {
  const { kind, label, spans, curve } = track;

  return (
    <Row kind={kind} label={label}>
      {kind === "event" &&
        spans.map(([at]) => (
          <Mark
            key={at}
            at={at}
            label={label}
            seek={() => {
              seek(at * duration);
            }}
          />
        ))}
      {kind !== "event" &&
        spans.map(([from, to], i) => (
          <i key={from} style={{ left: percent(from), width: percent(to - from) }}>
            {kind === "frames" ? i + 1 : "Planted"}
          </i>
        ))}
      {curve && (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
          <path d={curvePath(curve)} />
        </svg>
      )}
    </Row>
  );
};

const Playhead = ({
  clock,
  duration,
  seek,
  step,
}: {
  clock: Clock;
  duration: number;
  seek: (time: number) => void;
  step: (direction: number) => void;
}) => (
  <Slider.Root
    className="playhead"
    min={0}
    max={duration}
    step={0.001}
    value={useTime(clock)}
    onValueChange={seek}
    onKeyDownCapture={(event) => {
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];

      if (direction !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        step(direction);
      }
    }}
  >
    <Slider.Control className="track">
      <Slider.Track>
        <Slider.Thumb className="needle" aria-label="Time" />
      </Slider.Track>
    </Slider.Control>
  </Slider.Root>
);

const Range = ({ lab, duration }: { lab: Controller; duration: number }) => {
  const [from, to] = lab.state().range ?? [0, duration];
  const shortest = Math.min(0.05, duration / 2);

  const move = (index: number, time: number) => {
    const at =
      index === 0
        ? Math.max(0, Math.min(time, to - shortest))
        : Math.max(time > duration - 0.002 ? duration : time, from + shortest);

    lab.setRange(index === 0 ? [at, to] : [from, at]);

    if (!lab.state().playing) {
      lab.seek(at);
    }
  };

  const thumb = (index: 0 | 1, label: string) => (
    <Slider.Thumb
      index={index}
      aria-label={label}
      onKeyDownCapture={(event) => {
        const steps = { ArrowLeft: -1, ArrowRight: 1, " ": 0 }[event.key];

        if (steps !== undefined) {
          event.preventDefault();
          event.stopPropagation();
        }

        if (steps === -1 || steps === 1) {
          move(index, (index === 0 ? from : to) + steps / 60);
        }
      }}
    />
  );

  return (
    <Slider.Root
      className="range"
      min={0}
      max={duration}
      step={0.001}
      thumbCollisionBehavior="none"
      value={[from, to]}
      onValueChange={(next, { activeThumbIndex }) => {
        move(activeThumbIndex, next[activeThumbIndex] ?? 0);
      }}
    >
      <Slider.Control className="track">
        <Slider.Track>
          <Slider.Indicator className="part" />
          {thumb(0, "Loop from")}
          {thumb(1, "Loop to")}
        </Slider.Track>
      </Slider.Control>
    </Slider.Root>
  );
};

const Head = ({ clock, duration }: { clock: Clock; duration: number }) => (
  <b style={{ left: percent(useTime(clock) / duration) }} />
);

const Time = ({
  clock,
  duration,
  seek,
}: {
  clock: Clock;
  duration: number;
  seek: (time: number) => void;
}) => (
  <NumberField
    label="Time"
    min={0}
    max={duration}
    step={0.001}
    value={useTime(clock)}
    change={seek}
  />
);

const Tracks = ({
  lab,
  tracks,
  failures,
  clock,
  duration,
  name,
  seek,
  step,
}: {
  lab: Controller;
  tracks: Track[];
  failures: Finding[];
  clock: Clock;
  duration: number;
  name: string;
  seek: (time: number) => void;
  step: (direction: number) => void;
}) => {
  const sections = useContext(Sections);
  const { range } = lab.state();
  const joints = tracks.filter((track) => track.kind === "joint");

  const lane = (track: Track) => (
    <Lane key={track.kind + track.label} track={track} duration={duration} seek={seek} />
  );

  return (
    <div className="tracks">
      <div className="sheet">
        <div className="line ruler">
          <span>Seconds</span>
          <div className="lane">
            {rulerTicks(duration).map((time) => (
              <small key={time} style={{ left: percent(time / duration) }}>
                {time}
              </small>
            ))}
            <Head clock={clock} duration={duration} />
          </div>
        </div>
        <div className="line" data-kind="clip">
          <span>
            Clip
            {range &&
              action("Loop the whole clip", "M6 6l12 12M18 6 6 18", () => {
                lab.setRange(null);
              })}
          </span>
          <div className="lane">
            <i style={{ left: 0, width: "100%" }}>{name}</i>
            <Range lab={lab} duration={duration} />
          </div>
        </div>
        {failures.length > 0 && (
          <Row kind="failed" label="Failed checks">
            {failures.map(({ time = 0, check, joint, detail }) => (
              <Mark
                key={check + joint}
                at={time / duration}
                label={[check, joint, detail].filter(Boolean).join(" · ")}
                seek={() => {
                  seek(time);
                }}
              />
            ))}
          </Row>
        )}
        {tracks.filter((track) => track.kind !== "joint").map(lane)}
        {joints.length > 0 && (
          <Collapsible.Root {...sections("Joints")}>
            <Collapsible.Trigger className="summary">
              Joint speed <small>{joints.length}</small>
            </Collapsible.Trigger>
            <Collapsible.Panel>{joints.map(lane)}</Collapsible.Panel>
          </Collapsible.Root>
        )}
        {range && (
          <div className="outside" aria-hidden>
            <b style={{ width: percent(range[0] / duration) }} />
            <b style={{ left: percent(range[1] / duration), right: 0 }} />
          </div>
        )}
        <Playhead clock={clock} duration={duration} seek={seek} step={step} />
      </div>
    </div>
  );
};

export const Timeline = ({
  lab,
  clock,
  layout,
  tracks,
  failures,
}: {
  lab: Controller;
  clock: Clock;
  layout: Layout;
  tracks: Track[];
  failures: Finding[];
}) => {
  const panel = usePanel(layout, "bottom");
  const { clip } = lab.current();
  const { character, clip: id, duration, playing, loop, range } = lab.state();
  const still = duration === null || duration === 0;
  const name = clip.label ?? clip.id;

  const seek = (time: number) => {
    lab.seek(time);
  };

  const step = (direction: number) => {
    lab.step(direction);
  };

  return (
    <>
      <footer
        hidden={!panel.open}
        aria-label="Timeline"
        className={still ? "still" : ""}
        style={still ? undefined : { height: layout.size.bottom }}
      >
        {!still && <Resize layout={layout} edge="bottom" name="timeline" />}
        <div className="transport">
          <div>
            <Button
              ref={panel.hideButton}
              title="Hide timeline"
              aria-label="Hide timeline"
              onClick={panel.handleToggle}
            >
              <Icon path="M5 9l7 7 7-7" />
            </Button>
            <strong title={name}>{name}</strong>
          </div>
          <div className="bar">
            {action("Restart", "M3 4v6h6M3 10a9 9 0 1 1 1 7", () => {
              if (range) {
                lab.seek(range[0]);
                lab.play();
              } else {
                lab.select(character, id);
              }
            })}
            {action(
              "Previous frame",
              "M5 5v14M19 5 9 12l10 7Z",
              () => {
                step(-1);
              },
              still,
            )}
            {playing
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
                step(1);
              },
              still,
            )}
            <Toggle
              aria-label="Loop"
              title="Loop"
              disabled={still}
              pressed={loop}
              onPressedChange={(pressed) => {
                lab.setLoop(pressed);
              }}
            >
              <Icon path="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />
            </Toggle>
          </div>
          <div className="time">
            {still ? (
              <small>{duration === null ? "Live, nothing to scrub" : "Held pose"}</small>
            ) : (
              <>
                <Time clock={clock} duration={duration} seek={seek} />
                <small>/ {duration.toFixed(2)} s</small>
              </>
            )}
          </div>
        </div>
        {!still && (
          <Tracks
            lab={lab}
            tracks={tracks}
            failures={failures}
            clock={clock}
            duration={duration}
            name={name}
            seek={seek}
            step={step}
          />
        )}
        {!layout.saved && (
          <output className="storage">Layout cannot be saved in this browser</output>
        )}
      </footer>
      <Button
        className="show bottom"
        title="Open timeline"
        aria-label="Open timeline"
        hidden={panel.open}
        ref={panel.showButton}
        onClick={panel.handleToggle}
      >
        <Icon path="M5 15l7-7 7 7" />
      </Button>
    </>
  );
};
