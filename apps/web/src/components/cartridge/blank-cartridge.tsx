import type { LucideIcon } from "lucide-react";

import { Cartridge } from "#/components/cartridge/cartridge.tsx";

/** A little cartridge with no game in it, an icon where the cover would be. It tops a page with nothing to show. */
export const BlankCartridge = ({ icon: Icon }: { icon: LucideIcon }) => (
  <div aria-hidden className="w-20">
    <Cartridge
      accent="var(--color-neutral-400)"
      label={
        <span className="absolute inset-0 flex items-center justify-center bg-linear-to-b from-neutral-800 to-neutral-950">
          <Icon className="size-88 text-white/70" />
        </span>
      }
    />
  </div>
);
