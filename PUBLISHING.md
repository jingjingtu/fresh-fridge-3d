# GitHub Pages 发布

仓库：`jingjingtu/fresh-fridge-3d`。公开网站：`https://jingjingtu.github.io/fresh-fridge-3d/`。

## 构建与部署

`npm run build:pages` 生成 `landing/site/`，以 `/fresh-fridge-3d/` 为资源基础路径。模型、字体、App、下载入口、分享图与 OCR Worker 都从同一个项目路径加载。

`.github/workflows/pages.yml` 在 `main` 更新后自动运行：依赖安装 → 日期/小票/库存测试 → 构建 → 资源路径检查 → 发布。GitHub Pages 使用 GitHub Actions 作为构建来源。

## 线上与本机版

- 线上图片识别采用浏览器 Tesseract.js Worker，简体中文识别模型支持小票文字与数字。所有 Worker、WASM 和语言资源与站点一起发布，无 OCR API 密钥；照片留在当前设备。
- 示例小票直接使用已标明的示例文字，方便快速体验。上传自己的图片会实际运行 OCR；首次使用才下载识别资源，并显示识别进度。
- 网页支持 JPG、PNG、WebP；HEIC 请先转 JPG。未知或模糊食材仍需要人工核对，不会猜到期日。
- 本机 `4188` 版本仍可使用 macOS Vision；它不是线上依赖。原报告站点与原 3D 查看器保持独立。
- 提醒为产品交互预览，不包含手机系统通知后台。库存只保存在各自浏览器，不上传或跨用户共享。

首屏 3D、字体与脚本不包括 OCR 资源；识别资源仅在用户上传照片后才下载。GitHub Pages 的实际缓存/压缩由平台决定，不使用本机服务的压缩字节数承诺公网速度。

## 验证

```sh
npm test
npm run build:pages
node scripts/check-pages-build.mjs
npm run preview:pages
```

本地预览地址 `http://127.0.0.1:4190/fresh-fridge-3d/` 与线上使用相同子路径及纯静态识别方式。原 .blend、GLB 和 Blender 渲染文件保持原校验值。
