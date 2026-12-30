import "@repo/ui/lib/css-variables";

import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, labelImage } from "#/components/game/data.ts";

/** The units `shell.webp` is drawn in; the label it leaves room for is 16:9, the shape of every clip. */
export const CARTRIDGE = { height: 244, width: 344 };

interface CartridgeProps {
  game: FeaturedGame;
  /** Holds the arrow lit where there is no pointer to light it. */
  lit?: boolean;
  /** What plays on the label over the cover, a pixel past its edges so rounding never leaves a strip of cover beside it. */
  children?: React.ReactNode;
  eager?: boolean;
}

/**
 * A game as a cartridge, at any width: `--spacing` is one unit of `shell.webp`
 * in here, so `top-45` is 45 units down whatever size it is drawn. The label is
 * as wide as the shell's notches, lettering and rim allow. Its lights answer to
 * a `group/cartridge` around it.
 */
export const Cartridge = ({ game, children, eager = false, lit = false }: CartridgeProps) => (
  <span
    style={{ "--accent": game.accent }}
    className="@container relative block aspect-[344/244] [--spacing:calc(100cqw/344)]"
  >
    <img
      src="/cartridge/shell.webp"
      alt=""
      draggable={false}
      className="absolute inset-0 size-full"
    />
    <span className="absolute top-17 right-0 h-16 w-86 bg-radial-[50%_100%_at_50%_100%] from-(--accent)/28 via-(--accent)/10 to-transparent" />
    <span className="absolute bottom-1 left-1 h-58 w-12 bg-linear-to-l from-(--accent)/18 to-transparent mask-t-from-40% mask-b-from-92%" />
    <span className="absolute top-0 right-0 flex h-36 w-94 items-center justify-center font-mono text-[calc(var(--spacing)*11)] font-medium tracking-wider text-white/85 uppercase transition-opacity in-data-seated:opacity-0">
      {CATEGORY_LABELS[game.category]}
    </span>
    <img
      src="/cartridge/led.webp"
      alt=""
      draggable={false}
      className={cn(
        "absolute top-217.5 left-159.25 w-37.5 max-w-none transition-opacity duration-300 ease-in-out",
        lit
          ? "opacity-100"
          : "opacity-0 group-hover/cartridge:opacity-100 group-focus-visible/cartridge:opacity-100 group-active/cartridge:opacity-100",
      )}
    />
    <span className="absolute top-45 left-23 aspect-video w-310 overflow-clip rounded-[calc(var(--spacing)*6)] bg-black">
      <img
        src={labelImage(game)}
        alt=""
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
      <span className="absolute -inset-px">{children}</span>
    </span>
  </span>
);
