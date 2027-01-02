export const noEffects = { burn: 0, burnOwner: -1, burnTick: 0, chill: 0, shock: 0 };

export type Effects = typeof noEffects;

const burns = new Map([
  ["salvo", 1.5],
  ["spark", 1.5],
  ["cinderwave", 2.5],
  ["meteor", 2.5],
  ["shell", 1.5],
  ["quake", 1.5],
  ["sunlance", 2],
  ["corona", 2],
  ["daybreak", 1],
  ["zenith", 2],
]);

const chills = new Map([
  ["shard", 1.2],
  ["glacier", 1.5],
  ["blizzard", 0.8],
  ["bloom", 2],
  ["zero", 2],
]);

const shocking = new Set(["thunderclap", "dragon"]);

export const inflict = (target: Effects, kind: string, owner: number) => {
  const burn = burns.get(kind);

  if (burn !== undefined && burn >= target.burn) {
    target.burn = burn;
    target.burnOwner = owner;
  }

  target.chill = Math.max(target.chill, chills.get(kind) ?? 0);

  if (shocking.has(kind)) {
    target.shock = 2;
  }
};

const halfMillisecond = 0.0005;

export const effectTime = (duration: number, dt: number) =>
  duration - dt < halfMillisecond ? 0 : duration - dt;

export const advanceBurn = (target: Effects, dt: number) => {
  if (target.burn <= 0) {
    return 0;
  }

  const elapsed = target.burnTick + Math.min(dt, target.burn);
  const ticks = Math.floor((elapsed + halfMillisecond) / 0.5);
  target.burn = effectTime(target.burn, dt);

  if (target.burn === 0) {
    target.burnTick = 0;
    target.burnOwner = -1;
  } else {
    target.burnTick = Math.max(0, elapsed - ticks * 0.5);
  }

  return ticks;
};

const support = new Set(["mirror", "shell", "daybreak", "jade", "shroud"]);

export const recharge = (
  cooldowns: number[],
  spells: readonly { kind: string }[],
  shock: number,
  dt: number,
) => {
  const delay = Math.min(dt, shock) * 0.5;

  return cooldowns.map((seconds, slot) => {
    const impaired = delay > 0 && slot !== 1 && !support.has(spells[slot]?.kind ?? "");

    return Math.max(0, seconds - (impaired ? dt - delay : dt));
  });
};
