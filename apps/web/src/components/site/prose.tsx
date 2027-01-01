import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useId } from "react";

import { buttonVariants } from "@repo/ui/components/button";

import type { Block, Card, Doc, InlineNode } from "#/lib/doc.ts";
import { headingId, parseInline } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const isInternal = (href: string) => href.startsWith("/") || href.startsWith("#");

const SHORT_CODE = 28;

const LINK_CLASS = "text-foreground underline underline-offset-4";

/**
 * `tabIndex` is for text that is in the DOM for crawlers and screen readers
 * but not on screen: `-1` keeps its links out of the keyboard tab order, so
 * focus never lands on something invisible.
 */
interface Focus {
  tabIndex?: number;
}

const InlineLink = ({ node, tabIndex }: Focus & { node: Extract<InlineNode, { kind: "link" }> }) =>
  isInternal(node.href) ? (
    <a href={node.href} tabIndex={tabIndex} className={LINK_CLASS}>
      {node.text}
    </a>
  ) : (
    <a href={node.href} rel="noopener noreferrer" tabIndex={tabIndex} className={LINK_CLASS}>
      {node.text}
    </a>
  );

const Inline = ({ nodes, tabIndex }: Focus & { nodes: InlineNode[] }) => (
  <>
    {nodes.map((node, key) => {
      if (node.kind === "strong") {
        return (
          <strong key={key} className="text-foreground font-medium">
            {node.text}
          </strong>
        );
      }

      if (node.kind === "code") {
        return (
          <code
            key={key}
            className={cn(
              "bg-input/40 rounded box-decoration-clone wrap-anywhere px-1 py-0.5 font-mono text-[0.9em]",
              node.text.length <= SHORT_CODE && "whitespace-nowrap",
            )}
          >
            {node.text}
          </code>
        );
      }

      if (node.kind === "link") {
        return <InlineLink key={key} node={node} tabIndex={tabIndex} />;
      }

      return <span key={key}>{node.text}</span>;
    })}
  </>
);

export const Text = ({ text, tabIndex }: Focus & { text: string }) => (
  <Inline nodes={parseInline(text)} tabIndex={tabIndex} />
);

const Table = ({ block, tabIndex }: Focus & { block: Extract<Block, { kind: "table" }> }) => {
  const captionId = useId();

  return (
    <section aria-labelledby={captionId} tabIndex={tabIndex ?? 0} className="overflow-x-auto">
      <table
        className={cn(
          "text-muted-foreground w-full border-collapse text-left text-xs leading-relaxed",
          block.head.length > 2 && "min-w-128",
        )}
      >
        <caption id={captionId} className="sr-only">
          {block.caption}
        </caption>
        <thead>
          <tr className="border-b">
            {block.head.map((cell, j) => (
              <th
                key={j}
                scope="col"
                className="text-foreground p-2 align-bottom font-medium first:pl-0"
              >
                <Text text={cell} tabIndex={tabIndex} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, i) => (
            <tr key={i} className="border-b border-dashed last:border-0">
              {row.map((cell, j) =>
                j === 0 ? (
                  <th
                    key={j}
                    scope="row"
                    className="text-foreground py-2 pr-2 text-left align-top font-medium"
                  >
                    <Text text={cell} tabIndex={tabIndex} />
                  </th>
                ) : (
                  <td key={j} className="p-2 align-top">
                    <Text text={cell} tabIndex={tabIndex} />
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
};

const SectionHeading = ({ heading }: { heading: string }) => (
  <h2
    id={headingId(heading)}
    className="scroll-mt-24 text-2xl leading-tight font-medium -tracking-[0.02em] text-balance lg:sticky lg:top-24 lg:self-start"
  >
    {heading}
  </h2>
);

const CardTile = ({ card, tabIndex }: Focus & { card: Card }) => (
  <li
    className={cn(
      "bg-card shadow-surface relative rounded-2xl p-5",
      card.href !== undefined &&
        "transition-colors hover:bg-popover has-[h3_a:focus-visible]:ring-2 has-[h3_a:focus-visible]:ring-ring",
    )}
  >
    <h3 className="text-foreground font-medium">
      {card.href === undefined ? (
        card.title
      ) : (
        <a
          href={card.href}
          rel={isInternal(card.href) ? undefined : "noopener noreferrer"}
          tabIndex={tabIndex}
          className="outline-none after:absolute after:inset-0"
        >
          {card.title}
        </a>
      )}
    </h3>
    <p className="text-muted-foreground mt-1 leading-relaxed [&_a]:relative">
      <Text text={card.text} tabIndex={tabIndex} />
    </p>
  </li>
);

const Code = ({ code, tabIndex }: Focus & { code: string }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: "Copied." });
  const Glyph = copied === null ? CopyIcon : CheckIcon;

  return (
    <div className="bg-card shadow-surface flex items-start gap-1 rounded-2xl pr-2">
      <pre className="min-w-0 flex-1 overflow-x-auto py-4 pl-4 font-mono text-(length:--text-ui) leading-relaxed">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        aria-label={copied === null ? "Copy code" : "Copied"}
        tabIndex={tabIndex}
        onClick={() => {
          copy(code);
        }}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mt-2 flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
      >
        <Glyph className="size-4" />
      </button>
    </div>
  );
};

export const Blocks = ({ blocks, tabIndex }: Focus & { blocks: Block[] }) => (
  <>
    {blocks.map((block, key) => {
      if (block.kind === "p") {
        return (
          <p key={key} className="text-muted-foreground leading-relaxed">
            <Text text={block.text} tabIndex={tabIndex} />
          </p>
        );
      }

      if (block.kind === "ul") {
        return (
          <ul key={key} className="text-muted-foreground list-disc space-y-2 pl-5 leading-relaxed">
            {block.items.map((item, j) => (
              <li key={j}>
                <Text text={item} tabIndex={tabIndex} />
              </li>
            ))}
          </ul>
        );
      }

      if (block.kind === "table") {
        return <Table key={key} block={block} tabIndex={tabIndex} />;
      }

      if (block.kind === "points") {
        return (
          <ul key={key} className="divide-y border-y">
            {block.items.map((point) => (
              <li key={point.title} className="py-5">
                <p className="text-2xl leading-tight font-medium -tracking-[0.02em] text-balance">
                  {point.title}
                </p>
                <p className="text-muted-foreground mt-1.5 text-base leading-relaxed text-pretty">
                  <Text text={point.text} tabIndex={tabIndex} />
                </p>
              </li>
            ))}
          </ul>
        );
      }

      if (block.kind === "cards") {
        return (
          <ul key={key} className="grid gap-3 sm:grid-cols-2">
            {block.items.map((card) => (
              <CardTile key={card.title} card={card} tabIndex={tabIndex} />
            ))}
          </ul>
        );
      }

      return <Code key={key} code={block.code} tabIndex={tabIndex} />;
    })}
  </>
);

const FOOTER_LINKS = [
  { label: "Play", to: "/" },
  { label: "Discover", to: "/discover" },
  { label: "Build", to: "/build" },
  { label: "References", to: "/references" },
  { label: "Install", to: "/install/cli" },
  { label: "Docs", to: "/docs" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
  { label: "Privacy", to: "/privacy" },
  { label: "Terms", to: "/terms" },
] as const;

/**
 * Every top-level page, plus the two agent entry points. `current` is left out
 * so a page never links to itself.
 */
export const SiteLinks = ({ current, tabIndex }: Focus & { current: string }) => (
  <>
    {FOOTER_LINKS.flatMap((link) =>
      link.to === current
        ? []
        : [
            <Link
              key={link.to}
              to={link.to}
              tabIndex={tabIndex}
              className="hover:text-foreground transition-colors"
            >
              {link.label}
            </Link>,
          ],
    )}
    <a href="/llms.txt" tabIndex={tabIndex} className="hover:text-foreground transition-colors">
      llms.txt
    </a>
    <a
      href={siteConfig.repository}
      rel="noopener noreferrer"
      tabIndex={tabIndex}
      className="hover:text-foreground transition-colors"
    >
      GitHub
    </a>
  </>
);

const ROW = "grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]";

interface ProseProps {
  doc: Doc;
  /** Links to every section under the title, for a page people look things up in. */
  contents?: boolean;
  /** Keeps the description off the page, where it is not part of the text: a legal page's is ours, not the contract's. */
  descriptionHidden?: boolean;
  /** What the page shows before its sections. */
  children?: React.ReactNode;
}

/**
 * Renders a {@link Doc} as the HTML representation of a prose page: a row for
 * the title and one for each section, the heading on the left, where it stays
 * as its text scrolls by, and the text on the right. The same `Doc` is
 * serialized to markdown for `Accept: text/markdown`, so the two can never
 * disagree about what the page says.
 */
export const Prose = ({
  children,
  contents = false,
  descriptionHidden = false,
  doc,
}: ProseProps) => (
  <main className="mx-auto flex min-h-dvh w-full max-w-272 flex-col px-5 pt-28 pb-16 text-sm select-text md:px-rail-text">
    <header className={cn(ROW, "pb-16")}>
      <h1 className="text-hero leading-[1.05] font-medium -tracking-[0.035em] text-balance sm:text-section-lg">
        {doc.title}
      </h1>
      <div className="space-y-5">
        {!descriptionHidden && (
          <p className="text-lg leading-relaxed text-pretty">
            <Text text={doc.description} />
          </p>
        )}
        <Blocks blocks={doc.lead} />
        {contents && (
          <nav aria-label="On this page">
            <ul className="flex flex-wrap gap-2 pt-1">
              {doc.sections.map(({ heading }) => (
                <li key={heading}>
                  <a
                    href={`#${headingId(heading)}`}
                    className={buttonVariants({ size: "sm", variant: "secondary" })}
                  >
                    {heading}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </header>

    {children}

    {doc.sections.map((section) => (
      <section key={section.heading} className={cn(ROW, "border-t py-12")}>
        <SectionHeading heading={section.heading} />
        <div className="min-w-0 space-y-4">
          <Blocks blocks={section.blocks} />
          {section.action && (
            <a
              href={section.action.href}
              rel={isInternal(section.action.href) ? undefined : "noopener noreferrer"}
              className={buttonVariants({ className: "mt-2", variant: "secondary" })}
            >
              {section.action.label}
            </a>
          )}
        </div>
      </section>
    ))}

    {doc.endnote && (
      <div className={cn(ROW, "border-t py-12")}>
        <div className="space-y-4 lg:col-start-2">
          <Blocks blocks={doc.endnote} />
        </div>
      </div>
    )}

    <footer className="text-muted-foreground mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t border-dashed pt-6 font-mono text-xs">
      <SiteLinks current={doc.path} />
    </footer>
  </main>
);
