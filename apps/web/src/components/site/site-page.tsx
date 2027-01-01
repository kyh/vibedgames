import { cn } from "cn";
import type { HTMLMotionProps } from "motion/react";
import { motion } from "motion/react";

import { Text } from "#/components/site/prose.tsx";
import { SiteFooter } from "#/components/site/site-footer.tsx";
import { headingId } from "#/lib/doc.ts";

const WIDTHS = { narrow: "max-w-3xl", wide: "max-w-234" };

/**
 * The column a page sits in, clear of the rail and the title beside the logo:
 * narrow for a page people work in (games, settings, admin), wide for one they read.
 */
export const PageColumn = ({
  children,
  width,
}: {
  children: React.ReactNode;
  width: keyof typeof WIDTHS;
}) => (
  <div className="px-5 pt-24 pb-16 md:px-rail-text lg:pt-28">
    <div className={cn("mx-auto w-full", WIDTHS[width])}>{children}</div>
  </div>
);

/** A page people read: the wide column, with the footer at its end. */
export const SitePage = ({ children, current }: { children: React.ReactNode; current: string }) => (
  <PageColumn width="wide">
    <div className="select-text">
      {children}
      <SiteFooter current={current} />
    </div>
  </PageColumn>
);

/** A page that fills the screen with things to pick from, clear of the rail and the bottom bar. */
export const BrowsePage = (props: Omit<HTMLMotionProps<"main">, "className">) => (
  <motion.main
    {...props}
    className="min-h-svh px-4 pt-rail-text pb-[calc(env(safe-area-inset-bottom)+9rem)] md:px-rail-text"
  />
);

/** The headline of a page that makes a pitch. */
export const HeroTitle = ({ children }: { children: React.ReactNode }) => (
  <h1 className="type-display text-4xl/[1.05] text-balance sm:text-5xl/[1.05]">{children}</h1>
);

/** The top of a page that makes a pitch: its headline, a line under it, and what to do next. */
export const Hero = ({
  title,
  lead,
  actions,
}: {
  title: React.ReactNode;
  lead: string;
  actions?: React.ReactNode;
}) => (
  <header className="flex flex-col items-center text-center">
    <HeroTitle>{title}</HeroTitle>
    <p className="text-muted-foreground mt-5 max-w-xl text-base/6 text-pretty">
      <Text text={lead} />
    </p>
    {actions !== undefined && (
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">{actions}</div>
    )}
  </header>
);

const COLUMNS = {
  2: "sm:grid-cols-2",
  3: "md:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

/** Cards side by side. */
export const CardGrid = ({
  children,
  columns,
}: {
  children: React.ReactNode;
  columns: keyof typeof COLUMNS;
}) => <ul className={cn("grid gap-3", COLUMNS[columns])}>{children}</ul>;

/** The name of a page people look things up in, at the top of it. */
export const PageTitle = ({ children }: { children: React.ReactNode }) => (
  <h1 className="type-display text-4xl/[1.15]">{children}</h1>
);

/** A section's heading. `name` is what the page's markdown calls it, which its link is made from. */
export const SectionTitle = ({ children, name }: { children: React.ReactNode; name: string }) => (
  <h2
    id={headingId(name)}
    className="type-display scroll-mt-24 text-3xl/[1.15] whitespace-pre-line"
  >
    {children}
  </h2>
);
