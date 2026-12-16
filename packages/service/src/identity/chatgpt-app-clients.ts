import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";
import { z } from "zod";

const APP_CLIENT_PATH = /^\/oauth\/[\w-]+\/client\.json$/u;

const publicCapableDocument = z.looseObject({
  token_endpoint_auth_methods_supported: z.array(z.string()).refine((m) => m.includes("none")),
});

const isAppClientDocument = (url: URL) =>
  url.hostname === "chatgpt.com" && APP_CLIENT_PATH.test(url.pathname);

/**
 * Registers ChatGPT's per-app CIMD clients (`chatgpt.com/oauth/{app}/client.json`)
 * as public clients. Their documents prefer `private_key_jwt` but also offer
 * `none`, and their token requests carry no client assertion, so better-auth,
 * which honours only the singular preference, refuses the code exchange.
 * ChatGPT's stable client (`/oauth/client.json`) does sign, and is left as declared.
 */
export const publicChatGptAppClients = (fetchResource: ClientMetadataResourceFetch) => {
  const fetchPublic: ClientMetadataResourceFetch = async (input, init) => {
    const response = await fetchResource(input, init);
    const url = new URL(input instanceof Request ? input.url : input);

    if (response.status !== 200 || !isAppClientDocument(url)) {
      return response;
    }

    const document = publicCapableDocument.safeParse(await response.clone().json());

    if (!document.success) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.delete("content-length");

    return Response.json(
      { ...document.data, token_endpoint_auth_method: "none" },
      { headers, status: response.status },
    );
  };

  return fetchPublic;
};
