/* oxlint-disable outtrue/wrapped-libraries -- published to npm, so it cannot import the private packages/ui */

import { Button } from "@base-ui/react/button";
import { Collapsible } from "@base-ui/react/collapsible";
import { Combobox } from "@base-ui/react/combobox";
import { Input } from "@base-ui/react/input";
import { Slider } from "@base-ui/react/slider";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { createContext, useContext, useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";

export const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={path} />
  </svg>
);

export const Sections = createContext<
  (label: string) => { open: boolean; onOpenChange: (value: boolean) => void }
>(() => {
  throw new Error("Missing layout");
});

export const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <Collapsible.Root {...useContext(Sections)(label)}>
    <Collapsible.Trigger className="summary">{label}</Collapsible.Trigger>
    <Collapsible.Panel keepMounted>
      <div className="rows">{children}</div>
    </Collapsible.Panel>
  </Collapsible.Root>
);

export const Switch = ({
  label,
  enabled,
  set,
  disabled = false,
}: {
  label: string;
  enabled: boolean;
  set: (value: boolean) => void;
  disabled?: boolean | undefined;
}) => (
  <div className="row">
    <span>{label}</span>
    <ToggleGroup
      className={enabled ? "segments on" : "segments"}
      aria-label={label}
      disabled={disabled}
      value={[enabled ? "On" : "Off"]}
      onValueChange={(values) => {
        if (values.length) {
          set(values[0] === "On");
        }
      }}
    >
      <Toggle value="Off">Off</Toggle>
      <Toggle value="On">On</Toggle>
    </ToggleGroup>
  </div>
);

interface Choice {
  id: string;
  label?: string;
  detail?: string;
  group?: string;
  key?: string;
}

export const Choices = ({
  label,
  items,
  value,
  choose,
}: {
  label: string;
  items: Choice[];
  value: string;
  choose: (id: string) => void;
}) => {
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);

  const visible = items.filter((item) =>
    [item.label, item.id, item.key, item.group]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    const container = list.current;

    const active = container?.querySelector<HTMLButtonElement>(
      `[data-choice="${CSS.escape(value)}"]`,
    );

    if (container && active) {
      container.scrollTop = active.offsetTop - (container.clientHeight - active.offsetHeight) / 2;
    }
  }, [value]);

  const placeholder = `Filter ${label.toLowerCase()}`;

  return (
    <Group label={label}>
      <div className="filter">
        <span className="count">{items.length}</span>
        <Input
          type="search"
          placeholder={placeholder}
          aria-label={placeholder}
          value={query}
          onValueChange={setQuery}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
            }

            if (e.key === "Enter" && visible[0]) {
              choose(visible[0].id);
            }
          }}
        />
        <div ref={list} className="choices">
          {Object.entries(Object.groupBy(visible, (item) => item.group ?? "")).map(
            ([group, entries]) => (
              <div key={group}>
                {group && <small>{group}</small>}
                {entries?.map((item) => (
                  <Button
                    key={item.id}
                    data-choice={item.id}
                    aria-pressed={item.id === value}
                    title={item.detail ?? item.id}
                    onClick={() => {
                      choose(item.id);
                    }}
                  >
                    {item.label ?? item.id}
                    {item.key !== undefined && <kbd>{item.key}</kbd>}
                  </Button>
                ))}
              </div>
            ),
          )}
        </div>
        {!visible.length && <small>No matches</small>}
      </div>
    </Group>
  );
};

export const Camera = ({
  items,
  choose,
  root,
}: {
  items: string[];
  choose: (id: string) => void;
  root: ShadowRoot;
}) => (
  <Combobox.Root<string>
    items={items}
    autoHighlight
    onValueChange={(value) => {
      if (value !== null) {
        choose(value);
      }
    }}
  >
    <Combobox.Trigger className="row picker" aria-label="Camera">
      <span>Camera</span>
      <span>
        <Combobox.Value placeholder="Choose view" />
      </span>
    </Combobox.Trigger>
    <Combobox.Portal container={root}>
      <Combobox.Positioner sideOffset={4} className="popup">
        <Combobox.Popup className="menu">
          <Combobox.Input aria-label="Filter camera" placeholder="Filter camera" />
          <Combobox.Empty>No matches</Combobox.Empty>
          <Combobox.List>
            {(id: string) => (
              <Combobox.Item key={id} value={id}>
                {id}
              </Combobox.Item>
            )}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  </Combobox.Root>
);

export const Scrub = ({
  label,
  min,
  max,
  step,
  value,
  change,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  change: (n: number) => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="row scrub">
      <Slider.Root min={min} max={max} step={step} value={value} onValueChange={change}>
        <Slider.Control className="track">
          <Slider.Track>
            <Slider.Indicator className="fill" />
            <Slider.Thumb className="thumb" aria-label={label} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <span title={label}>{label}</span>
      <Input
        type="number"
        aria-label={`${label} value`}
        min={min}
        max={max}
        step={step}
        value={draft ?? String(Number(value.toFixed(4)))}
        onFocus={(e) => {
          e.currentTarget.select();
        }}
        onValueChange={setDraft}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.currentTarget.value = String(value);
          }

          if (e.key === "Enter" || e.key === "Escape") {
            e.currentTarget.blur();
          }
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;

          if (draft !== null && Number.isFinite(n)) {
            change(Math.max(min, Math.min(max, n)));
          }

          setDraft(null);
        }}
      />
    </div>
  );
};
