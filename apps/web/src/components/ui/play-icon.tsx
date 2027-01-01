import { cn } from "cn";
import { PlayIcon as Triangle } from "lucide-react";

/**
 * Lucide's play triangle, moved right by 4.2% of its width. Its ink weighs that
 * much to the left of its box, measured, so centring the box leaves it looking
 * off centre in a round button.
 */
export const PlayIcon = ({ className }: { className?: string }) => (
  <Triangle className={cn("translate-x-[4.2%]", className)} />
);
