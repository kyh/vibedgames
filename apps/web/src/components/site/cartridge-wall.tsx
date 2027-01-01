import { FeaturedCartridge } from "#/components/cartridge/cartridge.tsx";
import { featuredGames } from "#/components/game/data.ts";
import { cn } from "cn";

const COLUMNS = [0, 1, 2].map((column) => featuredGames.filter((_, i) => i % 3 === column));

/** The site's games as cartridges in columns that slide past each other, fading out at the edges. */
export const CartridgeWall = ({ className }: { className?: string }) => (
  <div
    aria-hidden
    className={cn(
      "mask-t-from-60% mask-b-from-60% mask-l-from-40% grid grid-cols-3 gap-3 overflow-hidden",
      className,
    )}
  >
    {COLUMNS.map((games, column) => (
      <div
        key={column}
        className={cn(
          "animate-rise h-max motion-reduce:animate-none",
          column % 2 === 1 && "direction-reverse",
        )}
      >
        {[...games, ...games].map((game, i) => (
          <div key={i} className="pb-3">
            <FeaturedCartridge game={game} />
          </div>
        ))}
      </div>
    ))}
  </div>
);
