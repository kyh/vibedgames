import { useState } from "react";

import { prefersReducedMotion } from "#/components/dock/cartridge-trip.tsx";

/** Whether a cartridge is under the mouse or has keyboard focus, when its clip plays. Spread `holdProps` on its link. */
export const useHeld = () => {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  return {
    held: hovered || focused,
    holdProps: {
      onBlur: () => {
        setFocused(false);
      },
      onFocus: (event: React.FocusEvent) => {
        setFocused(event.currentTarget.matches(":focus-visible") && !prefersReducedMotion());
      },
      onPointerEnter: (event: React.PointerEvent) => {
        setHovered(event.pointerType === "mouse" && !prefersReducedMotion());
      },
      onPointerLeave: () => {
        setHovered(false);
      },
    },
  };
};
