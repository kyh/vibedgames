import { spriteOf } from "#/components/home/owned-game.ts";

/** The label of a cartridge with no cover: a creature of its game's own, the same one every time, on the cartridge's colour. */
export const CreatureLabel = ({ slug }: { slug: string }) => {
  const { height, pixels, width } = spriteOf(slug);

  return (
    <span className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-[color-mix(in_oklab,var(--accent),black_25%)] to-[color-mix(in_oklab,var(--accent),black_72%)]">
      <svg
        aria-hidden
        viewBox={`0 0 ${width} ${height}`}
        className="w-140 fill-white/90 [shape-rendering:crispEdges]"
      >
        {pixels.map(({ x, y }) => (
          <rect key={`${x},${y}`} x={x} y={y} width={1} height={1} />
        ))}
      </svg>
    </span>
  );
};
