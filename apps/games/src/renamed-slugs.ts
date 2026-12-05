const RENAMED_SLUGS = new Map<string, string>([["bomberman", "kapow"]]);

/** Where a request to a renamed game's old host goes now, or null when the slug never moved. */
export const renamedLocation = (url: URL, host: string, slug: string) => {
  const next = RENAMED_SLUGS.get(slug);

  if (next === undefined) {
    return null;
  }

  return `https://${next}${host.slice(slug.length)}${url.pathname}${url.search}`;
};
