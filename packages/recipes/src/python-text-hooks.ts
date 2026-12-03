import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  load: (url, context, nextLoad) => {
    if (!url.endsWith(".py")) {
      return nextLoad(url, context);
    }

    const source = readFileSync(fileURLToPath(url), "utf-8");

    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${JSON.stringify(source)};`,
    };
  },
});
