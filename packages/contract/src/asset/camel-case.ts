/** `pack-spritesheet` as `packSpritesheet`. */
export type CamelCase<S extends string> = S extends `${infer Head}-${infer Rest}`
  ? `${Head}${Capitalize<CamelCase<Rest>>}`
  : S;

/** The procedure name of a command's word: the letter after each hyphen upper-cased, the hyphens dropped. */
export const camelCase = <S extends string>(name: S) =>
  // SAFETY: the replace upper-cases the letter after each hyphen and drops the hyphen, which is what CamelCase<S> spells.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- String.prototype.replaceAll returns string; TypeScript cannot compute the template literal type it produces
  name.replaceAll(/-(?<letter>\w)/gu, (_, letter: string) => letter.toUpperCase()) as CamelCase<S>;
