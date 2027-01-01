import { Blocks, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { SiteFooter } from "#/components/site/site-footer.tsx";
import type { Doc, Section } from "#/lib/doc.ts";
import { headingId } from "#/lib/doc.ts";

const isWide = ({ blocks }: Section) => blocks.every(({ kind }) => kind === "cards");

const WideSection = ({ section }: { section: Section }) => (
  <section className="mt-28">
    <h2 id={headingId(section.heading)} className="type-display scroll-mt-24 text-center text-3xl">
      {section.heading}
    </h2>
    <div className="mt-10">
      <Blocks blocks={section.blocks} />
    </div>
  </section>
);

const TextSection = ({ section }: { section: Section }) => (
  <section className="mx-auto mt-28 max-w-160">
    <h2 id={headingId(section.heading)} className="type-display scroll-mt-24 text-center text-3xl">
      {section.heading}
    </h2>
    <div className="mt-8 space-y-4 text-lead/6">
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
  <section className="bg-card shadow-surface flex flex-col gap-5 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between sm:gap-12 sm:px-7">
    <div className="max-w-160">
      <h2 id={headingId(section.heading)} className="scroll-mt-24 text-lg/6 font-medium">
        {section.heading}
      </h2>
      <div className="mt-1.5 space-y-2 text-sm/5.5">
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
  <div className="bg-background min-h-svh">
    <div className="mx-auto w-full max-w-272 px-5 pt-28 select-text md:px-rail-text">
      <main>
        <header className="mx-auto max-w-120 text-center">
          <h1 className="type-display text-4xl/[1.15] sm:text-[2.5rem]/[1.15]">{doc.title}</h1>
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
      <SiteFooter current={doc.path} />
    </div>
  </div>
);
