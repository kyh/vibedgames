import type { ListedReference } from "@repo/contract/references/references-schema";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar";

import { siteConfig } from "#/lib/site-config.ts";

type Credited = Partial<Pick<ListedReference, "credit" | "game">> & Pick<ListedReference, "kind">;

const pictureAt = (address: string) => {
  const { hostname, pathname } = new URL(address);
  const owner = pathname.split("/")[1] ?? "";

  return hostname === "github.com" && owner !== ""
    ? `https://github.com/${owner}.png?size=96`
    : undefined;
};

const creatorOf = ({ credit, game, kind }: Credited) => {
  if (credit) {
    return { name: credit.name, picture: pictureAt(credit.url) };
  }

  return kind === "capture"
    ? { name: game ?? "", picture: undefined }
    : { name: siteConfig.name, picture: "/app-icon.webp" };
};

/** Who made a reference: whoever it is credited to, the game a capture is from, or us. */
export const CreatorAvatar = ({
  className,
  reference,
}: {
  className?: string;
  reference: Credited;
}) => {
  const { name, picture } = creatorOf(reference);

  return (
    name !== "" && (
      <Avatar title={name} className={className}>
        {picture !== undefined && <AvatarImage src={picture} alt="" />}
        <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
    )
  );
};
