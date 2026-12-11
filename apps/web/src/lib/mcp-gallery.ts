import type { McpServer } from "@modelcontextprotocol/server";
import { registerAppResource, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";

import { GALLERY_URI } from "#/lib/mcp-gallery-schema.ts";
import { siteConfig } from "#/lib/site-config.ts";

/** The views the MCP Apps extension renders, each one self-contained HTML document. */
export interface McpApps {
  gallery: string;
}

const galleryMeta = {
  ui: {
    csp: { connectDomains: [], frameDomains: [], resourceDomains: [siteConfig.url] },
    prefersBorder: true,
  },
};

/**
 * Serves the gallery view as a `ui://` resource for MCP Apps hosts. It is
 * registered whatever the client declared: the server is stateless and never
 * sees `initialize`, and a host without the extension just never reads it.
 */
export const registerApps = (server: McpServer, apps: McpApps) => {
  registerAppResource(
    server,
    "Game gallery",
    GALLERY_URI,
    { _meta: galleryMeta, description: "The Vibedgames game gallery, as an interactive view." },
    () => ({
      contents: [
        { _meta: galleryMeta, mimeType: RESOURCE_MIME_TYPE, text: apps.gallery, uri: GALLERY_URI },
      ],
    }),
  );
};
