import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";

import { skillsForMcp } from "@/lib/mcp-skills";

const SKILLS_DIR = new URL("../../../../plugins/vibedgames/skills/", import.meta.url);

const CREDIT_ADVICE =
  /credits (?:redeem|buy)|add credit|buy credit|settings#credits|bought by card/iu;

const skillOf = (content: string) => ({
  content,
  description: "",
  files: [{ content, path: "references/notes.md" }],
  frontmatter: {},
  name: "demo",
});

describe("skillsForMcp", () => {
  test("cuts every marked span, inline or a whole line, from SKILL.md and its files", () => {
    const [skill] = skillsForMcp([
      skillOf(
        "Balance<!-- mcp:omit --> and how to top up<!-- /mcp:omit -->.\n- <!-- mcp:omit -->Redeem a code.<!-- /mcp:omit -->\n- Check it.\n",
      ),
    ]);

    assert.strictEqual(skill?.content, "Balance.\n- Check it.\n");
    assert.strictEqual(skill?.files[0]?.content, "Balance.\n- Check it.\n");
  });

  test("leaves no advice on adding credit in any bundled skill", async () => {
    const entries = await readdir(SKILLS_DIR, { recursive: true });
    const paths = entries.filter((path) => path.endsWith(".md"));

    const offenders = await Promise.all(
      paths.map(async (path) => {
        const [skill] = skillsForMcp([skillOf(await readFile(new URL(path, SKILLS_DIR), "utf-8"))]);

        return CREDIT_ADVICE.test(skill?.content ?? "") ? path : null;
      }),
    );

    assert.deepStrictEqual(
      offenders.filter((path) => path !== null),
      [],
    );
  });
});
