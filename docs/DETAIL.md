# MemeKit Root

把 MemeKit For Agent（Android Root 工具包）做成自包含的 DeepSeek Harness 插件。启用后，任何新会话里都可以直接让助手给 Android 手机 Root，不需要桌面上有源文件夹。

## 它提供什么

- **技能 `memekit-root`**：上游 `SKILL.md` 的完整操作规则（铁律、完整流程、分区决策表、错误码处置）。助手在遇到“帮我 root 手机 / 解锁 BL / 刷 root / 手机连不上电脑 / fastboot 认不到设备 / 校验刷机包”等话题时自动加载。
- **工具 `memekit_run`**：调用内置的 `memekit_agent`（doctor / devices / info / bl / driver / payload / root / reboot），返回结构化 JSON（`ok`、`code`、`data`、`warnings`）。

## 内置运行时（不依赖外部路径）

插件包 `runtime/` 目录里是上游 V5.2.0 的完整副本：

- `memekit_agent/`、`app/`（修补与解包逻辑）
- `bin/`：Google platform-tools 37.0.3 的 adb / fastboot，及 Magisk、Magisk Alpha、KernelSU、SukiSU Ultra、APatch 5 个管理器 APK
- `SKILL.md`

Python 解释器使用系统 Python 3.9+（本机为 3.12）；`payload` 解包所需的 protobuf 库在 `vendor/protobuf/` 里，不联网、不建虚拟环境。

## 用法示例

```json
memekit_run { "command": "doctor" }
memekit_run { "command": "devices" }
memekit_run { "command": "info", "args": ["--serial", "SERIAL"] }
memekit_run { "command": "bl status", "args": ["--serial", "SERIAL"] }
memekit_run { "command": "root install", "args": ["--rom", "ota.zip", "--manager", "magisk", "--serial", "SERIAL", "--dry-run"] }
```

## 安全规则

不可逆动作（解锁 Bootloader、刷入镜像、安装管理器 APK）必须先 `--dry-run`，由助手用自然语言说明代价与结果，并等你明确同意后才加 `--yes`。插件本身遵循上游 SKILL 规则，不做额外强制拦截。

## 限制

- 仅 Windows（adb.exe / fastboot.exe 与平台驱动）。
- 需要系统 PATH 上有 Python 3.9+；找不到时工具会返回 `PYTHON_NOT_FOUND`（可用配置项 `python` 或环境变量 `MEMEKIT_PYTHON` 指定解释器）。
- 未插手机时 `doctor` / `devices` 仍可用，只是没有设备。
- 上游项目：ShumaMeme/MemeKit-For-Agent，GPLv3 + 非商用限制；仅限个人学习研究，设备损坏与数据丢失由使用者自负。
