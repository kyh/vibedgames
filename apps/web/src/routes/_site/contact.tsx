import { createFileRoute } from "@tanstack/react-router";

import { Blocks, CARD } from "#/components/site/prose.tsx";
import { SectionAction } from "#/components/site/section-action.tsx";
import { CardGrid, Hero, SitePage } from "#/components/site/site-page.tsx";
import { contactDoc } from "#/content/contact.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { headingId } from "#/lib/doc.ts";
import { cn } from "cn";

const ContactPage = () => (
  <SitePage current={contactDoc.path}>
    <main>
      <Hero title="Talk to us" lead={contactDoc.description} />
      <div className="mt-20">
        <CardGrid columns={2}>
          {contactDoc.sections.map(({ action, blocks, heading }) => (
            <li key={heading} className={cn(CARD, "flex flex-col items-start p-6")}>
              <h2 id={headingId(heading)} className="text-base font-medium">
                {heading}
              </h2>
              <div className="mt-1 mb-6 text-sm/5.5">
                <Blocks blocks={blocks} />
              </div>
              {action && (
                <div className="mt-auto">
                  <SectionAction action={action} />
                </div>
              )}
            </li>
          ))}
        </CardGrid>
      </div>
    </main>
  </SitePage>
);

export const Route = createFileRoute("/_site/contact")({
  component: ContactPage,
  head: () => docHead(contactDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(contactDoc) } },
});
