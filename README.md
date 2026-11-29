# AI 生图档案馆

这是 AI 生图档案馆的外部发布源：公开层包含真实成图、完整提示词、系列版本关系和筛选标签；灵感集、原图解析与私人备注不进入公开构建包。

## 数据边界

- `dist/`：公开档案馆页面与公开成图示例。
- `functions/api/inspiration/`：受保护层的服务端鉴权与私有对象读取接口。
- 私有 R2：保存灵感集 JSON、原始灵感图、解析内容和私人备注；仓库不保存访问密钥或私有素材。
- `Google Drive`：保存完整原始备份，不作为公开页面的数据源。

访问密钥通过 `INSPIRATION_KEYS` 运行时变量配置；会话由 `INSPIRATION_SESSION_SECRET` 签名，并使用短期 HttpOnly Cookie。密钥不放在前端、URL、GitHub 或 `localStorage`。

## 发布

公开层可以用 GitHub Pages 的 workflow 发布 `dist/`。若要同时启用受保护层，应使用 Cloudflare Pages/Workers，并绑定 `INSPIRATION_BUCKET` R2 桶，再配置运行时密钥。

GitHub Pages 只承载公开层；它不会执行 `functions/` 中的服务端鉴权代码。
