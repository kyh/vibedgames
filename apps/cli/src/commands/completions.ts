import { defineCommand } from "citty";

import { ASSET_RECIPES, MODEL_RECIPES } from "@repo/contract/asset/recipe-schema";
import { blenderCommands } from "@repo/contract/asset/workflow";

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
  "games",
  "playtest",
  "fork",
  "generate",
  "asset",
  "model",
  "job",
  "blender",
  "credits",
  "report",
  "skills",
  "config",
  "update",
  "completions",
  "whoami",
  "distribute",
];

const GENERATE_SUBCOMMANDS = [
  "run",
  "models",
  "schema",
  "pricing",
  "docs",
  "upload",
  "image",
  "video",
  "3d",
  "music",
  "sound",
  "speech",
  "remove-background",
];

const ASSET_SUBCOMMANDS = [...ASSET_RECIPES, ...Object.keys(ASSET_TOOLS)];

const MODEL_SUBCOMMANDS = ["inspect", "optimize", ...MODEL_RECIPES];

const JOB_SUBCOMMANDS = ["status"];
const JOB_FLAGS = ["--result", "--cancel", "--logs", "--download", "--out", "--json", "--field"];
const COMMON_FLAGS = ["--help", "--version"];

const GENERATE_FLAGS = [
  "--async",
  "--download",
  "--category",
  "--status",
  "--limit",
  "--cursor",
  "--endpoint-id",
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
    blender)
      if [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=( $(compgen -W "${blenderCommands.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
        return
      fi
      COMPREPLY=( $(compgen -W "${COMMON_FLAGS.join(" ")}" -- "$cur") )
      return
      ;;
    job)
      if [[ $COMP_CWORD -gt 2 ]]; then
        COMPREPLY=( $(compgen -W "${JOB_FLAGS.join(" ")}" -- "$cur") )
        return
      fi
      if [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=( $(compgen -W "${JOB_SUBCOMMANDS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
        return
      fi
      COMPREPLY=( $(compgen -W "${COMMON_FLAGS.join(" ")}" -- "$cur") )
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
    model)
      if [[ $COMP_CWORD -eq 2 ]]; then
        COMPREPLY=( $(compgen -W "${MODEL_SUBCOMMANDS.join(" ")} ${COMMON_FLAGS.join(" ")}" -- "$cur") )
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
  local -a subcmds generate_subs generate_flags asset_subs blender_subs job_subs common_flags
  subcmds=(${SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  generate_subs=(${GENERATE_SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  generate_flags=(${GENERATE_FLAGS.map((s) => `"${s}"`).join(" ")})
  blender_subs=(${blenderCommands.join(" ")})
  job_subs=(status)
  local -a job_flags
  job_flags=(${JOB_FLAGS.join(" ")})
  asset_subs=(${ASSET_SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
  model_subs=(${MODEL_SUBCOMMANDS.map((s) => `"${s}"`).join(" ")})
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
    blender)
      if (( CURRENT == 3 )); then
        _values "vg blender subcommand" "\${blender_subs[@]}" "\${common_flags[@]}"
        return
      fi
      _values "vg flag" "\${common_flags[@]}"
      ;;
    job)
      if (( CURRENT == 3 )); then
        _values "vg job subcommand" "\${job_subs[@]}" "\${common_flags[@]}"
        return
      fi
      _values "vg job flag" "\${job_flags[@]}"
      ;;
    asset)
      if (( CURRENT == 3 )); then
        _values "vg asset subcommand" "\${asset_subs[@]}" "\${common_flags[@]}"
        return
      fi
      _values "vg flag" "\${common_flags[@]}"
      ;;
    model)
      if (( CURRENT == 3 )); then
        _values "vg model subcommand" "\${model_subs[@]}" "\${common_flags[@]}"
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
${JOB_FLAGS.map((flag) => fishFlag(flag, "__fish_seen_subcommand_from job")).join("\n")}
${blenderCommands
  .map(
    (sub) =>
      `complete -c vg -n '__fish_seen_subcommand_from blender; and not __fish_seen_subcommand_from ${blenderCommands.join(" ")}' -a '${sub}'`,
  )
  .join("\n")}
${JOB_SUBCOMMANDS.map(
  (sub) =>
    `complete -c vg -n '__fish_seen_subcommand_from job; and not __fish_seen_subcommand_from ${JOB_SUBCOMMANDS.join(" ")}' -a '${sub}'`,
).join("\n")}
${ASSET_SUBCOMMANDS.map(
  (sub) =>
    `complete -c vg -n '__fish_seen_subcommand_from asset; and not __fish_seen_subcommand_from ${ASSET_SUBCOMMANDS.join(" ")}' -a '${sub}'`,
).join("\n")}
${MODEL_SUBCOMMANDS.map(
  (sub) =>
    `complete -c vg -n '__fish_seen_subcommand_from model; and not __fish_seen_subcommand_from ${MODEL_SUBCOMMANDS.join(" ")}' -a '${sub}'`,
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
    description: "Print shell completions for bash, zsh or fish.",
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
