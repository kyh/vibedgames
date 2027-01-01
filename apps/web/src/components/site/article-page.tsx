import { cn } from "cn";

import { Blocks, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { SiteFooter } from "#/components/site/site-footer.tsx";
import type { Doc } from "#/lib/doc.ts";
import { headingId } from "#/lib/doc.ts";
import { useCurrentSection } from "#/lib/use-current-section.ts";

const Contents = ({ headings }: { headings: readonly string[] }) => {
  const current = useCurrentSection(headings.map(headingId));

  return (
    <nav
      aria-label="On this page"
      className="no-scrollbar -mx-5 overflow-x-auto px-5 max-lg:mb-10 lg:sticky lg:top-24 lg:mx-0 lg:max-h-[calc(100svh-8rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-0"
    >
      <p className="text-foreground/40 mb-2 px-3 text-2xs max-lg:hidden">On this page</p>
      <ul className="flex gap-1.5 lg:flex-col lg:gap-0.5">
        {headings.map((heading) => {
          const id = headingId(heading);

          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={id === current ? "location" : undefined}
                className={cn(
                  "focus-visible:outline-ring block rounded-full px-3.5 py-2 text-(length:--text-ui)/4.5 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 lg:rounded-xl lg:px-3 lg:whitespace-normal",
                  id === current
                    ? "bg-secondary text-foreground shadow-rim"
                    : "text-foreground/70 hover:text-foreground max-lg:bg-card max-lg:shadow-rim",
                )}
              >
                {heading}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

/**
 * A page people look things up in: its sections listed on the left, where the
 * one being read stays lit, and the text on the right. The same {@link Doc} is
 * served as markdown, so the two can never disagree about what the page says.
 */
export const ArticlePage = ({
  descriptionHidden = false,
  doc,
}: {
  doc: Doc;
  /** Keeps the description off the page, where it is not part of the text: a legal page's is ours, not the contract's. */
  descriptionHidden?: boolean;
}) => (
  <div className="bg-background min-h-svh">
    <div className="mx-auto w-full max-w-280 px-5 pt-24 select-text md:px-rail-text lg:pt-28">
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-14">
        <Contents headings={doc.sections.map(({ heading }) => heading)} />
        <main className="min-w-0 text-sm/6">
          <h1 className="type-display text-4xl/[1.15]">{doc.title}</h1>
          {!descriptionHidden && (
            <p className="text-foreground/80 mt-3 text-lead/6">
              <Text text={doc.description} />
            </p>
          )}
          <div className="mt-5 space-y-4">
            <Blocks blocks={doc.lead} />
          </div>

          {doc.sections.map((section) => (
            <section key={section.heading} className="mt-14">
              <h2
                id={headingId(section.heading)}
                className="type-display scroll-mt-24 text-subsection/7"
              >
                {section.heading}
              </h2>
              <div className="mt-4 space-y-4">
                <Blocks blocks={section.blocks} />
                {section.action && <SectionAction action={section.action} />}
              </div>
            </section>
          ))}

          {doc.endnote && (
            <div className="mt-14 space-y-4 border-t pt-6 text-xs/5">
              <Blocks blocks={doc.endnote} />
            </div>
          )}
        </main>
      </div>
      <SiteFooter current={doc.path} />
    </div>
  </div>
);
