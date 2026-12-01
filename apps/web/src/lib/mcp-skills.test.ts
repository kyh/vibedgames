import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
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

  test("never pairs a bullet's opening marker with a later line's closing one", () => {
    const [skill] = skillsForMcp([
      skillOf(
        "- <!-- mcp:omit -->Code<!-- /mcp:omit --> keep\n- Stay\n- Go<!-- mcp:omit --> now<!-- /mcp:omit -->\n",
      ),
    ]);

    assert.strictEqual(skill?.content, "-  keep\n- Stay\n- Go\n");
  });

  test("leaves no advice on adding credit in any bundled skill", async () => {
    const entries = await readdir(SKILLS_DIR, { recursive: true, withFileTypes: true });

    const paths = entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name));

    const offenders = await Promise.all(
      paths.map(async (file) => {
        const [skill] = skillsForMcp([skillOf(await readFile(file, "utf-8"))]);

        return CREDIT_ADVICE.test(skill?.content ?? "") ? file : null;
      }),
    );

    assert.deepStrictEqual(
      offenders.filter((file) => file !== null),
      [],
    );
  });
});
