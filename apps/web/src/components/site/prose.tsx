import { cn } from "cn";
import { useId } from "react";

import { CopyGlyph } from "#/components/ui/copy-button.tsx";
import type { Block, Card, TableBlock, InlineNode } from "#/lib/doc.ts";
import { parseInline } from "#/lib/doc.ts";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** Whether a link stays on this site, so needs no `rel`. */
export const isInternal = (href: string) => href.startsWith("/") || href.startsWith("#");

const SHORT_CODE = 30;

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
              "text-foreground/90 rounded-md bg-secondary box-decoration-clone wrap-anywhere px-1.25 py-0.5 font-code text-[0.87em]",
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

/** The one card the text pages and the install pages are made of. */
export const CARD = "bg-card shadow-surface rounded-2xl";

const Row = ({ cells, stacks, tabIndex }: Focus & { cells: string[]; stacks: boolean }) => (
  <tr className="border-b last:border-0">
    {cells.map((cell, i) =>
      i === 0 ? (
        <th
          key={i}
          scope="row"
          className={cn(
            "text-foreground py-2.5 pr-2 pl-5 text-left align-top font-normal",
            stacks && "max-sm:block max-sm:pr-5 max-sm:pb-0",
          )}
        >
          <Text text={cell} tabIndex={tabIndex} />
        </th>
      ) : (
        <td
          key={i}
          className={cn(
            "py-2.5 pr-2 pl-2 align-top last:pr-5",
            stacks &&
              "max-sm:block max-sm:pt-1 max-sm:pr-5 max-sm:pb-0 max-sm:pl-5 max-sm:last:pb-2.5",
          )}
        >
          <Text text={cell} tabIndex={tabIndex} />
        </td>
      ),
    )}
  </tr>
);

/**
 * A table on a card, its rows under a heading for each group where it has more
 * than one. On a phone the cells of a row stack, unless it has one group of many columns.
 */
export const Table = ({ block, tabIndex }: Focus & { block: TableBlock }) => {
  const captionId = useId();
  const grouped = block.groups.length > 1;
  const stacks = grouped || block.head.length === 2;

  return (
    <section
      aria-labelledby={captionId}
      tabIndex={tabIndex ?? 0}
      className={cn(CARD, "overflow-x-auto")}
    >
      <table
        className={cn(
          "text-muted-foreground w-full border-collapse text-left text-(length:--text-ui)/5 text-pretty",
          !stacks && "min-w-128",
        )}
      >
        <caption id={captionId} className="sr-only">
          {block.caption}
        </caption>
        <thead className={cn(grouped && "sr-only", stacks && "max-sm:hidden")}>
          <tr className="border-b">
            {block.head.map((cell, i) => (
              <th
                key={i}
                scope="col"
                className="py-3 pr-5 pl-2 align-bottom text-xs font-normal first:pl-5"
              >
                <Text text={cell} tabIndex={tabIndex} />
              </th>
            ))}
          </tr>
        </thead>
        {block.groups.map(({ rows, title }, i) => (
          <tbody key={i} className="border-b last:border-0">
            {title !== undefined && (
              <tr className="bg-secondary border-b">
                <th
                  scope="rowgroup"
                  colSpan={block.head.length}
                  className="text-foreground px-5 py-2 text-left font-semibold"
                >
                  {title}
                </th>
              </tr>
            )}
            {rows.map((cells, j) => (
              <Row key={j} cells={cells} stacks={stacks} tabIndex={tabIndex} />
            ))}
          </tbody>
        ))}
      </table>
    </section>
  );
};

/** A card with a title and a line, all of it a link when it has somewhere to go. */
export const CardTile = ({
  card,
  children,
  tabIndex,
}: Focus & { card: Card; children?: React.ReactNode }) => (
  <li
    className={cn(
      CARD,
      "relative flex flex-col p-6",
      card.href !== undefined &&
        "transition-colors hover:bg-popover has-[h3_a:focus-visible]:ring-2 has-[h3_a:focus-visible]:ring-ring",
    )}
  >
    <h3 className="text-foreground text-base font-medium">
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
    <p className="text-muted-foreground mt-1 text-sm/5.5 text-pretty [&_a]:relative">
      <Text text={card.text} tabIndex={tabIndex} />
    </p>
    {children}
  </li>
);

const Code = ({ code, tabIndex }: Focus & { code: string }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: "Copied." });

  return (
    <div className={cn(CARD, "flex items-start gap-1 pr-2")}>
      <section
        aria-label={code.split("\n", 1)[0]}
        tabIndex={tabIndex ?? 0}
        className="min-w-0 flex-1 overflow-x-auto rounded-[inherit] py-4 pl-5"
      >
        <pre className="font-code text-(length:--text-ui)/5.5">
          <code className="font-code">{code}</code>
        </pre>
      </section>
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy code"}
        tabIndex={tabIndex}
        onClick={() => {
          copy(code);
        }}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring mt-2 flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
      >
        <CopyGlyph copied={copied} className="size-4" />
      </button>
    </div>
  );
};

export const Blocks = ({ blocks, tabIndex }: Focus & { blocks: Block[] }) => (
  <>
    {blocks.map((block, key) => {
      if (block.kind === "p") {
        return (
          <p key={key} className="text-foreground/70">
            <Text text={block.text} tabIndex={tabIndex} />
          </p>
        );
      }

      if (block.kind === "ul") {
        return (
          <ul
            key={key}
            className="text-foreground/70 marker:text-foreground/30 list-disc space-y-2 pl-5"
          >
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

      if (block.kind === "points" || block.kind === "cards") {
        return (
          <ul key={key} className="text-foreground/70 list-disc space-y-2 pl-5">
            {block.items.map(({ text, title }) => (
              <li key={title}>
                <strong className="text-foreground font-medium">{title}.</strong>{" "}
                <Text text={text} tabIndex={tabIndex} />
              </li>
            ))}
          </ul>
        );
      }

      return <Code key={key} code={block.code} tabIndex={tabIndex} />;
    })}
  </>
);
