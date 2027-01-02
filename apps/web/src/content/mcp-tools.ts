import { groupedTable } from "#/lib/doc.ts";

const tools = (...names: string[]) => names.map((name) => `\`${name}\``).join(" ");

/** Every MCP tool by the job it does. A test holds the names to the tools `apps/cli/README.md` lists. */
export const mcpToolsTable = groupedTable(
  "MCP tools",
  ["Job", "What it covers", "Tools"],
  [
    {
      title: "Learn",
      rows: [
        [
          "Skills",
          "The game-studio playbooks, starting with `game-playbook`. Clients with MCP's skills extension load them directly.",
          tools("skills"),
        ],
        [
          "References",
          "Prefabs, which are finished code such as effects, to copy into a three.js or Phaser game, rigged 3D models to load, and captures of games to study. [Browse them](/references).",
          tools("references_search", "references_get"),
        ],
      ],
    },
    {
      title: "Make",
      rows: [
        [
          "Game art and audio",
          "Sprites, 3D models, music, sound effects and voice on default models.",
          tools(
            "generate_image",
            "generate_video",
            "generate_3d",
            "generate_music",
            "generate_sound",
            "generate_speech",
            "generate_remove_background",
          ),
        ],
        [
          "Sprites and sheets",
          "Cut a pose board or a video into frames, check and pack them, and keep manifests in line.",
          tools(
            "asset_video_to_sheet",
            "asset_slice_spritesheet",
            "asset_normalize_canvas",
            "asset_pack_spritesheet",
            "asset_inspect_image",
            "asset_sprite_prompt",
            "asset_sprite_presets",
            "asset_sprite_baseline",
            "asset_manifest_check",
          ),
        ],
        [
          "Pixel art and images",
          "Snap pixel art to its grid, key out backgrounds, scale, and compare a capture with its reference.",
          tools(
            "asset_pixel_snapper",
            "asset_chroma_clean",
            "asset_scale_image",
            "asset_inspect_aseprite",
            "asset_compare_reference",
            "asset_align_framing",
          ),
        ],
        [
          "3D models",
          "One step on a model file: inspect, slim, convert, rig, animate, repaint or render it.",
          tools(
            "model_inspect",
            "model_optimize",
            "model_decimate",
            "model_compress_textures",
            "model_convert",
            "model_render",
            "model_measure",
            "model_bake",
            "model_project_texture",
            "model_rig",
            "model_add_animations",
            "asset_render_threejs",
          ),
        ],
        [
          "Video and audio",
          "Level sound, turn frames into video, probe video and render a trailer.",
          tools(
            "asset_audio_master",
            "asset_frames_to_video",
            "asset_inspect_video",
            "asset_trailer_render",
          ),
        ],
        [
          "Blender",
          "A private cloud scene to build, preview and export, with Poly Haven to import from.",
          tools(
            "blender_session",
            "blender_execute_code",
            "blender_search_assets",
            "blender_import_asset",
            "blender_get_scene_info",
            "blender_preview",
            "blender_render",
            "blender_export",
          ),
        ],
      ],
    },
    {
      title: "Test and ship",
      rows: [
        [
          "Playtest",
          "A model plays the built game and reports. A blank screen or an error fails it at once.",
          tools("playtest_run"),
        ],
        [
          "Deploy and browse",
          "Put a build live at `{slug}.vibedgames.com`, manage what is there, and browse the site's games as a gallery to play from.",
          tools("deploy", "games_list", "games_delete", "fork", "games_browse"),
        ],
      ],
    },
    {
      title: "Account",
      rows: [
        [
          "Files, jobs and account",
          "Upload a file or a built game, follow a job until it finishes, check who you are and what you have left, and report a bug in Vibedgames.",
          tools(
            "generate_upload",
            "job_status",
            "whoami",
            "credits",
            "generate_pricing",
            "report_issue",
          ),
        ],
      ],
    },
  ],
);
