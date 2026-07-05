# Warmth Site

一个给自己看的温柔收藏站。

现在这版包含：

- `球体视图`：图片、文字、链接贴在可旋转的 3D 球面上
- `平铺视图`：保留原来的小卡片总览
- `标签筛选` 和 `类型筛选`
- `本地模式`：没配云端时，内容先保存在浏览器里
- `Supabase 模式`：配好后，内容会同步到数据库和图片存储
- `Vercel` 友好：适合直接部署成公开网站

## 本地开发

```bash
npm install
npm run dev
```

默认地址：

```bash
http://localhost:3003
```

如果只是看效果，不配置 `Supabase` 也能跑。

## 环境变量

复制一份 `.env.example` 为 `.env.local`：

```bash
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
VITE_SUPABASE_BUCKET=warmth-media
```

说明：

- `VITE_SUPABASE_URL`：Supabase 项目地址
- `VITE_SUPABASE_ANON_KEY`：前端可公开使用的匿名 key
- `VITE_SUPABASE_BUCKET`：图片存储桶，默认是 `warmth-media`

如果这几个变量没有配置，网站会自动退回本地模式。

## Supabase 配置

### 1. 创建项目

去 Supabase 新建一个项目。

### 2. 建表和策略

把下面这个文件里的 SQL 复制到 Supabase SQL Editor 执行：

- [supabase/schema.sql](./supabase/schema.sql)

它会创建：

- `entries` 表
- 公开读取策略
- 登录用户只能管理自己内容的策略
- `warmth-media` 存储桶
- 存储桶的公开读取和私有写入策略

### 3. 开启认证

在 Supabase 后台打开 `Authentication`。

建议先用最简单的邮箱密码登录：

- `Email` provider 开启
- 如果你想更顺手测试，可以先关闭邮箱确认

这样你注册之后就能直接登录上传。

## 数据结构

`entries` 表里每条内容大致是这些字段：

- `id`
- `user_id`
- `type`
- `title`
- `content`
- `link_url`
- `image_url`
- `tags`
- `created_at`

其中 `type` 目前支持：

- `image`
- `text`
- `link`

## 上传逻辑

### 没有配置 Supabase

- 内容保存在浏览器本地
- 换设备看不到
- 适合做原型和调样式

### 配置了 Supabase

- 图片上传到 `Supabase Storage`
- 文字、链接、标签写入 `entries` 表
- 手机和电脑访问同一个网站时会看到同一份内容
- 上传前需要先登录

## Vercel 部署

### 1. 推到 GitHub

把这个项目推到你自己的 GitHub 仓库。

### 2. 导入到 Vercel

在 Vercel 里：

1. `Add New Project`
2. 选择你的 GitHub 仓库
3. Framework 选择 `Vite`

### 3. 配环境变量

把这几个变量填到 Vercel 项目里：

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_SUPABASE_BUCKET`

### 4. 部署

Vercel 会自动构建。

构建命令默认就是：

```bash
npm run build
```

输出目录是：

```bash
dist
```

部署完成后，你会得到一个公网地址：

```bash
https://your-project.vercel.app
```

这样手机和电脑都能访问。

## 目前还没做的

- 删除内容
- 编辑内容
- 头像 / 用户资料
- 更精细的管理员权限
- 更像“地球纹理”的球面排布
- 前端包体积优化

## 建议的下一步

如果你要把它真正长期用起来，建议按这个顺序继续：

1. 在 Supabase 跑 `schema.sql`
2. 填 `.env.local`
3. 本地登录和上传测试
4. 部署到 Vercel
5. 再继续做编辑/删除/更漂亮的球体排布
