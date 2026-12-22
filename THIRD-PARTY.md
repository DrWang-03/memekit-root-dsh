# Third-party components

This plugin packages and redistributes software from several projects. The
licenses below apply to those parts; the rest of the plugin is distributed
under the terms declared in `package.json`.

## MemeKit For Agent (upstream) — `runtime/`

- Source: https://github.com/ShumaMeme/MemeKit-For-Agent (MemeKit For Agent V5.2.0)
- Contents: `runtime/memekit_agent/` (Python CLI), `runtime/app/` (patching and
  unpacking logic), `runtime/SKILL.md`, `runtime/bin/root_managers/*.apk`.
- License: GPL-3.0 with a non-commercial restriction inherited from upstream.
- Redistributed unmodified; no upstream logic was changed for this plugin.

## Android SDK Platform-Tools 37.0.3 — `runtime/bin/`

- `adb.exe`, `fastboot.exe`, and the accompanying DLLs come from Google's
  Android SDK Platform-Tools.
- License: Apache License 2.0, see `runtime/bin/NOTICE.txt`.

### Bundled root manager APKs — `runtime/bin/root_managers/`

Each APK is redistributed from its own upstream project under that project's
license:

- `Magisk.apk` — topjohnwu/Magisk
- `Magisk-Alpha.apk` — HuskyDG/magisk-files (Magisk Alpha)
- `KernelSU.apk` — tiann/KernelSU
- `Sukisu-Ultra.apk` — SukiSU-Ultra/SukiSU-Ultra
- `APatch.apk` — bmax121/APatch

Keep the original license of each project when redistributing their binaries.

## Python libraries — `vendor/protobuf/`

- `protobuf` 7.36.2 (Google, BSD-3-Clause) — used by the payload dumper.
- `zstandard` 0.26.0 (BSD-3-Clause) — zstd decompression.
- `zstd.py` — a small compatibility shim written for this plugin that maps the
  upstream `from zstd import ZSTD_uncompress` import onto `zstandard`.

## DeepSeek Harness

- The plugin is loaded by DeepSeek Harness; DSH itself is not bundled here.
- Project: https://github.com/deepseek-ai/deepseek-harness
