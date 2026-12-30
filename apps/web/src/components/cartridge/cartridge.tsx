import "@repo/ui/lib/css-variables";

import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, labelImage } from "#/components/game/data.ts";

/** The units `shell.svg` is drawn in; the label it leaves room for is 16:9, the shape of every clip. */
export const CARTRIDGE = { height: 238, width: 344 };

const ARROW = "M3.2 1.5h17.6q2 0 .8 1.6L13.4 13q-1.4 1.6-2.8 0L2.4 3.1q-1.2-1.6.8-1.6Z";

const Side = ({ className }: { className: string }) => (
  <span
    className={cn(
      "absolute h-32 bg-[url(/cartridge/grain.webp)] bg-size-[--spacing(64)] shadow-row",
      className,
    )}
  />
);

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
 * A game as a cartridge, at any width: `--spacing` is one unit of `shell.svg`
 * in here, so `top-44` is 44 units down whatever size it is drawn. It is a solid
 * with the two sides that ever turn into view, the top and the left, and the
 * corner between them. Its lights answer to a `group/cartridge` around it.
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
    className="@container relative block aspect-[344/238] [--spacing:calc(100cqw/344)]"
  >
    <span className="absolute inset-0 [perspective:--spacing(1300)]">
      <span ref={bodyRef} className={cn("absolute inset-0 transform-3d", bodyClassName)}>
        <Side className="top-0 right-4 left-10 origin-top bg-plastic-top [transform:rotateX(-90deg)]" />
        <Side className="top-10 left-0 w-218 origin-top-left bg-plastic-side [transform:rotateZ(90deg)_rotateX(-90deg)]" />
        <Side className="top-10 left-0 w-[calc(var(--spacing)*14.2)] origin-top-left bg-plastic-corner [transform:rotateZ(-45deg)_rotateX(-90deg)]" />
        <span className="absolute inset-0 overflow-clip rounded-[calc(var(--spacing)*10)] bg-plastic-hollow">
          <span className="absolute top-0 right-0 h-60 w-110 bg-linear-to-b from-[color-mix(in_oklab,var(--accent)_58%,black)] to-[color-mix(in_oklab,var(--accent)_26%,black)]" />
          <span className="absolute bottom-0 left-0 h-90 w-40 bg-linear-to-t from-[color-mix(in_oklab,var(--accent)_58%,black)] to-[color-mix(in_oklab,var(--accent)_20%,black)]" />
          <img
            src="/cartridge/shell.svg"
            alt=""
            draggable={false}
            className="absolute inset-0 size-full"
          />
          <span className="absolute top-0 right-10 flex h-36 items-center font-mono text-[calc(var(--spacing)*9)] font-medium tracking-widest text-white uppercase transition-opacity in-data-seated:opacity-0">
            {CATEGORY_LABELS[game.category]}
          </span>
          <span className="absolute top-44 right-16 left-36 aspect-video overflow-clip rounded-[calc(var(--spacing)*6)] bg-[color-mix(in_oklab,var(--accent)_24%,black)] after:absolute after:inset-0 after:rounded-[inherit] after:shadow-label">
            <img
              src={labelImage(game)}
              alt=""
              loading={eager ? "eager" : "lazy"}
              draggable={false}
              className="absolute inset-0 size-full object-cover"
            />
            {children}
          </span>
          <span className="absolute right-16 bottom-7.5 left-36 mx-auto h-15 w-24">
            <svg viewBox="0 0 24 15" className="absolute inset-0 size-full">
              <path d={ARROW} className="fill-black/45 stroke-white/20 stroke-1" />
            </svg>
            <svg
              viewBox="0 0 24 15"
              className={cn(
                "absolute inset-0 size-full overflow-visible transition-opacity duration-200",
                lit
                  ? "opacity-100"
                  : "opacity-0 group-hover/cartridge:opacity-100 group-focus-visible/cartridge:opacity-100 group-active/cartridge:opacity-100",
              )}
            >
              <path d={ARROW} className="fill-(--accent) blur-xs" />
              <path d={ARROW} className="fill-(--accent) stroke-white/70 stroke-1" />
            </svg>
          </span>
        </span>
      </span>
    </span>
  </span>
);
