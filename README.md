# AI 生图档案馆

## GitHub 位置

- 公开提示词图鉴源码仓库：[ThursDayCrow/ai-image-prompt-gallery](https://github.com/ThursDayCrow/ai-image-prompt-gallery)
- 已发布网站：[thursdaycrow.github.io/ai-image-prompt-gallery](https://thursdaycrow.github.io/ai-image-prompt-gallery/)

这是 AI 生图档案馆的外部发布源：公开层包含真实成图、完整提示词、系列版本关系和筛选标签；灵感集、原图解析与私人备注不进入公开构建包。

## 数据边界

- `dist/`：公开档案馆页面与公开成图示例。
- `functions/api/inspiration/`：受保护层的服务端鉴权与私有对象读取接口。
- 私有 R2：保存灵感集 JSON、原始灵感图、解析内容和私人备注；仓库不保存访问密钥或私有素材。
- `Google Drive`：保存完整原始备份，不作为公开页面的数据源。

访问密钥通过 `INSPIRATION_KEYS` 运行时变量配置；访客记录应包含 `id`、`hash`、`role: "visitor"`、`scope: "reader"` 和必填的 `expiresAt`，也可用 `revoked: true` 立即撤销。可在建设人本地运行 `node scripts/generate-visitor-key.mjs 7` 随机生成一个七天访客密钥；只把输出中的 `record` 放入运行时密钥，把明文 `key` 通过私下渠道交给访客，不放在前端、URL、GitHub 或 `localStorage`。会话由 `INSPIRATION_SESSION_SECRET` 签名，并使用不超过密钥剩余有效期的短期 HttpOnly Cookie。

建设人不使用访客密钥。`POST /api/inspiration/owner` 要求 Cloudflare Access 注入的身份断言和 `INSPIRATION_OWNER_EMAILS` 白名单，产生 `role: "owner"` 的独立会话；公开页面不能把建设人与普通访客混用，也不能通过前端隐藏按钮实现所有者权限。

## 发布

公开层可以用 GitHub Pages 的 workflow 发布 `dist/`。若要同时启用受保护层，应使用 Cloudflare Pages/Workers，并绑定 `INSPIRATION_BUCKET` R2 桶，再配置运行时密钥。

GitHub Pages 只承载公开层；它不会执行 `functions/` 中的服务端鉴权代码。
当前公开地址因此只展示公开成图与提示词；制作人入口和访客密钥接口需在 Cloudflare Pages/Workers 运行时启用后才会生效。

