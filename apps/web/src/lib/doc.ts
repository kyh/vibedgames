import { siteConfig } from "#/lib/site-config.ts";

/** One of a few claims a page leads with: the claim, then a line that backs it up. */
export interface Point {
  title: string;
  text: string;
  /** The moving picture over it on a page; the markdown has none. */
  scene: "references" | "tools" | "vocabulary";
}

/** One of a set of things to choose between: a name, what it is and, when it has a page, where. */
export interface Card {
  title: string;
  text: string;
  href?: string;
}

/** Rows of a table that belong together, under a heading that runs across it. A table of one kind of thing has one group and no heading. */
export interface TableGroup {
  title?: string;
  rows: string[][];
}

/** A table: one group of rows, or several under headings of their own. */
export interface TableBlock {
  kind: "table";
  caption: string;
  head: string[];
  groups: TableGroup[];
}

/**
 * Table cells are inline text like any other block's, one row per array; a
 * cell holds no line break, because a GFM pipe-table row cannot. A table's
 * `caption` names it to assistive tech; a GFM table has no caption, so the
 * markdown leans on the paragraph that introduces it.
 */
export type Block =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "cards"; items: Card[] }
  | { kind: "points"; items: Point[] }
  | TableBlock
  | { kind: "code"; lang?: string; code: string };

export interface Section {
  heading: string;
  blocks: Block[];
  /** The one thing to do about this section: a button on the page, a link in markdown. */
  action?: { label: string; href: string };
}

export interface Doc {
  /** Absolute path this doc is served at, e.g. `/about`. */
  path: string;
  /** `<h1>` and markdown `#` heading. */
  title: string;
  /** `<meta name="description">` and the markdown lead blockquote. */
  description: string;
  /** Blocks before the first section heading. */
  lead: Block[];
  sections: Section[];
  /**
   * Blocks after the last section, set off by a rule: a credit or footnote
   * that belongs to no one section.
   */
  endnote?: Block[];
}

/** Block constructors, for docs long enough that object literals bury the text. */
export const p: (text: string) => Block = (text) => ({ kind: "p", text });
export const ul: (...items: string[]) => Block = (...items) => ({ items, kind: "ul" });

export const groupedTable: (caption: string, head: string[], groups: TableGroup[]) => TableBlock = (
  caption,
  head,
  groups,
) => ({ caption, groups, head, kind: "table" });

export const table: (caption: string, head: string[], ...rows: string[][]) => Block = (
  caption,
  head,
  ...rows
) => groupedTable(caption, head, [{ rows }]);

/**
 * The anchor id of a section heading, by GitHub's heading-slug rule
 * (lowercased, punctuation dropped, every space a hyphen), so a `#fragment`
 * link resolves to the same heading in the HTML page and wherever its
 * markdown is rendered.
 */
export const headingId = (heading: string) =>
  heading
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N} _-]/gu, "")
    .replaceAll(" ", "-");

export type InlineNode =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

const INLINE =
  /\[(?<label>[^\]]+)\]\((?<href>[^)\s]+)\)|\*\*(?<strong>[^*]+)\*\*|`(?<code>[^`]+)`/gu;

const inlineNode: (groups: Record<string, string | undefined>) => InlineNode | null = (groups) => {
  if (groups.label !== undefined) {
    return { href: groups.href ?? "", kind: "link", text: groups.label };
  }

  if (groups.strong !== undefined) {
    return { kind: "strong", text: groups.strong };
  }

  if (groups.code !== undefined) {
    return { kind: "code", text: groups.code };
  }

  return null;
};

/** Split `text` into plain runs, links, bold runs and inline code, in order. */
export const parseInline = (text: string) => {
  const nodes: InlineNode[] = [];
  let last = 0;

  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) {
      nodes.push({ kind: "text", text: text.slice(last, match.index) });
    }

    const node = inlineNode(match.groups ?? {});

    if (node) {
      nodes.push(node);
    }

    last = match.index + match[0].length;
  }

  if (last < text.length) {
    nodes.push({ kind: "text", text: text.slice(last) });
  }

  return nodes;
};

const absolutize = (text: string, baseUrl: string) =>
  text.replaceAll(/\]\(\/(?!\/)/gu, `](${baseUrl}/`);

const tableRow = (cells: string[], baseUrl: string) =>
  `| ${cells.map((cell) => absolutize(cell, baseUrl).replaceAll("|", String.raw`\|`)).join(" | ")} |`;

const cardLine = ({ href, text, title }: Card) =>
  `${href === undefined ? `**${title}**` : `[${title}](${href})`} — ${text}`;

/** One block as markdown, for a text file that is not itself a {@link Doc}. */
export const blockToMarkdown = (block: Block, baseUrl: string) => {
  if (block.kind === "p") {
    return absolutize(block.text, baseUrl);
  }

  if (block.kind === "ul") {
    return block.items.map((item) => `- ${absolutize(item, baseUrl)}`).join("\n");
  }

  if (block.kind === "cards" || block.kind === "points") {
    return block.items.map((card) => `- ${absolutize(cardLine(card), baseUrl)}`).join("\n");
  }

  if (block.kind === "table") {
    return block.groups
      .map(({ rows, title }) =>
        [
          ...(title === undefined ? [] : [`### ${title}`, ""]),
          tableRow(block.head, baseUrl),
          `| ${block.head.map(() => "---").join(" | ")} |`,
          ...rows.map((row) => tableRow(row, baseUrl)),
        ].join("\n"),
      )
      .join("\n\n");
  }

  return [`\`\`\`${block.lang ?? ""}`, block.code, "```"].join("\n");
};

/**
 * Serialize a doc to CommonMark (plus GFM tables), with site-relative links
 * made absolute. `#fragment` links stay relative: they point into this same
 * document, at the heading slugs a GFM renderer generates.
 */
export const docToMarkdown = (doc: Doc, baseUrl: string = siteConfig.url) => {
  const parts: string[] = [`# ${doc.title}`, `> ${absolutize(doc.description, baseUrl)}`];

  for (const block of doc.lead) {
    parts.push(blockToMarkdown(block, baseUrl));
  }

  for (const section of doc.sections) {
    parts.push(`## ${section.heading}`);

    for (const block of section.blocks) {
      parts.push(blockToMarkdown(block, baseUrl));
    }

    if (section.action) {
      parts.push(absolutize(`[${section.action.label}](${section.action.href})`, baseUrl));
    }
  }

  if (doc.endnote) {
    parts.push("---");

    for (const block of doc.endnote) {
      parts.push(blockToMarkdown(block, baseUrl));
    }
  }

  return `${parts.join("\n\n")}\n`;
};

const stripInline = (text: string) =>
  parseInline(text)
    .map((node) => node.text)
    .join("");

/** Plain text of a doc, for length assertions and content-efficiency checks. */
export const docToText = (doc: Doc) => {
  const parts: string[] = [doc.title, stripInline(doc.description)];

  const push = (blocks: Block[]) => {
    for (const block of blocks) {
      if (block.kind === "p") {
        parts.push(stripInline(block.text));
      }

      if (block.kind === "ul") {
        parts.push(...block.items.map(stripInline));
      }

      if (block.kind === "cards" || block.kind === "points") {
        parts.push(...block.items.map((card) => stripInline(cardLine(card))));
      }

      if (block.kind === "table") {
        for (const { rows, title } of block.groups) {
          parts.push(
            ...(title === undefined ? [] : [title]),
            ...[block.head, ...rows].map((row) => row.map(stripInline).join("\t")),
          );
        }
      }

      if (block.kind === "code") {
        parts.push(block.code);
      }
    }
  };

  push(doc.lead);

  for (const section of doc.sections) {
    parts.push(section.heading);
    push(section.blocks);
  }

  push(doc.endnote ?? []);

  return parts.join("\n\n");
};
