import { defineCommand } from "citty";

import { ASSET_RECIPES } from "@repo/contract/asset/recipe-schema";

import { ASSET_TOOLS } from "./asset-tools.ts";

type Shell = "bash" | "zsh" | "fish";

const SUPPORTED = new Set<string>(["bash", "zsh", "fish"]);

const isShell = (value: string): value is Shell => SUPPORTED.has(value);

const SUBCOMMANDS = [
  "new",
  "init",
  "login",
  "logout",
  "deploy",
  "deployments",
  "playtest",
  "factory",
  "fork",
  "generate",
  "asset",
  "credits",
  "skills",
  "config",
  "update",
  "completions",
  "whoami",
];

const GENERATE_SUBCOMMANDS = [
  "run",
  "status",
  "models",
  "schema",
  "pricing",
  "docs",
  "upload",
  "image",
  "video",
  "3d",
  "animate-3d",
  "music",
  "sound",
  "speech",
  "remove-background",
];

const ASSET_SUBCOMMANDS = [
  "inspect",
  "optimize",
  ...ASSET_RECIPES,
  "status",
  ...Object.keys(ASSET_TOOLS),
];

const COMMON_FLAGS = ["--help", "--version"];

const GENERATE_FLAGS = [
  "--async",
  "--download",
  "--result",
  "--cancel",
  "--logs",
  "--category",
  "--status",
  "--limit",
  "--cursor",
  "--endpoint_id",
  "--expand",
  "--format",
  "--json",
  "--quiet",
];

const bashScript = () =>
  `# vg completions for bash. Source this file or write it to a file in your
# bash completion directory (e.g. /etc/bash_completion.d/vg).
_vg_completions() {
  local cur prev cmd subcmd
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  cmd="\${COMP_WORDS[1]}"
  subcmd="\${COMP_WORDS[2]}"

  if [[ $COMP_CWORD -eq 1 ]]; then
    COMPREPLY=( $(compgen -W "${SUBCOMMANDS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
    return
  fi

  case "$cmd" in
    generate)
      if [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=( $(compgen -W "${GENERATE_SUBCOMMANDS.join(" ")} ${GENERATE_FLAGS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
        return
      fi
      COMPREPLY=( $(compgen -W "${GENERATE_FLAGS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
      return
      ;;
    asset)
      if [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=( $(compgen -W "${ASSET_SUBCOMMANDS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
        return
      fi
      COMPREPLY=( $(compgen -W "${COMMON_FLAGS.join(" ")}" -- "$cur") )
      return
      ;;
    *)
      COMPREPLY=( $(compgen -W "${COMMON_FLAGS.join(" ")}" -- "$cur") )
      return
      ;;
  esac
}
complete -F _vg_completions vg
`;

const zshScript = () =>
  `# vg completions for zsh. Source this file or place it on your fpath.
_vg() {
  local -a subcmds generate_subs generate_flags asset_subs common_flags
  subcmds=(${SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  generate_subs=(${GENERATE_SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  generate_flags=(${GENERATE_FLAGS.map((s) => `"${s}"`).join(" ")})
  asset_subs=(${ASSET_SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  common_flags=(${COMMON_FLAGS.map((s) => `"${s}"`).join(" ")})

  if (( CURRENT == 2 )); then
    _values "vg subcommand" "\${subcmds[@]}" "\${common_flags[@]}"
    return
  fi
  case "\${words[2]}" in
    generate)
      if (( CURRENT == 3 )); then
        _values "vg generate subcommand" "\${generate_subs[@]}" "\${generate_flags[@]}" "\${common_flags[@]}"
        return
      fi
      _values "vg generate flag" "\${generate_flags[@]}" "\${common_flags[@]}"
      ;;
    asset)
      if (( CURRENT == 3 )); then
        _values "vg asset subcommand" "\${asset_subs[@]}" "\${common_flags[@]}"
        return
      fi
      _values "vg flag" "\${common_flags[@]}"
      ;;
    *)
      _values "vg flag" "\${common_flags[@]}"
      ;;
  esac
}
compdef _vg vg
`;

const fishFlag = (flag: string, condition: string) => {
  const isShort = flag.startsWith("-") && !flag.startsWith("--");
  const name = flag.replace(/^--?/u, "");
  const opt = isShort ? "-s" : "-l";

  return `complete -c vg -n '${condition}' ${opt} '${name}'`;
};

const fishScript = () => {
  const generateFlagLines = [...GENERATE_FLAGS, ...COMMON_FLAGS].map((flag) =>
    fishFlag(flag, "__fish_seen_subcommand_from generate"),
  );

  const otherSubcommands = SUBCOMMANDS.filter((s) => s !== "generate");

  const otherFlagLines = COMMON_FLAGS.flatMap((flag) =>
    otherSubcommands.map((sub) => fishFlag(flag, `__fish_seen_subcommand_from ${sub}`)),
  );

  const topLevelFlagLines = COMMON_FLAGS.map((flag) => fishFlag(flag, "__fish_use_subcommand"));

  return `# vg completions for fish.
complete -c vg -f
complete -c vg -n '__fish_use_subcommand' -a '${SUBCOMMANDS.join(" ")}'
${topLevelFlagLines.join("\n")}
${GENERATE_SUBCOMMANDS.map(
  (sub) => `complete -c vg -n '__fish_seen_subcommand_from generate' -a '${sub}'`,
).join("\n")}
${generateFlagLines.join("\n")}
${ASSET_SUBCOMMANDS.map(
  (sub) =>
    `complete -c vg -n '__fish_seen_subcommand_from asset; and not __fish_seen_subcommand_from ${ASSET_SUBCOMMANDS.join(" ")}' -a '${sub}'`,
).join("\n")}
${otherFlagLines.join("\n")}
`;
};

export const completionsCommand = defineCommand({
  args: {
    shell: {
      description: "Shell to generate completions for: bash | zsh | fish",
      required: true,
      type: "positional",
    },
  },
  meta: {
    description: "Print shell completions for vg. Pipe into your shell's completion dir.",
    name: "completions",
  },
  run: ({ args }) => {
    const shell = args.shell ?? "";

    if (!isShell(shell)) {
      process.stderr.write(
        `Unsupported shell "${shell}". Expected: ${[...SUPPORTED].join(", ")}\n`,
      );
      process.exit(1);
    }

    const scripts: Record<Shell, () => string> = {
      bash: bashScript,
      fish: fishScript,
      zsh: zshScript,
    };

    process.stdout.write(scripts[shell]());
  },
});
