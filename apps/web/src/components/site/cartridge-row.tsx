import { Link } from "@tanstack/react-router";

import { FeaturedCartridge } from "#/components/cartridge/cartridge.tsx";
import { featuredGames } from "#/components/game/data.ts";

const SHOWN = featuredGames.slice(0, 4);

/** Four games from the site's shelf, each a cartridge that opens its game. */
export const CartridgeRow = () => (
  <ul className="grid grid-cols-2 gap-4 pt-16 sm:grid-cols-4">
    {SHOWN.map((game) => (
      <li key={game.slug}>
        <Link
          to="/"
          search={{ game: game.slug }}
          aria-label={`Play ${game.name}`}
          className="group/cartridge focus-visible:ring-ring block rounded-xl transition-transform duration-300 ease-out outline-none hover:-translate-y-1 focus-visible:ring-2 motion-reduce:transition-none"
        >
          <FeaturedCartridge game={game} eager />
        </Link>
      </li>
    ))}
  </ul>
);
