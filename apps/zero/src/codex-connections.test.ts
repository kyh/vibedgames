import assert from "node:assert/strict";
import { test } from "node:test";

import { onlyVideoApp } from "./codex-connections.ts";

const DEFAULT_OFF = "apps._default.enabled=false";
const VIDEO_ON = "apps.connector_openai_video_tool.enabled=true";
const NO_APPS = ["--disable", "apps"];

test("Codex keeps its video tool and no other app", () => {
  const config = `model = "x"
[features]
apps = true
[projects."/Users/me/apps/game"]
trust_level = "trusted"`;

  assert.deepEqual(onlyVideoApp(""), ["-c", DEFAULT_OFF, "-c", VIDEO_ON]);
  assert.deepEqual(onlyVideoApp(config), ["-c", DEFAULT_OFF, "-c", VIDEO_ON]);
});

test("an app the user turned on by name is turned off by name", () => {
  const config = `[apps._default]
enabled = true
[apps.connector_mail]
enabled = true
[apps."connector_mail".tools.send]
approval_mode = "approve"
[apps.connector_openai_video_tool]
enabled = false`;

  assert.deepEqual(onlyVideoApp(config), [
    "-c",
    DEFAULT_OFF,
    "-c",
    "apps.connector_mail.enabled=false",
    "-c",
    VIDEO_ON,
  ]);
});

test("apps set in another form are all turned off", () => {
  assert.deepEqual(onlyVideoApp(null), NO_APPS);

  for (const config of [
    "apps = { connector_mail = { enabled = true } }",
    "apps.connector_mail.enabled = true",
    "[apps]\nconnector_mail = { enabled = true }",
    '[apps."mail.v2"]\nenabled = true',
    "[profiles.work.apps.connector_mail]\nenabled = true",
  ]) {
    assert.deepEqual(onlyVideoApp(config), NO_APPS);
  }
});
