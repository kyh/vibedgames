import { z } from "zod";

/** What `vg skills` and the `skills` tool take: no name lists every skill, a name alone reads its SKILL.md. */
export const skillsInput = z.object({
  file: z
    .string()
    .optional()
    .describe(
      "A file of the skill `name`, by the path its SKILL.md gives, e.g. references/gameplay-systems.md; SKILL.md by default",
    ),
  name: z.string().optional().describe("A skill's name from the list"),
});
