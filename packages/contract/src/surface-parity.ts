import type { AnyProcedureContract, AnySchema, RouterContract } from "@orpc/contract";
import { ProcedureContract } from "@orpc/contract";
import { z } from "zod";

import {
  HOSTED_ASSET_TOOL_NAMES,
  HOSTED_ASSET_TOOLS,
  hostedToolProcedure,
  recipeProcedure,
} from "./asset/recipe-schema.ts";
import type { HostedAssetToolName } from "./asset/recipe-schema.ts";
import {
  assetCommands,
  blenderExportInput,
  blenderRenderInput,
  jobStatusInput,
} from "./asset/workflow.ts";
import { contract } from "./index.ts";
import { referencesAddCaptureInput } from "./references/references-schema.ts";
import { skillsInput } from "./skills/skills-schema.ts";

const proceduresIn: (
  router: RouterContract,
  path?: readonly string[],
) => [string, AnyProcedureContract][] = (router, path = []) =>
  router instanceof ProcedureContract
    ? [[path.join("."), router]]
    : Object.entries(router).flatMap(([key, child]) => proceduresIn(child, [...path, key]));

/** Every procedure of the contract, each with its path: `games.list`. */
export const PROCEDURES = proceduresIn(contract);

/** Names one side lacks, and why. */
export interface Difference {
  names: readonly string[];
  why: string;
}

/** Something `vg` and `/mcp` both do: a command, and the tool `toolName` names for it. */
export interface Capability {
  /** The procedures it calls; none when it reads what the site serves as files. */
  procedures: readonly AnyProcedureContract[];
  /** What it takes, when that is not its one procedure's input. */
  input?: z.ZodType;
  /** Why it has a command and no tool. */
  noTool?: string;
  /** Input fields the command has no flag for. */
  noFlag?: Difference;
  /** Flags that are no input field, besides `SHARED_FLAGS`. */
  ownFlags?: Difference;
}

const NO_CREDIT_SALES =
  "ChatGPT's app rules (5.1-5.2) ban an app that sells or redeems digital credit";

const ANY_MODEL =
  "OpenAI's review refuses a tool that picks an operation it does not list; each generate_* tool runs a named model";

const BROWSER_SESSION =
  "manages the account's own access or other people's accounts, so it needs a person signed in on the site: an API key or app token is refused";

const PACKED_FILES: Difference = {
  names: ["archive_url", "args", "input_names", "input_urls"],
  why: "the command passes its own flags through as args and packs the files they name",
};

const recipeCapability: (recipe: (typeof assetCommands)[number]) => Capability = (recipe) => ({
  procedures: [contract.asset[recipeProcedure(recipe)]],
});

const hostedToolCapability: (name: HostedAssetToolName) => Capability = (name) => {
  const tool = HOSTED_ASSET_TOOLS[name];

  return {
    noFlag: PACKED_FILES,
    noTool: "noTool" in tool ? tool.noTool : undefined,
    procedures: [contract.asset[hostedToolProcedure(name)]],
  };
};

/** Capabilities by their command: the words after `vg`. */
export interface Capabilities {
  readonly [command: string]: Capability;
}

/** Reasons by the command, or group of commands, each explains. */
export interface CommandReasons {
  readonly [command: string]: string;
}

/**
 * Every `vg` command that reaches the server, by its words after `vg`. Its tool has the same name
 * and takes the same fields; each difference is written here with its reason. The parity tests hold
 * the contract, the CLI and `/mcp` to it, and fail on a difference that is missing here or no longer
 * true.
 */
export const CAPABILITIES: Capabilities = {
  "asset inspect": { procedures: [contract.asset.inspect] },
  "asset optimize": { procedures: [contract.asset.optimize] },
  ...Object.fromEntries(
    assetCommands.map((recipe) => [`asset ${recipe}`, recipeCapability(recipe)]),
  ),
  "asset render-model": {
    noFlag: {
      names: ["export_name", "project_url"],
      why: "--export is export_name, and the command packs and uploads the project itself",
    },
    ownFlags: {
      names: ["export", "help", "keep_harness", "out_dir", "project"],
      why: "the short name for export_name, and the folders on this machine it reads and writes",
    },
    procedures: [contract.asset.renderModel],
  },
  ...Object.fromEntries(
    HOSTED_ASSET_TOOL_NAMES.map((name) => [`asset ${name}`, hostedToolCapability(name)]),
  ),

  "blender add-animations": { procedures: [contract.asset.addAnimations] },
  "blender bake": { procedures: [contract.asset.bake] },
  "blender low-poly": { procedures: [contract.asset.lowPoly] },
  "blender repaint": { procedures: [contract.asset.repaint] },
  "blender rig": { procedures: [contract.asset.rig] },
  "blender execute-code": { procedures: [contract.asset.blenderExecuteCode] },
  "blender export": {
    input: blenderExportInput,
    procedures: [contract.asset.blenderExport, contract.asset.fbxToGlb],
  },
  "blender get-scene-info": { procedures: [contract.asset.blenderGetSceneInfo] },
  "blender import-asset": { procedures: [contract.asset.blenderImportAsset] },
  "blender look": { procedures: [contract.asset.blenderLook] },
  "blender render": {
    input: blenderRenderInput,
    procedures: [contract.asset.blenderRender, contract.asset.render],
  },
  "blender search-assets": { procedures: [contract.asset.blenderSearchAssets] },
  "blender session": { procedures: [contract.asset.blenderSession] },

  check: {
    noFlag: {
      names: ["archive_url", "args", "check", "site"],
      why: "the check is the command's next word; it packs --build and passes its other flags through as args",
    },
    procedures: [contract.playtest.check],
  },
  credits: { procedures: [contract.credits.me] },
  "credits buy": {
    noFlag: { names: ["amountUsd"], why: "the amount is the command's one positional" },
    noTool: NO_CREDIT_SALES,
    ownFlags: { names: ["amount"], why: "the positional for amountUsd" },
    procedures: [contract.credits.checkout],
  },
  "credits redeem": { noTool: NO_CREDIT_SALES, procedures: [contract.credits.redeem] },
  deploy: {
    noFlag: {
      names: ["bundle", "deploymentId", "files", "name", "presign", "publish", "sourceArchive"],
      why: "the command packs, uploads and publishes the folder in one go, and reads the name from vibedgames.json",
    },
    ownFlags: { names: ["dir"], why: "the folder on this machine to pack" },
    procedures: [contract.games.deploy],
  },
  fork: {
    ownFlags: {
      names: ["force", "name", "target"],
      why: "where the download is unpacked on this machine, and what it is called there",
    },
    procedures: [contract.games.source],
  },
  "games browse": { procedures: [contract.games.browse] },
  "games cover": {
    noFlag: {
      names: ["contentType", "sha256", "size", "slug"],
      why: "the command reads them from the video and from vibedgames.json",
    },
    noTool: "writes coverUrl to the project's vibedgames.json, a file on this machine",
    ownFlags: { names: ["dir", "file"], why: "the video and the project on this machine" },
    procedures: [contract.games.cover],
  },
  "games delete": {
    ownFlags: { names: ["yes"], why: "skips the terminal's question; a client asks its own" },
    procedures: [contract.games.delete],
  },
  "games list": { procedures: [contract.games.list] },

  "generate 3d": { procedures: [contract.generate.model3d] },
  "generate docs": { noTool: ANY_MODEL, procedures: [contract.generate.docs] },
  "generate image": { procedures: [contract.generate.image] },
  "generate models": { noTool: ANY_MODEL, procedures: [contract.generate.models] },
  "generate music": { procedures: [contract.generate.music] },
  "generate pricing": { procedures: [contract.generate.pricing] },
  "generate remove-background": { procedures: [contract.generate.removeBackground] },
  "generate run": {
    noFlag: { names: ["input"], why: "every flag the command does not know is a model input" },
    noTool: ANY_MODEL,
    ownFlags: { names: ["provider"], why: "sends the run to the Codex CLI on this machine" },
    procedures: [contract.generate.run],
  },
  "generate schema": { noTool: ANY_MODEL, procedures: [contract.generate.schema] },
  "generate sound": { procedures: [contract.generate.sound] },
  "generate speech": { procedures: [contract.generate.speech] },
  "generate upload": {
    noFlag: { names: ["contentType", "fileName"], why: "the command reads both off the file" },
    ownFlags: { names: ["path"], why: "the file on this machine, which the command also PUTs" },
    procedures: [contract.generate.upload],
  },
  "generate video": { procedures: [contract.generate.video] },

  "job status": {
    input: jobStatusInput,
    noFlag: {
      names: ["action", "endpoint_id", "job_id"],
      why: "one positional takes either id, and --result and --cancel are the action",
    },
    ownFlags: {
      names: ["cancel", "job_or_endpoint", "result"],
      why: "the positional for job_id or endpoint_id, and the action as flags",
    },
    procedures: [contract.asset.status, contract.generate.status],
  },
  "playtest run": {
    noFlag: {
      names: ["archive_url", "args", "site"],
      why: "the command packs --build and passes its other flags through as args",
    },
    ownFlags: {
      names: [
        "build",
        "controls",
        "expectProgress",
        "game",
        "goal",
        "headed",
        "keepOpen",
        "minDisplacement",
        "model",
        "pinMove",
        "seed",
        "tickMs",
        "ticks",
        "url",
      ],
      why: "the playtester's own flags, which the tool takes in args",
    },
    procedures: [contract.playtest.run],
  },
  "references add": {
    input: referencesAddCaptureInput,
    noFlag: { names: ["image_url", "video_url"], why: "the command uploads the files it is given" },
    noTool: "adds to the site's own library, which only its admins may do",
    ownFlags: {
      names: ["files"],
      why: "the screenshots and recordings on this machine, one capture each, and the folders of prefabs and models",
    },
    procedures: [
      contract.references.addCapture,
      contract.references.addPrefab,
      contract.references.addModel,
      contract.references.process,
    ],
  },
  "references get": {
    procedures: [contract.references.get],
  },
  "references search": { procedures: [contract.references.search] },
  "report issue": { procedures: [contract.report.issue] },
  skills: { input: skillsInput, procedures: [] },
  whoami: { procedures: [contract.auth.me] },
};

/** Commands that never reach the server for their work, so no tool can do it; a group covers its subcommands. */
export const LOCAL_COMMANDS: CommandReasons = {
  animation: "drives the local Animation Lab browser session and saves evidence on this machine",
  "asset tilemap-editor": "an editor in this machine's browser, saving to the project's files",
  "check net": "needs the multiplayer server, which a sealed container cannot reach",
  completions: "prints a completion script for this machine's shell",
  config: "reads and writes this machine's saved settings",
  distribute: "packages a build on this machine; the stores' accounts are the person's own",
  init: "installs the skills and the CLI into a project on this machine",
  login: "saves a login on this machine; an MCP client signs in over OAuth",
  logout: "forgets this machine's saved login",
  new: "scaffolds a project's files on this machine",
  playtest: "drives a browser on this machine, one action at a time",
  update: "updates the CLI and the skills on this machine",
};

/** Procedures no command or tool offers, so only the site or another procedure's work reaches them. */
export const PROCEDURES_WITHOUT_COMMAND: readonly {
  procedures: readonly AnyProcedureContract[];
  why: string;
}[] = [
  {
    procedures: [
      contract.admin.credits.balances,
      contract.admin.credits.grant,
      contract.admin.users.create,
      contract.admin.users.list,
      contract.apiKeys.create,
      contract.apiKeys.list,
      contract.apiKeys.revoke,
      contract.auth.createInvites,
      contract.auth.listInvites,
      contract.auth.updateInvite,
      contract.connectedApps.list,
      contract.connectedApps.revoke,
      contract.references.delete,
      contract.references.list,
      contract.references.recut,
      contract.references.update,
    ],
    why: BROWSER_SESSION,
  },
  {
    procedures: [contract.playtest.decide, contract.playtest.session],
    why: "steps inside a playtest run, which `vg playtest run` and playtest_run already are",
  },
  {
    procedures: [contract.waitlist.join],
    why: "a form for a person who has no account yet",
  },
];

/** Flags any command may take: how this machine runs it, waits, prints and saves. */
export const SHARED_FLAGS: ReadonlySet<string> = new Set([
  "async",
  "download",
  "field",
  "json",
  "out",
  "quiet",
  "where",
]);

/** Fields no command takes as a flag: the CLI polls until a job ends, so it never sets how long one call waits. */
export const POLLED_FIELDS: ReadonlySet<string> = new Set(["wait_seconds"]);

/** The tool for a command: its words joined with `_`. */
export const toolName = (command: string) => command.replaceAll(/[ -]/gu, "_");

const fieldsOf = (schema: AnySchema) => {
  const outer = schema instanceof z.ZodPipe ? schema.in : schema;

  if (!(outer instanceof z.ZodObject)) {
    throw new TypeError("An input whose fields can be named is a z.object, or one piped on.");
  }

  return Object.keys(outer.shape);
};

/** The fields a capability takes, which its tool names as arguments. */
export const inputFields = ({ input, procedures }: Capability) => {
  const schemas =
    input === undefined
      ? procedures.flatMap((procedure) => procedure["~orpc"].inputSchemas ?? [])
      : [input];

  return [...new Set(schemas.flatMap(fieldsOf))];
};
