import "@repo/ui/lib/css-variables";

import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { labelImage } from "#/components/game/data.ts";

/** The units `shell.webp` is drawn in; the label it leaves room for is 16:9, the shape of every clip. */
export const CARTRIDGE = { height: 273, width: 344 };

const EDGE_LAYERS = [
  "[transform:translateZ(--spacing(-18))]",
  "[transform:translateZ(--spacing(-15))]",
  "[transform:translateZ(--spacing(-12))]",
  "[transform:translateZ(--spacing(-9))]",
  "[transform:translateZ(--spacing(-6))]",
  "[transform:translateZ(--spacing(-3))]",
];

interface CartridgeProps {
  game: FeaturedGame;
  /** The solid itself, which turns about the middle of its front. */
  bodyRef?: React.Ref<HTMLSpanElement>;
  bodyClassName?: string;
  /** Holds the arrow lit where there is no pointer to light it. */
  lit?: boolean;
  /** What plays on the label over the cover. */
  children?: React.ReactNode;
  eager?: boolean;
}

/**
 * A game as a cartridge, at any width: `--spacing` is one unit of `shell.webp`
 * in here, so `top-66` is 66 units down whatever size it is drawn. Its thickness
 * is its outline stacked behind the front, which keeps every notch in it a notch
 * from the side. Its lights answer to a `group/cartridge` around it.
 */
export const Cartridge = ({
  game,
  bodyRef,
  bodyClassName,
  children,
  eager = false,
  lit = false,
}: CartridgeProps) => (
  <span
    style={{ "--accent": game.accent }}
    className="@container relative block aspect-[344/273] [--spacing:calc(100cqw/344)]"
  >
    <span className="absolute inset-0 [perspective:--spacing(1300)]">
      <span ref={bodyRef} className={cn("absolute inset-0 transform-3d", bodyClassName)}>
        {EDGE_LAYERS.map((depth) => (
          <span
            key={depth}
            className={cn(
              "absolute inset-0 bg-[url(/cartridge/edge.webp)] bg-size-[100%_100%]",
              depth,
            )}
          />
        ))}
        <span className="absolute inset-0">
          <img
            src="/cartridge/shell.webp"
            alt=""
            draggable={false}
            className="absolute inset-0 size-full"
          />
          <span className="absolute top-27 right-0 h-15 w-78 bg-radial-[50%_100%_at_50%_100%] from-(--accent)/24 via-(--accent)/8 to-transparent" />
          <span className="absolute bottom-1 left-13 h-68 w-15 bg-linear-to-l from-(--accent)/15 to-transparent mask-t-from-40% mask-b-from-92%" />
          <span className="absolute top-66 left-52 h-145 w-258 overflow-clip rounded-[calc(var(--spacing)*6)] bg-black">
            <img
              src={labelImage(game)}
              alt=""
              loading={eager ? "eager" : "lazy"}
              draggable={false}
              className="absolute inset-0 size-full object-cover"
            />
            {children}
          </span>
          <img
            src="/cartridge/led.webp"
            alt=""
            draggable={false}
            className={cn(
              "absolute top-206 left-134 w-94 max-w-none transition-opacity duration-300 ease-in-out",
              lit
                ? "opacity-100"
                : "opacity-0 group-hover/cartridge:opacity-100 group-focus-visible/cartridge:opacity-100 group-active/cartridge:opacity-100",
            )}
          />
        </span>
      </span>
    </span>
  </span>
);
