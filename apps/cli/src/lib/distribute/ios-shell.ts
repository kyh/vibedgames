import type { NativeConfig, Orientation } from "./config.ts";

type PlistValue = string | boolean | string[];

/** Top-level Info.plist keys and what each is set to. */
export interface PlistEntries {
  [key: string]: PlistValue;
}

const escapeXml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const renderValue = (value: PlistValue) => {
  if (value === true) {
    return "<true/>";
  }

  if (value === false) {
    return "<false/>";
  }

  if (Array.isArray(value)) {
    const items = value.map((item) => `\t\t<string>${escapeXml(item)}</string>`).join("\n");

    return `<array>\n${items}\n\t</array>`;
  }

  return `<string>${escapeXml(value)}</string>`;
};

const escapeRegExp = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Set top-level Info.plist keys, replacing any that are already there. */
export const setPlistEntries = (plist: string, entries: PlistEntries) => {
  let next = plist;

  for (const key of Object.keys(entries)) {
    const existing = new RegExp(
      `\\s*<key>${escapeRegExp(key)}</key>\\s*(?:<string>[^<]*</string>|<true/>|<false/>|<array>[\\s\\S]*?</array>)`,
      "u",
    );

    next = next.replace(existing, "");
  }

  const end = next.lastIndexOf("</dict>");

  if (end === -1) {
    throw new Error("Info.plist has no closing </dict>: not a property list this can edit.");
  }

  const added = Object.entries(entries)
    .map(([key, value]) => `\t<key>${key}</key>\n\t${renderValue(value)}\n`)
    .join("");

  return `${next.slice(0, end).trimEnd()}\n${added}${next.slice(end)}`;
};

const PORTRAIT = ["UIInterfaceOrientationPortrait"];
const LANDSCAPE = ["UIInterfaceOrientationLandscapeLeft", "UIInterfaceOrientationLandscapeRight"];

const ORIENTATION_MASKS: Record<Orientation, string[]> = {
  any: [...PORTRAIT, ...LANDSCAPE],
  landscape: LANDSCAPE,
  portrait: PORTRAIT,
};

export const iosPlistEntries = (config: NativeConfig) => {
  const entries: PlistEntries = {
    ITSAppUsesNonExemptEncryption: false,
    UIRequiresFullScreen: true,
    UIStatusBarHidden: true,
    UISupportedInterfaceOrientations: ORIENTATION_MASKS[config.orientation],
    "UISupportedInterfaceOrientations~ipad": ORIENTATION_MASKS[config.orientation],
    UIViewControllerBasedStatusBarAppearance: false,
  };

  if (config.permissions.camera !== undefined) {
    entries.NSCameraUsageDescription = config.permissions.camera;
  }

  if (config.permissions.microphone !== undefined) {
    entries.NSMicrophoneUsageDescription = config.permissions.microphone;
  }

  return entries;
};

/** Point every build configuration at this game's identity and version. */
export const setXcodeBuildSettings = (pbxproj: string, config: NativeConfig) =>
  pbxproj
    .replaceAll(/MARKETING_VERSION = [^;]+;/gu, `MARKETING_VERSION = ${config.version};`)
    .replaceAll(/CURRENT_PROJECT_VERSION = [^;]+;/gu, `CURRENT_PROJECT_VERSION = ${config.build};`)
    .replaceAll(
      /PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/gu,
      `PRODUCT_BUNDLE_IDENTIFIER = ${config.appId};`,
    );

export const iosFiles = (
  config: NativeConfig,
  name: string,
  swift: string,
  project: string,
  icon: Buffer,
) => {
  const assets = "App/App/Assets.xcassets";
  const info = { author: "xcode", version: 1 };

  const channel = (start: number) =>
    (Number.parseInt(config.backgroundColor.slice(start, start + 2), 16) / 255).toFixed(5);

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>UILaunchScreen</key>
    <dict>
        <key>UIColorName</key><string>Background</string>
        <key>UIImageName</key><string>Logo</string>
    </dict>
</dict>
</plist>
`;

  return {
    "App/App.xcodeproj/project.pbxproj": setXcodeBuildSettings(project, config),
    "App/App/Game.swift": swift,
    "App/App/Info.plist": setPlistEntries(plist, {
      ...iosPlistEntries(config),
      CFBundleDisplayName: name,
      CFBundleExecutable: "$(EXECUTABLE_NAME)",
      CFBundleIdentifier: "$(PRODUCT_BUNDLE_IDENTIFIER)",
      CFBundleInfoDictionaryVersion: "6.0",
      CFBundleName: "$(PRODUCT_NAME)",
      CFBundlePackageType: "APPL",
      CFBundleShortVersionString: "$(MARKETING_VERSION)",
      CFBundleVersion: "$(CURRENT_PROJECT_VERSION)",
      LSRequiresIPhoneOS: true,
    }),
    [`${assets}/Contents.json`]: JSON.stringify({ info }),
    [`${assets}/AppIcon.appiconset/icon.png`]: icon,
    [`${assets}/AppIcon.appiconset/Contents.json`]: JSON.stringify({
      images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
      info,
    }),
    [`${assets}/Logo.imageset/logo.png`]: icon,
    [`${assets}/Logo.imageset/Contents.json`]: JSON.stringify({
      images: [{ filename: "logo.png", idiom: "universal", scale: "3x" }],
      info,
    }),
    [`${assets}/Background.colorset/Contents.json`]: JSON.stringify({
      colors: [
        {
          color: {
            "color-space": "srgb",
            components: { alpha: "1.000", blue: channel(5), green: channel(3), red: channel(1) },
          },
          idiom: "universal",
        },
      ],
      info,
    }),
  };
};
