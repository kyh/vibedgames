import type { NativeConfig, Orientation } from "./config.ts";

const MANAGED_START = "<!-- vg:distribute -->";
const MANAGED_END = "<!-- /vg:distribute -->";

const ORIENTATION_ATTRIBUTE: Record<Orientation, string | null> = {
  any: null,
  landscape: "sensorLandscape",
  portrait: "sensorPortrait",
};

const manifestPermissions = (config: NativeConfig) => {
  const lines: string[] = [];

  if (config.permissions.camera !== undefined) {
    lines.push(
      '<uses-permission android:name="android.permission.CAMERA" />',
      '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    );
  }

  if (config.permissions.microphone !== undefined) {
    lines.push(
      '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
      '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
      '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
    );
  }

  return lines;
};

export const setManifest = (manifest: string, config: NativeConfig) => {
  const managed = new RegExp(`\\s*${MANAGED_START}[\\s\\S]*?${MANAGED_END}`, "u");
  let next = manifest.replace(managed, "").replace(/\s*android:screenOrientation="[^"]*"/u, "");

  const orientation = ORIENTATION_ATTRIBUTE[config.orientation];

  if (orientation !== null) {
    next = next.replace(
      'android:name=".MainActivity"',
      `android:name=".MainActivity"\n            android:screenOrientation="${orientation}"`,
    );
  }

  const permissions = manifestPermissions(config);

  if (permissions.length === 0) {
    return next;
  }

  const end = next.lastIndexOf("</manifest>");

  if (end === -1) {
    throw new Error("AndroidManifest.xml has no closing </manifest>.");
  }

  const block = [MANAGED_START, ...permissions, MANAGED_END].map((line) => `    ${line}`);

  return `${next.slice(0, end).trimEnd()}\n${block.join("\n")}\n${next.slice(end)}`;
};

export const androidFiles = (
  config: NativeConfig,
  name: string,
  activity: string,
  icon: Buffer,
) => {
  const main = "app/src/main";
  const res = `${main}/res`;

  const title = name
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll(/['"\\]/gu, "\\$&");

  return {
    "settings.gradle": `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "Game"
include ':app'
`,
    "gradle.properties": "android.useAndroidX=true\norg.gradle.jvmargs=-Xmx2048m\n",
    "app/build.gradle": `plugins { id 'com.android.application' version '9.0.0' }

android {
    namespace 'games.vibed.shell'
    compileSdk 36
    defaultConfig {
        applicationId "${config.appId}"
        minSdk 26
        targetSdk 36
        versionCode ${config.build}
        versionName "${config.version}"
    }
}

dependencies {
    implementation 'androidx.core:core:1.17.0'
    implementation 'androidx.webkit:webkit:1.14.0'
}
`,
    [`${main}/java/games/vibed/shell/MainActivity.kt`]: activity,
    [`${main}/AndroidManifest.xml`]: setManifest(
      `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <application android:label="@string/title" android:icon="@mipmap/icon"
        android:theme="@style/GameTheme" android:usesCleartextTraffic="false">
        <activity android:name=".MainActivity"
            android:configChanges="orientation|screenSize|smallestScreenSize|keyboardHidden|uiMode|screenLayout"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
      config,
    ),
    [`${res}/values/game.xml`]: `<resources>
    <string name="title" formatted="false">"${title}"</string>
    <color name="background">${config.backgroundColor}</color>
    <style name="GameTheme" parent="android:style/Theme.Material.NoActionBar">
        <item name="android:windowBackground">@color/background</item>
        <item name="android:windowFullscreen">true</item>
    </style>
</resources>
`,
    [`${res}/mipmap-anydpi-v26/icon.xml`]: `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/background"/>
    <foreground android:drawable="@drawable/logo"/>
</adaptive-icon>
`,
    [`${res}/drawable-nodpi/logo.png`]: icon,
  };
};
