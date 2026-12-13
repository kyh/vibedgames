import type { FishingSpot } from "../data/fish";

export const HOME_REGION = "Home Valley";
const LAKE = "Pine Lake";
const FIELDS = "Windmill Fields";
const COVE = "Shell Cove";
const QUARRY = "Copper Quarry";
const GARDEN = "Memorial Garden";

export const REGION_NAMES: readonly string[] = [HOME_REGION, LAKE, FIELDS, COVE, QUARRY, GARDEN];

// Names change at bridge crossings.
export const regionAt = (x: number, y: number): string => {
  if (y >= 39 && x >= 109) {
    return COVE;
  }
  if (y >= 39 && x >= 67) {
    return FIELDS;
  }
  if (x >= 86) {
    return LAKE;
  }
  if (y >= 68) {
    return GARDEN;
  }
  if (y >= 48 || (x < 18 && y >= 40)) {
    return QUARRY;
  }
  return HOME_REGION;
};

// Use the bobber tile so the preview and catch agree at region boundaries.
export const fishingSpotAt = (tx: number, ty: number): FishingSpot => {
  const region = regionAt(tx, ty);
  if (region === LAKE) {
    return "lake";
  }
  return region === COVE ? "cove" : "valley";
};
