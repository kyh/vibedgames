import { readStored, writeStored } from "@repo/embed";
import { isJsonNumber, isJsonObject, isJsonString } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import type { CustomProp } from "./custom-props.ts";
import { CUSTOM_PROPS } from "./custom-props.ts";
import type { FloorKind } from "./custom-map.ts";
import { parseJsonText } from "../shared/json.ts";

export interface MapFile {
  version: 1;
  streets: { add: [number, number][]; remove: [number, number][] };
  floor: [number, number, FloorKind][];
  props: CustomProp[];
  clear?: [number, number][];
}

let runtimeMap: MapFile | null = null;

export const setRuntimeMap = (m: MapFile) => {
  runtimeMap = m;
};

export const getRuntimeMap = () => runtimeMap;

const floorKindOf = (v: JsonValue | undefined) =>
  v === "plaza" || v === "grass" || v === "sand" ? v : null;

const pairList = (v: JsonValue | undefined) => {
  if (!Array.isArray(v)) {
    return [];
  }

  const out: [number, number][] = [];

  for (const p of v) {
    if (Array.isArray(p) && isJsonNumber(p[0]) && isJsonNumber(p[1])) {
      out.push([p[0], p[1]]);
    }
  }

  return out;
};

export const parseMapFile: (raw: JsonValue) => MapFile | null = (raw) => {
  if (!isJsonObject(raw)) {
    return null;
  }

  if (raw.version !== 1) {
    return null;
  }

  const streets = isJsonObject(raw.streets) ? raw.streets : {};
  const floor: [number, number, FloorKind][] = [];

  if (Array.isArray(raw.floor)) {
    for (const f of raw.floor) {
      if (!Array.isArray(f) || !isJsonNumber(f[0]) || !isJsonNumber(f[1])) {
        continue;
      }

      const kind = floorKindOf(f[2]);

      if (kind !== null) {
        floor.push([f[0], f[1], kind]);
      }
    }
  }

  const props: CustomProp[] = [];

  if (Array.isArray(raw.props)) {
    for (const q of raw.props) {
      if (!isJsonObject(q)) {
        continue;
      }

      if (!isJsonString(q.model) || !isJsonNumber(q.u) || !isJsonNumber(q.v)) {
        continue;
      }

      const prop: CustomProp = {
        model: q.model,
        s: isJsonNumber(q.s) ? q.s : 1,
        u: q.u,
        v: q.v,
        yaw: isJsonNumber(q.yaw) ? q.yaw : 0,
      };

      props.push(q.solid === true ? { ...prop, solid: true } : prop);
    }
  }

  return {
    clear: pairList(raw.clear),
    floor,
    props,
    streets: { add: pairList(streets.add), remove: pairList(streets.remove) },
    version: 1,
  };
};

const PROPS_KEY = "crazy-waymo:map-props";

export const loadLocalProps = () => {
  try {
    const raw = readStored(PROPS_KEY);

    if (raw === null || raw === "") {
      return [];
    }

    const parsed = parseJsonText(raw);
    const m = parseMapFile({ floor: [], props: parsed, streets: {}, version: 1 });

    return m ? m.props : [];
  } catch {
    return [];
  }
};

export const saveLocalProps = (props: readonly CustomProp[]) =>
  writeStored(PROPS_KEY, JSON.stringify(props));

export const activeMapProps = (editor: boolean) => {
  if (runtimeMap) {
    return runtimeMap.props;
  }

  return editor ? [...CUSTOM_PROPS, ...loadLocalProps()] : CUSTOM_PROPS;
};
