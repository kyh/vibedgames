import { createFileRoute } from "@tanstack/react-router";

import { createRpcContext } from "#/auth/server.ts";
import { handleRpcRequest } from "#/lib/orpc-handler.ts";

const handler = async (req: Request) =>
  await handleRpcRequest(req, await createRpcContext(req.headers));

const postOnly = () => new Response(null, { headers: { allow: "POST" }, status: 405 });

export const Route = createFileRoute("/api/orpc/$")({
  server: {
    handlers: {
      ANY: postOnly,
      POST: async ({ request }) => await handler(request),
    },
  },
});
