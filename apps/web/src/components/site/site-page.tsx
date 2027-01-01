import { SiteFooter } from "#/components/site/site-footer.tsx";
import { headingId } from "#/lib/doc.ts";

/** The column every page people read sits in, with the footer at its end. */
export const SitePage = ({ children, current }: { children: React.ReactNode; current: string }) => (
  <div className="mx-auto w-full max-w-272 px-5 pt-24 select-text md:px-rail-text lg:pt-28">
    {children}
    <SiteFooter current={current} />
  </div>
);

/** A page's name, at the top of it. */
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
