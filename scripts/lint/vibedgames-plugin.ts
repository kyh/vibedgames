import { definePlugin, defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

const rootName = (callee: ESTree.Expression | ESTree.Super) => {
  let node = callee;

  while (node.type === "MemberExpression") {
    node = node.object;
  }

  return node.type === "Identifier" ? node.name : undefined;
};

const hasFetchOptions = (argument: ESTree.Argument) =>
  argument.type === "ObjectExpression" &&
  argument.properties.some(
    (property) =>
      property.type === "Property" &&
      property.key.type === "Identifier" &&
      property.key.name === "fetchOptions",
  );

const noAuthFetchOptions = defineRule({
  create(context) {
    return {
      CallExpression(node) {
        if (rootName(node.callee) === "authClient" && node.arguments.some(hasFetchOptions)) {
          context.report({ messageId: "perCall", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "Call authClient one way: it throws by itself, inside a mutation." },
    messages: {
      perCall:
        "authClient already throws on every failure (apps/web/src/auth/client.ts). Drop fetchOptions, call it in a TanStack useMutation, and read the failure with authFailureOf.",
    },
    type: "problem",
  },
});

/** Repo-specific rules, each one a convention a review comment once had to repeat. */
const plugin = definePlugin({
  meta: { name: "vibedgames" },
  rules: { "no-auth-fetch-options": noAuthFetchOptions },
});

export default plugin;
