import { gameUrl } from "@repo/contract/games/featured-games";
import { WRAPPER_FRAME_NAME } from "@repo/embed/host";
import { GAME_FRAME_TITLE } from "#/components/canvas/game-frame.ts";

interface Props {
  url?: string;
}

export const Iframe = ({ url }: Props) => (
  // oxlint-disable-next-line react/iframe-missing-sandbox -- games are first-party builds on their own origin, and every token they need (scripts, storage, pointer lock) adds back to a sandbox until it grants nothing
  <iframe
    key={url}
    name={WRAPPER_FRAME_NAME}
    src={url}
    className="size-full"
    title={GAME_FRAME_TITLE}
    allow="camera; microphone"
    allowFullScreen={url === gameUrl("turbo-tackle")}
  />
);
