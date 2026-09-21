# Chrome 本机连接扩展

这是 Zotero ChatGPT Sidebar 的**可选**组件，用于把当前 Chrome 配置中的 ChatGPT 登录会话交给本机 Zotero。普通侧栏网页登录不需要这个扩展。

## 安装与连接

1. 下载项目 Release 中的 `chrome-bridge-1.1.4.zip`，解压并保留文件夹。
2. 在已登录 ChatGPT 的 Chrome 配置中打开 `chrome://extensions`，开启「开发者模式」。
3. 选择「加载已解压的扩展程序」，选中包含 `manifest.json` 的 `chrome-bridge` 文件夹。
4. 在 Zotero 主窗口的 PDF 阅读页展开 GPT 侧栏，点「接入 Chrome」。
5. 本机页显示「已连接」后返回 Zotero，侧栏会刷新。连接页可以关闭。

如果连接页在其他浏览器打开，将其 `http://127.0.0.1:临时端口/pair` 地址复制到这个 Chrome 配置中。连接有效期为 5 分钟，过期后从 Zotero 重新发起。

本公开版的固定扩展 ID 为 **`fbmcpegebikianhebnafojhhepboghaj`**，与 `content/bridge-config.js` 配套。使用其他构建或修改公钥时，必须同时更新接收端配置。早期个人实验版的 ID 不同，不能混用接收端与扩展。

## 为什么 manifest 中有一个 key？

`manifest.json` 的 `key` 字段是**公开的 RSA 公钥**，仅用于让 Chrome 在不同电脑加载扩展时生成相同的扩展 ID；它不是 ChatGPT API key、Cookie、账号令牌或私钥。此公开版使用单独生成的项目公钥，私钥不保存、不发布。参见 [Chrome 官方说明](https://developer.chrome.com/docs/extensions/reference/manifest/key)。

无需把你自己的任何 key 填进去，也不要把浏览器导出的 Cookie 放进源码。

## 权限和数据流

| 权限 | 用途 |
| --- | --- |
| `cookies` | 读取 ChatGPT 站点 Cookie，包括 HttpOnly 会话 |
| `https://*.chatgpt.com/*` | 允许访问 ChatGPT 站点范围；代码进一步仅接受根域 `chatgpt.com` / `.chatgpt.com` |
| `http://127.0.0.1/*` | 将会话直接交给本机 Zotero 临时监听端口 |
| `externally_connectable` 的回环来源 | 接收本机配对页的连接请求 |

它不读取保存的密码、浏览历史或其他站点 Cookie；没有定时同步、页面脚本注入或遥测。分区 Cookie 不会导入。

Zotero 检查来源、Host、一次性令牌和有效期，成功后关闭本机监听。该机制信任本机操作系统及程序；固定扩展 ID 和回环地址不能对抗恶意本机进程。只在你信任的电脑上使用，并只打开自己刚从 Zotero 发起的配对页。

连接后，Cookie 保存在 Zotero 的浏览器存储中。Chrome 退出登录和会话轮换不会持续同步；移除这个扩展也不会自动清除 Zotero 中已有的登录，请在侧栏网页正常退出账号。

全部扩展逻辑位于 `background.js`；本机接收端是 Zotero 插件的 `content/chrome-bridge.js`。完整用法与故障排查见 [项目 README](https://github.com/mohui666/zotero-chatgpt-sidebar#readme)。
