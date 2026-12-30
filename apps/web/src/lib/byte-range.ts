const SINGLE_RANGE = /^bytes=(?<first>\d*)-(?<last>\d*)$/u;

/**
 * The bytes a `Range` header asks for out of `size`: null when it asks for all
 * of them or in a form the server may ignore. Safari plays no video without it.
 */
export const byteRange = (header: string | null, size: number) => {
  const { first = "", last = "" } = SINGLE_RANGE.exec(header ?? "")?.groups ?? {};

  if (first === "" && last === "") {
    return null;
  }

  const offset = first === "" ? Math.max(0, size - Number(last)) : Number(first);
  const end = first === "" || last === "" ? size - 1 : Math.min(size - 1, Number(last));

  return offset > end || offset >= size
    ? ("unsatisfiable" as const)
    : { length: end - offset + 1, offset };
};
