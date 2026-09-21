# v1.1.4

首个公开发布版本：在 Zotero 10.0.x 的阅读标签页内直接使用 ChatGPT 网页，不需要 API key。

- 阅读页显示侧栏，文献列表自动隐藏；切换回阅读页保留当前网页与草稿。
- 支持解释选文、提取 PDF 全文和填入聊天编辑器，使用网页按钮自行发送。
- 可选 Chrome 扩展复用现有 ChatGPT 登录，会话仅经本机回环连接传输。
- 包含安装步骤、权限说明、排错指引、MIT 许可证、自动测试和发布内容检查。

## 下载哪个文件

- `zotero-chatgpt-sidebar-1.1.4.xpi`：在 Zotero → 工具 → 插件 → 从文件安装。
- `chrome-bridge-1.1.4.zip`：仅在需要复用 Chrome 登录时下载；解压后将包含 `manifest.json` 的目录加载到 Chrome 扩展管理页。
- `SHA256SUMS`：安装包校验值。

完整操作见 [README](https://github.com/mohui666/zotero-chatgpt-sidebar#readme)。发布包不包含用户 API key、Cookie、密码、论文或浏览器配置。

已验证环境为 macOS + Zotero 10.0.3；Windows/Linux 与独立阅读窗口未做实机验证。站点验证和账号额度仍由 ChatGPT 决定。Chrome 扩展 manifest 中的 `key` 为固定扩展 ID 使用的公开公钥，不是账号密钥。
