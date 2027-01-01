import "@repo/ui/lib/css-variables";

import { cn } from "cn";

import type { FeaturedGame } from "#/components/game/data.ts";
import { CATEGORY_LABELS, labelImage } from "#/components/game/data.ts";

/** The units `shell.webp` is drawn in; the label it leaves room for is 16:9, the shape of every clip. */
export const CARTRIDGE = { height: 235, width: 344 };

/** The plastic on its own, with nothing on its label. */
export const CartridgeShell = ({ className }: { className?: string }) => (
  <img
    src="/cartridge/shell.webp"
    alt=""
    width={CARTRIDGE.width}
    height={CARTRIDGE.height}
    draggable={false}
    className={cn("h-auto w-full", className)}
  />
);

interface CartridgeProps {
  /** Colour of its glow and lights. */
  accent: string;
  /** The small capitals along its top edge, which need a cartridge some 250px wide to be read. */
  marking?: string;
  /** What is printed on the label, filling it. */
  label: React.ReactNode;
  /** Holds the arrow lit where there is no pointer to light it. */
  lit?: boolean;
  /** What plays over the label, a pixel past its edges so rounding never leaves a strip of it beside. */
  children?: React.ReactNode;
}

/**
 * A game as a cartridge, at any width: `--spacing` is one unit of `shell.webp`
 * in here, so `top-36` is 36 units down whatever size it is drawn. The label is
 * as wide as the shell's notches, lettering and rim allow. Its lights answer to
 * a `group/cartridge` around it.
 */
export const Cartridge = ({ accent, children, label, lit = false, marking }: CartridgeProps) => (
  <span
    style={{ "--accent": accent }}
    className="@container relative block aspect-[344/235] [--spacing:calc(100cqw/344)]"
  >
    <CartridgeShell className="absolute inset-0" />
    <span className="absolute top-10 right-0 h-15 w-90 bg-radial-[50%_100%_at_50%_100%] from-(--accent)/28 via-(--accent)/10 to-transparent" />
    <span className="absolute bottom-1 left-1 h-58 w-12 bg-linear-to-l from-(--accent)/18 to-transparent mask-t-from-40% mask-b-from-92%" />
    <span className="absolute top-0 right-0 flex h-26 w-97 items-center justify-center font-mono text-[calc(var(--spacing)*9)] font-medium tracking-wider text-white/85 uppercase">
      {marking}
    </span>
    <img
      src="/cartridge/led.webp"
      alt=""
      draggable={false}
      className={cn(
        "absolute top-208.5 left-159.25 w-37.5 max-w-none transition-opacity duration-300 ease-in-out",
        lit
          ? "opacity-100"
          : "opacity-0 group-hover/cartridge:opacity-100 group-focus-visible/cartridge:opacity-100 group-active/cartridge:opacity-100",
      )}
    />
    <span className="absolute top-36 left-23 aspect-video w-310 overflow-clip rounded-[calc(var(--spacing)*6)] bg-black">
      {label}
      <span className="absolute -inset-px">{children}</span>
    </span>
  </span>
);

interface LabelImageProps {
  src: string;
  eager?: boolean;
  onError?: () => void;
}

export const LabelImage = ({ eager = false, onError, src }: LabelImageProps) => (
  <img
    src={src}
    alt=""
    loading={eager ? "eager" : "lazy"}
    draggable={false}
    onError={onError}
    className="absolute inset-0 size-full object-cover"
  />
);

interface FeaturedCartridgeProps extends Pick<CartridgeProps, "children" | "lit"> {
  game: FeaturedGame;
  eager?: boolean;
}

/** A game the site features, with the label made for it and its category along the top. */
export const FeaturedCartridge = ({ eager, game, ...props }: FeaturedCartridgeProps) => (
  <Cartridge
    accent={game.accent}
    marking={CATEGORY_LABELS[game.categories[0]]}
    label={<LabelImage src={labelImage(game)} eager={eager} />}
    {...props}
  />
);
