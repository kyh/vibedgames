import { Blocks, Text } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { SideNav, SideNavGroup, sideNavLink, SideNavLayout } from "#/components/site/side-nav.tsx";
import { PageTitle, SitePage } from "#/components/site/site-page.tsx";
import type { Doc } from "#/lib/doc.ts";
import { headingId } from "#/lib/doc.ts";
import { useCurrentSection } from "#/lib/use-current-section.ts";

const Contents = ({ headings }: { headings: readonly string[] }) => {
  const current = useCurrentSection(headings.map(headingId));

  return (
    <SideNav label="On this page" current={current}>
      <SideNavGroup title="On this page">
        {headings.map((heading) => {
          const id = headingId(heading);

          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={id === current ? "location" : undefined}
                className={sideNavLink(id === current)}
              >
                {heading}
              </a>
            </li>
          );
        })}
      </SideNavGroup>
    </SideNav>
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
  <SitePage current={doc.path}>
    <SideNavLayout nav={<Contents headings={doc.sections.map(({ heading }) => heading)} />}>
      <main className="min-w-0 text-sm/6">
        <PageTitle>{doc.title}</PageTitle>
        {!descriptionHidden && (
          <p className="text-foreground/80 mt-3 text-base/6">
            <Text text={doc.description} />
          </p>
        )}
        <div className="mt-5 space-y-4">
          <Blocks blocks={doc.lead} />
        </div>

        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-14">
            <h2 id={headingId(section.heading)} className="type-display scroll-mt-24 text-xl/7">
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
    </SideNavLayout>
  </SitePage>
);
