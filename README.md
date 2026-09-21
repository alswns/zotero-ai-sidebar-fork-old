# Zotero ChatGPT Sidebar

在 **Zotero 阅读界面**旁边直接使用真正的 ChatGPT 网页：解释选文、总结 PDF 全文、继续原来的聊天。可选用本机 Chrome 扩展复用已经登录的 ChatGPT 会话，**无需 API key**。

[下载安装包](https://github.com/mohui666/zotero-chatgpt-sidebar/releases/latest) · [Chrome 连接说明](chrome-bridge/README.md) · [数据与权限](SECURITY.md) · [MIT License](LICENSE)

这是独立社区插件，与 Zotero、OpenAI 均无官方关联。使用自己的 ChatGPT 账号，模型、额度和网页功能以该账号当前可用内容为准。

## 功能

- **只在阅读界面显示**：切回文献列表自动隐藏，返回论文时恢复；不会挤占文献列表的信息面板。
- **真实网页侧栏**：聊天历史、模型选择和发送操作使用 ChatGPT 自己的网页界面。
- **解释选文**：选中文本后点击浮窗里的 `Ask ChatGPT`，或侧栏的「解释选文」。
- **总结全文**：读取当前 PDF 的可提取文字，填入网页输入框；不自动发送，也不静默截断原文。
- **保护草稿**：输入框已有内容时不会覆盖；新材料会复制到剪贴板备用。
- **保留聊天**：收起侧栏、切换文献列表不会销毁网页；提供返回、前进、刷新和新聊天。
- **可选 Chrome 登录连接**：仅在点击「接入 Chrome」后同步该 Chrome 配置中的 ChatGPT 站点 Cookie。

## 兼容性

| 项目 | 要求与验证范围 |
| --- | --- |
| Zotero | 10.0.x；已在 macOS 的 Zotero 10.0.3 验证主要功能 |
| 阅读方式 | Zotero 主窗口内的阅读标签页；独立阅读窗口尚未支持 |
| 文献 | PDF 全文与文字选区；扫描件、图片和公式像素不包含在文字提取结果中 |
| ChatGPT | 需要能正常访问 `chatgpt.com`；网站可能要求登录或验证 |
| Chrome | 仅复用登录时需要；扩展使用 Manifest V3，需手动加载 |
| Windows / Linux | 未进行实机验证，欢迎反馈；快捷键请使用系统对应的复制粘贴键 |

不兼容 Zotero 7/8/9。网站 DOM 或 Zotero 内部接口变化后，可能需要更新插件。

## 安装：先装 Zotero 插件

1. 打开 [Releases](https://github.com/mohui666/zotero-chatgpt-sidebar/releases/latest)，下载 `zotero-chatgpt-sidebar-1.1.4.xpi`。不要把 GitHub 自动生成的 `Source code.zip` 当作 Zotero 插件安装。
2. 打开 Zotero → **工具 → 插件**（英文界面可能显示 `Plugins` / `Add-ons`）。
3. 点击齿轮菜单 → **从文件安装插件 / Install Plugin From File…**，选择刚下载的 `.xpi`。
4. 如果 Zotero 提示重启，按提示重启。然后在 Zotero 主窗口中打开一篇 PDF。
5. 点击窗口右上角的 **GPT** 展开侧栏。文献列表页不显示这个入口，这是预期行为。

只需要普通网页登录的用户，可以直接在侧栏完成登录，Chrome 扩展不是必装项。若已有早期实验版，请先禁用旧版再安装，避免同时出现两套入口。

## 可选：复用 Chrome 中已有的登录

Zotero 与 Chrome 使用不同的浏览器存储，不能自动共享登录。下面的扩展把 **ChatGPT 站点会话**通过本机连接交给 Zotero；不需要粘贴 Cookie 或填写 API key。

1. 在希望使用的 **Chrome 配置**中打开 [ChatGPT](https://chatgpt.com/) 并确认已登录。
2. 从同一 [Release](https://github.com/mohui666/zotero-chatgpt-sidebar/releases/latest) 下载 `chrome-bridge-1.1.4.zip`，解压到一个会保留的文件夹。
3. 在 Chrome 地址栏输入 `chrome://extensions`，开启右上角「开发者模式」。
4. 点击「加载已解压的扩展程序」，选择解压后 **包含 `manifest.json` 的 `chrome-bridge` 文件夹**。不要选 ZIP，也不要选整个项目根目录。
5. 回到 Zotero 的 PDF 阅读页，在侧栏点击 **接入 Chrome**。
6. 本机连接页显示「已连接」后，回到 Zotero。侧栏会自动刷新，随后可以关闭连接页。

**如果默认浏览器不是 Chrome**：第 5 步可能在其他浏览器打开连接页。将那个 `http://127.0.0.1:临时端口/pair` 地址复制到已经安装扩展、已经登录的 Chrome 配置中打开即可。连接窗口有效期为 5 分钟；过期后重新点击「接入 Chrome」。无需更改默认浏览器。

**不要删除或移动已加载的扩展文件夹**，否则 Chrome 可能无法继续加载它。无需始终打开连接页，也无需持续运行额外的终端服务。

登录连接不是双向持续同步。Chrome 退出登录、网站使会话过期或要求额外验证时，可能需要重新连接或按网站正常流程验证。插件不会绕过验证码、登录限制或浏览器安全检查。

扩展权限、固定 ID、公开公钥的含义见 [Chrome 连接说明](chrome-bridge/README.md)。

## 日常使用

| 入口 | 用法 |
| --- | --- |
| **GPT** / 阅读器工具栏 **Ask GPT** | 展开侧栏；右上角 GPT 也可收起 |
| **解释选文** | 先在当前论文选一段文字，再点击；也可以直接点选区浮窗里的 `Ask ChatGPT` |
| **总结全文** | 提取当前 PDF 的全部可提取文字，生成中文总结请求并填入网页 |
| **网页发送按钮** | 检查材料和问题后再发送；插件不会替你自动发送 |
| **← / →** | 网页返回 / 前进 |
| **↻** | 刷新当前网页 |
| **+** | 打开新聊天；先处理当前未发送草稿 |
| **×** | 收起侧栏，保留当前网页 |
| 侧栏左边的分隔线 | 拖动调整宽度 |

当网页已有草稿时，插件保留原草稿，把新材料复制到剪贴板。把光标放到需要的位置，按 macOS 的 `⌘V` 或 Windows/Linux 的 `Ctrl+V` 插入。

收起和切换标签时保留当前网页；重启 Zotero 会尝试恢复最近的普通 ChatGPT 聊天地址。**未发送草稿不保证跨重启、刷新或新聊天保存。**

全文提取只包含文本。需要理解图表、扫描件或图片时，请 OCR，或在 ChatGPT 网页手动上传原 PDF。网站的输入长度与文件上传限制仍然适用，过长的论文可能需要自行拆分。

## 常见问题

| 现象 | 处理办法 |
| --- | --- |
| 文献列表没有 GPT 按钮 | 打开 Zotero 主窗口中的 PDF 阅读标签页；侧栏只在阅读界面显示 |
| 提示未找到连接扩展 | 确认在当前 Chrome 配置中已启用扩展，加载的是正确文件夹；回 Zotero 重新点「接入 Chrome」 |
| 连接页打不开或已经失效 | 保持 Zotero 运行，在 5 分钟内完成连接；重新点击「接入 Chrome」获取新地址，不要复用旧端口 |
| 连接后仍然要求登录 | 确认 Chrome 的同一配置里确实已登录；刷新侧栏，必要时按网站正常登录/验证流程操作 |
| 网页为空或加载失败 | 先确认同一电脑能访问 `chatgpt.com`，再点侧栏刷新；查看防火墙是否阻止本机回环连接 |
| 选文为空 | 在当前论文重新选文字，直接点击选区浮窗的 `Ask ChatGPT` |
| 提示材料已复制 | 网页未加载完成、已有草稿或编辑器结构变化；在输入框用粘贴快捷键插入 |
| 无法提取全文 | 确认当前附件是可提取文字的 PDF；扫描件需 OCR 或手动上传 |
| 窗口太窄 | 拖动侧栏分隔线，或扩大 Zotero 窗口；PDF 缩放由 Zotero 阅读器控制 |

## 数据与权限

- 仓库与安装包只包含程序、文档、许可证和合成测试数据；**不包含任何用户的 API key、Cookie、密码、账号会话、论文、截图、浏览器配置或私人文件**。
- 插件没有自己的模型 API、第三方中转服务或遥测。论文进入真实 ChatGPT 网页后，由该网站按其自身规则处理；不要把网页草稿等同于离线存储。
- 可选扩展只读取 `chatgpt.com` / `.chatgpt.com` 的 Cookie（包括 HttpOnly 登录会话），不读取 Chrome 保存的密码和浏览历史。
- 会话只经 `127.0.0.1` 交给本机 Zotero；不写入源码、URL、日志、剪贴板或会话导出文件。Zotero 会将导入的会话保存在自己的浏览器存储中。
- 本机连接限时 5 分钟，成功后关闭，接收端检查来源、Host、一次性令牌和 Cookie 域名。该机制信任当前操作系统和本机程序，不能隔离恶意本机进程。

更多边界和问题反馈方式见 [SECURITY.md](SECURITY.md)。

## 更新与卸载

- Zotero 插件配置了本仓库的更新清单；也可以随时从 Releases 下载新 `.xpi`，通过「从文件安装插件」更新。
- 手动加载的 Chrome 扩展不会从商店自动更新。下载新 ZIP，替换扩展目录后，在 `chrome://extensions` 点击该扩展的刷新按钮。
- 在 Zotero → 工具 → 插件中禁用/移除侧栏；在 Chrome 的扩展管理页移除连接扩展。
- **移除扩展不等于退出 ChatGPT 登录**。需要退出时，先在 Zotero 侧栏的 ChatGPT 网页中退出账号；不要把整个 Zotero 配置目录当作公开排错附件。

## 从源码构建

需要 Python 3.9+、Node.js 22+ 和 OpenSSL（发布内容检查使用）。没有 npm 依赖，不需要账号凭据或 `.env` 文件。

```sh
git clone https://github.com/mohui666/zotero-chatgpt-sidebar.git
cd zotero-chatgpt-sidebar
node core.test.cjs
node bridge.test.cjs
node bridge-server.test.cjs
python3 build.py
python3 scripts/verify_public.py
```

生成文件位于 `dist/`：Zotero `.xpi`、Chrome 扩展 `.zip`、`SHA256SUMS` 和 `updates.json`。压缩包使用固定文件清单与时间戳，避免混入本机文件，并可在相同 Python/zlib 环境下复现。

测试覆盖提示词完整性、Unicode、已有草稿保护、网页段落处理、连接请求校验、Cookie 范围和一次性令牌。浏览器登录与完整 UI 行为仍需实际 Zotero/Chrome 环境验证。

发布者更新版本后重新构建，把 `dist/updates.json` 复制到仓库根目录，并将构建出的 `.xpi`、`.zip`、`SHA256SUMS` 上传到相应版本的 GitHub Release。不要提交 `.env`、浏览器配置或真实会话作为测试数据。

## 开发参考与许可

[Zotero 10 开发文档](https://www.zotero.org/support/dev/zotero_10_for_developers)、[Zotero 插件开发](https://www.zotero.org/support/dev/client_coding/plugin_development)、[Chrome Cookies API](https://developer.chrome.com/docs/extensions/reference/api/cookies)。本项目直接使用 Zotero 自带的浏览器组件，不修改 ChatGPT 的安全响应头。

代码采用 [MIT License](LICENSE)。Zotero、ChatGPT 和 Chrome 的名称、服务、账号及其相关权利归各自权利人所有。
