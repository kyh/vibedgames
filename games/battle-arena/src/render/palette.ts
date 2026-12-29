const SLOT_COLORS = [
  0x5b_6c_ff, 0x35_c9_5a, 0xb0_5c_ff, 0xff_74_c4, 0xff_d0_2e, 0xf6_f0_e2,
] as const;

export const LOCAL_COLOR = 0x46_e0_ff;

/** The colour of a camp and of the hero who spawns there. The local player's own is LOCAL_COLOR. */
export const slotColor = (slot: number) => SLOT_COLORS[slot % SLOT_COLORS.length] ?? SLOT_COLORS[0];
