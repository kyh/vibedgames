import type { Block, Doc, TableBlock } from "#/lib/doc.ts";

/** A card with a title, a line of inline markdown and, for a group of tools, their names. */
interface FeatureCard {
  title: string;
  text: string;
  tools?: readonly string[];
}

/** A prompt the reader copies into their agent; `label` names what it does. */
export interface PromptCard {
  label: string;
  prompt: string;
}

/** One way to set up: a client, or running a command yourself. */
export interface SetupOption {
  id: string;
  name: string;
  /** Numbered steps, each inline markdown. */
  steps: readonly string[];
  /** What to paste, shown in a panel headed by `file`. */
  code: { file: string; lang?: string; text: string };
  /** A link that does the setup, for a client that installs from a listing. */
  action?: { label: string; href: string };
  /** A line after the steps, in inline markdown. */
  note?: string;
}

interface Question {
  question: string;
  /** Paragraphs of inline markdown. */
  answer: readonly string[];
}

/**
 * A landing page laid out as a hero, then sections that each open on a
 * two-line display heading. `heading` is that display heading; `docHeading`
 * is the plain one the markdown representation uses.
 */
export interface Landing {
  path: string;
  title: string;
  description: string;
  lead: string;
  setup: { heading: string; docHeading: string; options: readonly SetupOption[] };
  features: {
    heading: string;
    docHeading: string;
    intro?: string;
    /** A few things as cards, or everything there is as a table. */
    content: { kind: "cards"; items: readonly FeatureCard[] } | TableBlock;
  };
  prompts: { heading: string; docHeading: string; cards: readonly PromptCard[] };
  trust: { heading: string; docHeading: string; cards: readonly FeatureCard[] };
  faq: { heading: string; docHeading: string; items: readonly Question[] };
}

const codeList = (names: readonly string[]) => names.map((name) => `\`${name}\``).join(", ");

const cardItem = (card: FeatureCard) =>
  card.tools === undefined || card.tools.length === 0
    ? `**${card.title}** — ${card.text}`
    : `**${card.title}** — ${card.text} ${codeList(card.tools)}.`;

const setupBlocks = (option: SetupOption) => {
  const blocks: Block[] = [
    { kind: "p", text: `**${option.name}.** ${option.steps.join(" ")}` },
    { code: option.code.text, kind: "code", lang: option.code.lang },
  ];

  if (option.note !== undefined) {
    blocks.push({ kind: "p", text: option.note });
  }

  return blocks;
};

/**
 * The markdown representation of a landing page: the same words in reading
 * order, setup first, since an agent reading it is there to install.
 */
export const landingDoc: (landing: Landing) => Doc = (landing) => ({
  description: landing.description,
  lead: [{ kind: "p", text: landing.lead }],
  path: landing.path,
  sections: [
    { blocks: landing.setup.options.flatMap(setupBlocks), heading: landing.setup.docHeading },
    {
      blocks: [
        ...(landing.features.intro === undefined
          ? []
          : [{ kind: "p", text: landing.features.intro } satisfies Block]),
        landing.features.content.kind === "cards"
          ? { items: landing.features.content.items.map(cardItem), kind: "ul" }
          : landing.features.content,
      ],
      heading: landing.features.docHeading,
    },
    {
      blocks: [{ items: landing.prompts.cards.map((card) => card.prompt), kind: "ul" }],
      heading: landing.prompts.docHeading,
    },
    {
      blocks: [{ items: landing.trust.cards.map(cardItem), kind: "ul" }],
      heading: landing.trust.docHeading,
    },
    {
      blocks: landing.faq.items.flatMap((item) => [
        { kind: "p", text: `**${item.question}**` } satisfies Block,
        ...item.answer.map((text) => ({ kind: "p", text }) satisfies Block),
      ]),
      heading: landing.faq.docHeading,
    },
  ],
  title: landing.title,
});
