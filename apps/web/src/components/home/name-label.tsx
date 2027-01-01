import { cn } from "cn";

import { spriteOf } from "#/components/home/owned-game.ts";

const LONG_NAME = 16;

interface NameLabelProps {
  name: string;
  /** Draws the creature: the same one every time. */
  slug: string;
}

/** The label of a cartridge with no cover: its name and a creature of its own, on the cartridge's colour. */
export const NameLabel = ({ name, slug }: NameLabelProps) => {
  const { height, pixels, width } = spriteOf(slug);
  const left = Math.min(...pixels.map(({ x }) => x));

  return (
    <span className="absolute inset-0 flex flex-col justify-between text-left bg-linear-to-br from-[color-mix(in_oklab,var(--accent),black_25%)] to-[color-mix(in_oklab,var(--accent),black_72%)] p-16">
      <svg
        aria-hidden
        viewBox={`${left} 0 ${width} ${height}`}
        className="w-72 fill-white/90 [shape-rendering:crispEdges]"
      >
        {pixels.map(({ x, y }) => (
          <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} />
        ))}
      </svg>
      <span
        className={cn(
          "line-clamp-2 font-mono leading-none font-medium text-white wrap-anywhere",
          name.length > LONG_NAME
            ? "text-[calc(var(--spacing)*22)]"
            : "text-[calc(var(--spacing)*34)]",
        )}
      >
        {name}
      </span>
    </span>
  );
};
