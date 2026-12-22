# memekit-root-dsh

DeepSeek Harness（DSH）插件：内置 **MemeKit For Agent V5.2.0** 运行时，注册 `memekit-root` 技能与 `memekit_run` 工具，开箱即用，不依赖任何外部文件夹。

- `runtime/`：内置完整运行时（`memekit_agent/`、`app/`、`bin/` 含 adb/fastboot 与 5 个 Root 管理器 APK、`SKILL.md`）
- `vendor/protobuf/`：payload 解包所需的 `protobuf`、`zstandard` 及兼容层
- `index.js`：Host 插件，注册技能 `memekit-root` 与工具 `memekit_run`

## 安装

需要：Windows、Python 3.9+（系统 PATH 上有 `python`；也可用配置项 `python` 或环境变量 `MEMEKIT_PYTHON` 指定）、git。

### 从 GitHub 安装（DSH 插件管理器）

```text
plugin_manager → install_bundle → github:OWNER/memekit-root-dsh
```

或命令行（`<profile>` 换成你的 profile，如 `desktop` / `web`）：

```sh
dsh plugin --profile <profile> add github:OWNER/memekit-root-dsh
```

固定到某个提交（GitHub 源插件不会自动跟随分支更新，升级需重装或指定新提交）：

```text
github:OWNER/memekit-root-dsh#<commit>
```

### 从本地目录安装

```text
plugin_manager → install_bundle → C:\path\to\memekit-root-dsh
```

### 安装后验证

新会话里问一句“帮我 root 这台手机”，助手应能看到 `memekit-root` 技能并调用：

```text
memekit_run { "command": "doctor" }
memekit_run { "command": "devices" }
```

## 用法

| 调用 | 说明 |
|---|---|
| `memekit_run {command: "doctor"}` | 环境自检 |
| `memekit_run {command: "devices"}` | 列出设备 |
| `memekit_run {command: "info", args: ["--serial","S"]}` | 设备信息、推荐分区、锁状态 |
| `memekit_run {command: "bl status", args: ["--serial","S"]}` | Bootloader 锁状态 |
| `memekit_run {command: "payload verify", args: ["--rom","ota.zip","--serial","S"]}` | 校验固件版本匹配 |
| `memekit_run {command: "root install", args: ["--rom","ota.zip","--manager","magisk","--serial","S","--dry-run"]}` | 预演完整 Root 流程 |
| `memekit_run {command: "root patch", args: ["--boot","init_boot.img","--manager","magisk","--dry-run"]}` | 只修补 |

可用子命令：`doctor` `devices` `info` `bl status|unlock|recover` `driver status|install` `payload list|extract|verify` `root install|patch|flash` `reboot`。

### 安全规则

不可逆动作（解锁 Bootloader、刷入镜像、安装管理器 APK）必须先 `--dry-run`，由助手用自然语言说明代价与结果，并等你明确同意后才加 `--yes`。完整规则见 `runtime/SKILL.md`（插件注册的技能 `memekit-root` 即为其正文）。

## 配置

`cordis.patch.yml` 中行 `memekit-root` 的 `config` 可选字段：

| 字段 | 默认 | 说明 |
|---|---|---|
| `python` | 环境变量 `MEMEKIT_PYTHON`，否则 PATH 上的 `python` | Python 解释器路径 |
| `timeoutMs` | `120000` | 默认超时（毫秒）；`--yes` 调用默认 600000，上限 1800000 |

## 限制

- 仅 Windows（adb.exe / fastboot.exe）。
- 需要系统 Python 3.9+；找不到时工具返回 `PYTHON_NOT_FOUND`。
- 从 GitHub 安装的插件不会自动更新（DSH 对 Git 源插件不做版本更新）；重新执行 `install_bundle` 或 `dsh plugin add` 新提交即可升级。
- 包体约 72 MB、179 个文件（5 个管理器 APK 51 MB、平台工具 18 MB），首次安装需下载。
- 未插手机时 `doctor` / `devices` 仍可用；真机 Root 流程未在本仓库验证。

## 许可与来源

上游代码与二进制来自 [ShumaMeme/MemeKit-For-Agent](https://github.com/ShumaMeme/MemeKit-For-Agent)（GPLv3 + 非商用限制）。第三方组件许可见 [THIRD-PARTY.md](./THIRD-PARTY.md)。仅限个人学习研究，设备损坏与数据丢失由使用者自负。
