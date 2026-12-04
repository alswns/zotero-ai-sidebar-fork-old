# 数据与安全边界 / Data and security boundaries

> **Zotero AI Sidebar fork note:** the text below was written for ChatGPT only. In this fork, “ChatGPT” generally means the AI site selected in preferences (ChatGPT, Claude, Gemini, Perplexity, Copilot or a custom https site). The Chrome bridge handles only the root domains `chatgpt.com`, `claude.ai` and `perplexity.ai`, one site per connection.


## 发布内容

公开源码和 Release 安装包只包含程序、说明、许可证与合成测试数据。构建脚本使用显式文件清单；`scripts/verify_public.py` 检查常见凭据格式、私人路径、敏感文件名、公钥类型及压缩包清单。检查不能代替人工审查，也不等于第三方安全审计。

Chrome manifest 的 `key` 是公开公钥，用于固定扩展 ID，不是用户密钥。项目不需要 OpenAI API key；不要添加 `.env`、真实 Cookie、令牌或账号文件。

## 论文与聊天

点击解释选文或总结全文，会读取当前文献的相应文字并放入 ChatGPT 网页编辑器。不会修改论文、标注或笔记，不会自动点击网页发送按钮。文字可能因输入回退进入系统剪贴板。

ChatGPT 页面自身是在线服务；输入草稿的保存、内容处理和发送后的使用方式由网站决定。本插件没有另建模型 API、中转服务器或遥测。论文文字缓存仅在插件运行内存中，最多保留三篇；网站草稿或聊天历史可能另行持久化。

## Chrome 登录连接

此功能可选，并授予扩展读取 ChatGPT 站点 Cookie 的能力，包括能代表登录状态的 HttpOnly Cookie。只在用户从 Zotero 发起连接后进行传输，不持续同步。

- 扩展只把根域 `chatgpt.com` / `.chatgpt.com` 的非分区 Cookie 发往请求配对的本机回环端口。
- Zotero 监听 `127.0.0.1` 的临时端口，默认 5 分钟超时，成功后关闭。
- 接收端检查 Host、扩展 Origin、一次性随机令牌、Cookie 属性和域名。
- 接收端不回显 Cookie，也不将会话写入日志、URL、剪贴板或导出文件。
- 导入后，会话由 Zotero 浏览器 Cookie 存储和 ChatGPT 管理。移除插件不保证删除既有登录。

**信任边界是本机，而不是一个经过认证的操作系统进程。** 回环地址、Origin 和随机令牌可以约束普通网页请求，但不能保证防御拥有本机执行能力的恶意程序。其他本机程序可能模拟配对端点或请求；不要在不受信任的电脑上使用此功能。项目未声称提供安全沙箱或完整的浏览器身份认证。

本项目不会绕过验证码、网站验证、证书警告或网页安全响应头。

## 反馈问题

公开 Issue 中只提供最小复现步骤、系统/应用版本、去敏的错误信息。不要上传 Cookie、访问令牌、浏览器配置、Zotero 配置数据库、私人论文或包含账号信息的截图。

若 GitHub 项目的 Security 页面提供私密漏洞报告入口，请通过该入口报告可利用的漏洞；否则先提交不含攻击细节或敏感数据的联系请求。不要将真实会话作为示例。
