# memekit-root-dsh

DeepSeek Harness 插件：内置 MemeKit For Agent V5.2.0 运行时，注册 `memekit-root` 技能与 `memekit_run` 工具，开箱即用。

- 安装：`plugin_manager` → `install_bundle`，目标为插件目录（本目录），或 **Plugins** 页添加本地插件目录。
- 卸载：`remove_bundle` 名为 `memekit-root-dsh`。
- 配置：行 `memekit-root` 的 `config` 可选 `python`（解释器绝对路径）、`timeoutMs`（默认 120000，上限 1800000）。
- 完整说明见 `docs/DETAIL.md`。

上游代码与二进制来自 [ShumaMeme/MemeKit-For-Agent](https://github.com/ShumaMeme/MemeKit-For-Agent)（GPLv3 + 非商用限制），本插件仅做包装。
