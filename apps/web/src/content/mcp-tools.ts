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
            "asset_manifest_export_json",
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
          "Inspect, slim and render 3D models.",
          tools(
            "asset_inspect_model",
            "asset_optimize",
            "asset_texture_compress",
            "asset_render_model",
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
            "blender_bake",
            "blender_measure",
            "blender_decimate",
            "blender_project_texture",
            "blender_rig",
            "blender_add_animations",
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
          "A model plays the built game and reports, or a test checks that it draws, with a screenshot, or plays a fixed sweep of inputs.",
          tools("playtest_run", "playtest_canvas", "playtest_scripted"),
        ],
        [
          "Deploy, browse and remix",
          "Put a build live at `{slug}.vibedgames.com`, rename it or choose who can remix it, browse the site's games as a gallery, and read a game's source or fork it into your own.",
          tools(
            "deploy",
            "games_list",
            "games_update",
            "games_delete",
            "games_browse",
            "games_source",
            "fork",
          ),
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
