/** Each platform the factory ships a native build for: the scriptc runtime pack and target triple it builds with. */
export const PLATFORMS = {
  "darwin-arm64": { pack: "darwin-arm64", triple: "arm64-apple-macosx14.0.0" },
  "darwin-x64": { pack: "darwin-x64", triple: "x86_64-apple-macosx14.0.0" },
  "linux-arm64": { pack: "linux-arm64-musl", triple: "aarch64-linux-musl" },
  "linux-x64": { pack: "linux-x64-musl", triple: "x86_64-linux-musl" },
  "win32-x64": { pack: "win32-x64-msvc", triple: "x86_64-windows-gnu" },
} as const;
