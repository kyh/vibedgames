import { DurableObject } from "cloudflare:workers";

const retired = () =>
  class extends DurableObject {
    override async alarm() {
      await this.ctx.storage.deleteAlarm();
    }
  };

/**
 * The classes our containers ran under before the Durable Object scheduling policy, which needs a
 * new class for each. They run nothing: they keep their namespaces, so a revert finds them.
 */
export const RecipeJob = retired();

export const BlenderJob = retired();

export const BrowserJob = retired();

export const BlenderSession = retired();
