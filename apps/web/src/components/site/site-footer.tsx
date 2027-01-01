import { Logo } from "@repo/ui/components/logo";

import { isInternal } from "#/components/site/prose.tsx";
import { siteConfig } from "#/lib/site-config.ts";

const COLUMNS = [
  {
    heading: "Games",
    links: [
      { href: "/", label: "Play" },
      { href: "/discover", label: "Discover" },
      { href: "/references", label: "References" },
    ],
  },
  {
    heading: "Build",
    links: [
      { href: "/build", label: "Get started" },
      { href: "/install/cli", label: "Install" },
      { href: "/docs", label: "Docs" },
      { href: "/llms.txt", label: "llms.txt" },
      { href: siteConfig.repository, label: "GitHub" },
    ],
  },
  {
    heading: siteConfig.name,
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
];

/** Every top-level page and the agent entry points, at the end of a page people read. */
export const SiteFooter = ({ current }: { current: string }) => (
  <footer className="text-muted-foreground mt-32 flex flex-col justify-between gap-10 pb-16 text-(length:--text-ui)/4.5 sm:flex-row">
    <div>
      <p className="text-foreground flex items-center gap-2 text-base font-medium">
        <Logo aria-hidden className="h-3.5 w-auto" />
        {siteConfig.name}
      </p>
      <p className="mt-3">{siteConfig.description}</p>
    </div>
    <nav aria-label="Site" className="grid grid-cols-2 gap-x-14 gap-y-10 sm:grid-cols-3">
      {COLUMNS.map(({ heading, links }) => (
        <div key={heading}>
          <p className="text-foreground/50 font-medium">{heading}</p>
          <ul className="mt-1.5">
            {links.map(({ href, label }) => (
              <li key={href}>
                <a
                  href={href}
                  aria-current={href === current ? "page" : undefined}
                  rel={isInternal(href) ? undefined : "noopener noreferrer"}
                  className="hover:text-foreground inline-block py-1 aria-[current=page]:text-foreground transition-colors"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  </footer>
);
