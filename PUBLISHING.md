# GitHub Pages 发布

仓库：`jingjingtu/fresh-fridge-3d`。公开网站：`https://jingjingtu.github.io/fresh-fridge-3d/`。

## 构建与部署

`npm run build:pages` 生成 `landing/site/`，以 `/fresh-fridge-3d/` 为资源基础路径。模型、字体、App、下载入口、分享图与 OCR Worker 都从同一个项目路径加载。

同时构建 `/fresh-fridge-3d/model/`，发布本机 4186 的独立三维查看器。预览加载无损 Meshopt 副本，原始 GLB 另供下载。没有简化网格、量化或有损过滤；构建会解压后逐项验证顶点属性、三角面数量与朝向、节点变换，保持原始几何精度、材质、铰链和交互。所有脚本、样式、图标和模型下载地址均带独立子路径。原始 GLB 和可编辑 `.blend` 已保存在 GitHub 仓库，发布下载文件与原文件逐字节比对。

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

## 2026-12-04 首页修订

首页录入区改为轻量三选一流程展示；详细核对只在 App 内进行。三种入口都支持跳转至对应 App 面板。拍食材支持示例、真实照片选择与预览、手动补记（没有接入任意食材图像识别）；语音按用户点击后使用浏览器 Web Speech API，不支持或识别失败时可体验明确标注的示例。语音可能使用浏览器自己的在线服务，见 [SpeechRecognition 官方参考](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)。

冰箱结尾位置绑定页面中的停靠展示框，离场沿正常页面滚动，避免下一层背景遮住模型。原始 Blender / GLB / 查看器没有变动。

本轮追加了中央厨房开场：房间图片为用户“冰箱项目重启”项目已有素材的压缩副本（298,413B），不修改该项目。食材与抽屉使用原 GLB 独立节点，进门前先对齐，再沿深度放入；轨迹、抽屉随动与可逆滚动由 `tests/fridge-choreography.test.mjs` 采样验证。首屏播放可随时被手动滚动打断。房间计入首屏体积报告。

用户随后要求恢复清爽绿色首页：已按 647827d 恢复首屏与开门章节构图，房间背景不再引用或发布，首屏散落食材收起。最新的拍食材 / 语音 / 小票、实际小票 OCR、库存逻辑、开门入位、抽屉推进与连续停靠均保留。轨迹测试增加了画外入场覆盖。
