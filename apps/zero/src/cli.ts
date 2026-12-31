import { widthOf } from "tui";

interface ArgDef {
  type: "boolean" | "positional" | "string";
  description: string;
  default?: string;
  required?: boolean;
}

type ArgsDef = Record<string, ArgDef>;

type NamesOf<A extends ArgsDef, T> = {
  [K in keyof A]: A[K]["type"] extends T ? K : never;
}[keyof A] &
  string;

/**
 * A command's parsed argv: a flag is false unless given, an option or a positional is its value,
 * else its default, else the empty string.
 */
export interface Args<A extends ArgsDef> {
  flag: (name: NamesOf<A, "boolean">) => boolean;
  option: (name: NamesOf<A, "string">) => string;
  positional: (name: NamesOf<A, "positional">) => string;
}

interface Meta {
  name: string;
  description: string;
}

interface Command {
  meta: Meta;
  usage: (prefix: string) => string;
  invoke: (argv: readonly string[], prefix: string) => Promise<string | null>;
}

const styled = (open: number, close: number) => (value: string) =>
  process.stdout.isTTY ? `\u001B[${open}m${value}\u001B[${close}m` : value;

const bold = styled(1, 22);
const cyan = styled(36, 39);

const columns = (rows: readonly (readonly [string, string])[]) => {
  const width = Math.max(0, ...rows.map(([left]) => widthOf(left)));

  return rows.map(
    ([left, right]) => `  ${cyan(left)}${" ".repeat(width - widthOf(left))}    ${right}`,
  );
};

const parse = (argv: readonly string[], defs: ArgsDef) => {
  const flags = new Set<string>();
  const options = new Map<string, string>();
  const positionals: string[] = [];
  const types = new Map(Object.entries(defs).map(([name, def]) => [name, def.type]));

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";

    if (!token.startsWith("--") || token === "--") {
      positionals.push(token);
      continue;
    }

    const eq = token.indexOf("=");
    const name = token.slice(2, eq === -1 ? undefined : eq);
    const inline = eq === -1 ? undefined : token.slice(eq + 1);
    const type = types.get(name);

    if (type === "boolean" && inline !== "false") {
      flags.add(name);
    } else if (type === "string" && inline !== undefined) {
      options.set(name, inline);
    } else if (type === "string") {
      const next = argv[index + 1];
      const takes = next !== undefined && !next.startsWith("--");

      options.set(name, takes ? next : "");
      index += takes ? 1 : 0;
    }
  }

  return { flags, options, positionals };
};

const readArgs = <A extends ArgsDef>(argv: readonly string[], defs: A) => {
  const every: ArgsDef = defs;
  const { flags, options, positionals } = parse(argv, every);
  const given = new Map<string, string>();
  const missing: string[] = [];

  for (const [name, def] of Object.entries(every)) {
    if (def.type === "string" && def.default !== undefined) {
      given.set(name, def.default);
    } else if (def.type === "positional") {
      const value = positionals.shift();

      if (value === undefined && def.required !== false) {
        missing.push(name.toUpperCase());
      }

      given.set(name, value ?? "");
    }
  }

  const args = {
    flag: (name) => flags.has(name),
    option: (name) => options.get(name) ?? given.get(name) ?? "",
    positional: (name) => given.get(name) ?? "",
  } satisfies Args<A>;

  return { args, missing };
};

const usageOf = (meta: Meta, defs: ArgsDef, prefix: string) => {
  const entries = Object.entries(defs);
  const positionals = entries.filter(([, def]) => def.type === "positional");
  const options = entries.filter(([, def]) => def.type !== "positional");

  const synopsis = [
    `${prefix}${meta.name}`,
    options.length > 0 ? "[OPTIONS]" : "",
    ...positionals.map(([name]) => `<${name.toUpperCase()}>`),
  ].filter(Boolean);

  const lines = [meta.description, "", `${bold("USAGE")} ${cyan(synopsis.join(" "))}`];

  if (positionals.length > 0) {
    lines.push(
      "",
      bold("ARGUMENTS"),
      "",
      ...columns(positionals.map(([name, def]) => [name.toUpperCase(), def.description])),
    );
  }

  if (options.length > 0) {
    lines.push(
      "",
      bold("OPTIONS"),
      "",
      ...columns(
        options.map(([name, def]) => [
          def.type === "string" ? `--${name}=<${name}>` : `--${name}`,
          def.description,
        ]),
      ),
    );
  }

  return lines.join("\n");
};

const wantsHelp = (argv: readonly string[]) => argv.includes("--help") || argv.includes("-h");

/** Defines a command that runs `run` with its argv read by `args`. */
export const defineCommand = <A extends ArgsDef>(command: {
  meta: Meta;
  args: A;
  run: (args: Args<A>) => Promise<void> | void;
}) => {
  const usage = (prefix: string) => usageOf(command.meta, command.args, prefix);

  const invoke = async (argv: readonly string[], prefix: string) => {
    if (wantsHelp(argv)) {
      process.stdout.write(`${usage(prefix)}\n`);

      return null;
    }

    const { args, missing } = readArgs(argv, command.args);

    if (missing.length > 0) {
      return `Missing required positional argument: ${missing.join(", ")}`;
    }

    await command.run(args);

    return null;
  };

  return { invoke, meta: command.meta, usage } satisfies Command;
};

const mainUsage = (meta: Meta, subCommands: Record<string, Command>) =>
  [
    meta.description,
    "",
    `${bold("USAGE")} ${cyan(`${meta.name} ${Object.keys(subCommands).join("|")}`)}`,
    "",
    bold("COMMANDS"),
    "",
    ...columns(Object.entries(subCommands).map(([name, sub]) => [name, sub.meta.description])),
    "",
    `Use ${cyan(`${meta.name} <command> --help`)} for more information about a command.`,
  ].join("\n");

/**
 * Runs the subcommand the first argument names, or `fallback` with every argument when the first
 * is a flag or there is none, and prints usage for --help or a mistake in the arguments.
 */
export const runMain = async (main: {
  meta: Meta;
  fallback: string;
  subCommands: Record<string, Command>;
}) => {
  const argv = process.argv.slice(2);
  const [first] = argv;
  const named = first !== undefined && !first.startsWith("-");
  const name = named ? first : main.fallback;
  const sub = main.subCommands[name];
  const rest = named ? argv.slice(1) : argv;
  const prefix = `${main.meta.name} `;

  if (!named && wantsHelp(argv)) {
    process.stdout.write(`${mainUsage(main.meta, main.subCommands)}\n`);

    return;
  }

  const mistake = sub === undefined ? `Unknown command ${name}` : await sub.invoke(rest, prefix);

  if (mistake !== null) {
    const usage = sub === undefined ? mainUsage(main.meta, main.subCommands) : sub.usage(prefix);

    process.stderr.write(`${usage}\n\n${mistake}\n`);
    process.exitCode = 1;
  }
};
