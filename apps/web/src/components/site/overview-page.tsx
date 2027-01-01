import { cn } from "cn";

import { Blocks, CARD, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { PageTitle, SectionTitle, SitePage } from "#/components/site/site-page.tsx";
import type { Doc, Section } from "#/lib/doc.ts";
import { headingId } from "#/lib/doc.ts";

const isWide = ({ blocks }: Section) => blocks.every(({ kind }) => kind === "cards");

const WideSection = ({ section }: { section: Section }) => (
  <section className="mt-28">
    <div className="text-center">
      <SectionTitle name={section.heading}>{section.heading}</SectionTitle>
    </div>
    <div className="mt-10">
      <Blocks blocks={section.blocks} />
    </div>
  </section>
);

const TextSection = ({ section }: { section: Section }) => (
  <section className="mx-auto mt-28 max-w-160">
    <div className="text-center">
      <SectionTitle name={section.heading}>{section.heading}</SectionTitle>
    </div>
    <div className="mt-8 space-y-4 text-base/6">
      <Blocks blocks={section.blocks} />
    </div>
    {section.action && (
      <div className="mt-8 flex justify-center">
        <SectionAction action={section.action} />
      </div>
    )}
  </section>
);

const RowSection = ({ section }: { section: Section }) => (
  <section
    className={cn(
      CARD,
      "flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:gap-12",
    )}
  >
    <div className="max-w-160">
      <h2 id={headingId(section.heading)} className="scroll-mt-24 text-base font-medium">
        {section.heading}
      </h2>
      <div className="mt-1 space-y-2 text-sm/5.5">
        <Blocks blocks={section.blocks} />
      </div>
    </div>
    {section.action && (
      <div className="shrink-0">
        <SectionAction action={section.action} />
      </div>
    )}
  </section>
);

interface OverviewPageProps {
  doc: Doc;
  /** Draws each section as a row with its button at the end, for a page that is a list of places to go. */
  rows?: boolean;
  /** What the page shows before its sections. */
  children?: React.ReactNode;
}

/**
 * A page people skim: a centred title and line, then large cards. The same
 * {@link Doc} is served as markdown, so the two can never disagree about what
 * the page says.
 */
export const OverviewPage = ({ children, doc, rows = false }: OverviewPageProps) => (
  <SitePage current={doc.path}>
    <main>
      <header className="mx-auto max-w-120 text-center">
        <PageTitle>{doc.title}</PageTitle>
        <p className="text-muted-foreground mt-3 text-base/6 text-balance">
          <Text text={doc.description} />
        </p>
      </header>
      {doc.lead.length > 0 && (
        <div className="mt-14">
          <Blocks blocks={doc.lead} />
        </div>
      )}
      {children}
      {rows ? (
        <div className="mt-14 space-y-3">
          {doc.sections.map((section) => (
            <RowSection key={section.heading} section={section} />
          ))}
        </div>
      ) : (
        doc.sections.map((section) =>
          isWide(section) ? (
            <WideSection key={section.heading} section={section} />
          ) : (
            <TextSection key={section.heading} section={section} />
          ),
        )
      )}
    </main>
  </SitePage>
);
