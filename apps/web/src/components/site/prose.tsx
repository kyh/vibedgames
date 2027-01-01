import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import {
  CheckIcon,
  CopyIcon,
  GraduationCapIcon,
  PaletteIcon,
  PlugIcon,
  BlocksIcon,
} from "lucide-react";
import { useId } from "react";

import type { Block, Card, InlineNode, Point } from "#/lib/doc.ts";
import { parseInline } from "#/lib/doc.ts";
import { useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** Whether a link stays on this site, so needs no `rel`. */
export const isInternal = (href: string) => href.startsWith("/") || href.startsWith("#");

const SHORT_CODE = 24;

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

const Table = ({ block, tabIndex }: Focus & { block: Extract<Block, { kind: "table" }> }) => {
  const captionId = useId();

  return (
    <section
      aria-labelledby={captionId}
      tabIndex={tabIndex ?? 0}
      className={cn(CARD, "overflow-x-auto")}
    >
      <table
        className={cn(
          "text-muted-foreground w-full border-collapse text-left text-(length:--text-ui)/5",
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
                className="py-3 pr-5 pl-2 align-bottom text-xs font-normal first:pl-5"
              >
                <Text text={cell} tabIndex={tabIndex} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, i) => (
            <tr key={i} className="border-b last:border-0">
              {row.map((cell, j) =>
                j === 0 ? (
                  <th
                    key={j}
                    scope="row"
                    className="text-foreground py-2.5 pr-2 pl-5 text-left align-top font-normal"
                  >
                    <Text text={cell} tabIndex={tabIndex} />
                  </th>
                ) : (
                  <td key={j} className="py-2.5 pr-5 pl-2 align-top">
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

const POINT_ICONS = {
  craft: GraduationCapIcon,
  examples: BlocksIcon,
  make: PaletteIcon,
  setup: PlugIcon,
} satisfies Record<Point["icon"], LucideIcon>;

const PointTile = ({ point, tabIndex }: Focus & { point: Point }) => {
  const Icon = POINT_ICONS[point.icon];

  return (
    <li className={cn(CARD, "p-6")}>
      <span className="bg-popover shadow-rim flex size-10 items-center justify-center rounded-xl">
        <Icon aria-hidden className="text-foreground/80 size-4.5" />
      </span>
      <p className="type-display mt-5 text-xl/7">{point.title}</p>
      <p className="text-muted-foreground mt-1 text-sm/5.5 text-balance">
        <Text text={point.text} tabIndex={tabIndex} />
      </p>
    </li>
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
  const Glyph = copied === null ? CopyIcon : CheckIcon;

  return (
    <div className={cn(CARD, "flex items-start gap-1 pr-2")}>
      <pre className="min-w-0 flex-1 overflow-x-auto py-4 pl-5 font-code text-(length:--text-ui)/5.5">
        <code className="font-code">{code}</code>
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

      if (block.kind === "points") {
        return (
          <ul key={key} className="grid gap-3 sm:grid-cols-2">
            {block.items.map((point) => (
              <PointTile key={point.title} point={point} tabIndex={tabIndex} />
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
