import { GitHubIcon, XIcon } from "#/components/ui/brand-icons.tsx";
import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";

const GITHUB_URL = "https://github.com/kyh/vibedgames";
const X_URL = "https://x.com/kaiyuhsu";

export const SocialLinks = () => (
  <FadeInBlur className="fixed right-0 bottom-0 z-10 flex h-rail items-center gap-4 px-4">
    <a
      href={X_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="X"
      className="text-muted-foreground hover:text-foreground py-1.5 transition"
    >
      <XIcon className="size-4" />
    </a>
    <a
      href={GITHUB_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="GitHub"
      className="text-muted-foreground hover:text-foreground py-1.5 transition"
    >
      <GitHubIcon className="size-4" />
    </a>
  </FadeInBlur>
);
