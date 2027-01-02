/* oxlint-disable outtrue/no-rebuilt-primitives -- one HTML file in the chat client's frame, styled by its own CSS from the client's theme: packages/ui and Tailwind are not in it */

import type { App, McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import { useEffect, useReducer, useState } from "react";

import type { GameCategory } from "#/components/game/data.ts";
import { CATEGORY_LABELS, GAME_CATEGORIES } from "#/components/game/data.ts";
import type { BrowseInput, BrowseOutput, GalleryGame } from "#/lib/mcp-gallery-schema.ts";
import { browseInput, browseOutput } from "#/lib/mcp-gallery-schema.ts";

const SEARCH_DELAY_MS = 250;

type Gallery =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; result: BrowseOutput };

const failed: (message: string) => Gallery = (message) => ({ message, status: "failed" });

interface ToolResult {
  isError?: boolean;
  structuredContent?: unknown;
}

const fromResult: (result: ToolResult) => Gallery = (result) => {
  if (result.isError === true) {
    return failed("The gallery could not load.");
  }

  const parsed = browseOutput.safeParse(result.structuredContent);

  return parsed.success
    ? { result: parsed.data, status: "ready" }
    : failed("The gallery sent data this view cannot read.");
};

const CategoryList = ({ categories }: { categories: readonly GameCategory[] }) => (
  <ul className="tags">
    {categories.map((category) => (
      <li key={category}>{CATEGORY_LABELS[category]}</li>
    ))}
  </ul>
);

const GameCard = ({ game, onOpen }: { game: GalleryGame; onOpen: (game: GalleryGame) => void }) => (
  <li>
    <button
      type="button"
      className="card"
      onClick={() => {
        onOpen(game);
      }}
    >
      <img src={game.cover_url} alt="" loading="lazy" className="cover" />
      <span className="card-body">
        <span className="card-name">{game.name}</span>
        <CategoryList categories={game.categories} />
      </span>
    </button>
  </li>
);

interface DetailProps {
  app: App;
  canMessage: boolean;
  game: GalleryGame;
  onBack: () => void;
}

const GameDetail = ({ app, canMessage, game, onBack }: DetailProps) => (
  <article className="detail">
    <button type="button" className="back" onClick={onBack}>
      ← All games
    </button>
    <img src={game.cover_url} alt={`${game.name} cover`} className="detail-cover" />
    <div className="detail-body">
      <h2>{game.name}</h2>
      <CategoryList categories={game.categories} />
      <p>{game.description}</p>
      <p className="host">{new URL(game.play_url).host}</p>
      <div className="actions">
        <button
          type="button"
          className="primary"
          onClick={() => {
            void app.openLink({ url: game.play_url });
          }}
        >
          Play
        </button>
        {canMessage ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              void app.sendMessage({
                content: [
                  {
                    text: `Help me build a game like ${game.name} (${game.play_url}) with Vibedgames.`,
                    type: "text",
                  },
                ],
                role: "user",
              });
            }}
          >
            Build one like it
          </button>
        ) : null}
      </div>
    </div>
  </article>
);

const browse = async (app: App, input: BrowseInput) => {
  try {
    return fromResult(await app.callServerTool({ arguments: input, name: "games_browse" }));
  } catch {
    return failed("The gallery could not load.");
  }
};

interface View {
  gallery: Gallery;
  input: BrowseInput;
  open: GalleryGame | null;
  searches: number;
}

type ViewEvent =
  | { type: "toolinput"; input: BrowseInput }
  | { type: "toolresult"; gallery: Gallery }
  | { type: "filter"; input: BrowseInput }
  | { type: "searched"; gallery: Gallery }
  | { type: "open"; game: GalleryGame }
  | { type: "back" };

const viewReducer: (view: View, event: ViewEvent) => View = (view, event) => {
  switch (event.type) {
    case "toolinput": {
      return view.searches === 0 ? { ...view, input: event.input } : view;
    }

    case "toolresult": {
      return view.searches === 0 ? { ...view, gallery: event.gallery } : view;
    }

    case "filter": {
      return { ...view, input: event.input, searches: view.searches + 1 };
    }

    case "searched": {
      return { ...view, gallery: event.gallery };
    }

    case "open": {
      return { ...view, open: event.game };
    }

    default: {
      return { ...view, open: null };
    }
  }
};

const initialView: View = { gallery: { status: "loading" }, input: {}, open: null, searches: 0 };

export const GalleryApp = () => {
  const [view, dispatch] = useReducer(viewReducer, initialView);
  const [changedContext, setChangedContext] = useState<McpUiHostContext>({});
  const { gallery, input, open, searches } = view;

  const { app, error } = useApp({
    appInfo: { name: "vibedgames-gallery", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (created) => {
      created.addEventListener("toolinput", ({ arguments: args }) => {
        const parsed = browseInput.safeParse(args ?? {});

        dispatch({ input: parsed.success ? parsed.data : {}, type: "toolinput" });
      });

      created.addEventListener("toolresult", (result) => {
        dispatch({ gallery: fromResult(result), type: "toolresult" });
      });

      created.addEventListener("hostcontextchanged", (changed) => {
        setChangedContext((previous) => ({ ...previous, ...changed }));
      });
    },
  });

  useHostStyles(app, app?.getHostContext());

  useEffect(() => {
    let current = true;

    const search = async (connected: App) => {
      const answer = await browse(connected, input);

      if (current) {
        dispatch({ gallery: answer, type: "searched" });
      }
    };

    const timer =
      app === null || searches === 0
        ? undefined
        : setTimeout(() => {
            void search(app);
          }, SEARCH_DELAY_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [app, input, searches]);

  const filter = (next: BrowseInput) => {
    dispatch({ input: next, type: "filter" });
  };

  const canMessage = app?.getHostCapabilities()?.message !== undefined;
  const theme = changedContext.theme ?? app?.getHostContext()?.theme ?? "dark";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const openGame = (game: GalleryGame) => {
    dispatch({ game, type: "open" });
    void app?.updateModelContext({
      content: [{ text: `The user is looking at ${game.name} (${game.play_url}).`, type: "text" }],
    });
  };

  if (error) {
    return <p className="notice">Could not connect to the host: {error.message}</p>;
  }

  if (app && open) {
    return (
      <GameDetail
        app={app}
        canMessage={canMessage}
        game={open}
        onBack={() => {
          dispatch({ type: "back" });
        }}
      />
    );
  }

  return (
    <main className="gallery">
      <header className="toolbar">
        <span className="brand">Vibedgames</span>
        <input
          type="search"
          aria-label="Search games"
          placeholder="Search games"
          value={input.query ?? ""}
          onChange={(event) => {
            filter({ ...input, query: event.target.value });
          }}
        />
      </header>
      <nav className="filters" aria-label="Filter by category">
        {[undefined, ...GAME_CATEGORIES].map((category) => (
          <button
            type="button"
            key={category ?? "all"}
            aria-pressed={input.category === category}
            onClick={() => {
              filter({ ...input, category });
            }}
          >
            {category === undefined ? "All" : CATEGORY_LABELS[category]}
          </button>
        ))}
      </nav>
      {gallery.status === "loading" ? <p className="notice">Loading games…</p> : null}
      {gallery.status === "failed" ? <p className="notice">{gallery.message}</p> : null}
      {gallery.status === "ready" && gallery.result.games.length === 0 ? (
        <p className="notice">No games match. Try another word or category.</p>
      ) : null}
      {gallery.status === "ready" ? (
        <ul className="grid">
          {gallery.result.games.map((game) => (
            <GameCard key={game.slug} game={game} onOpen={openGame} />
          ))}
        </ul>
      ) : null}
    </main>
  );
};
