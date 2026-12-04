# 鲜有数 · Fresh Knows 3D

**[打开线上首页](https://jingjingtu.github.io/fresh-fridge-3d/)** · **[独立三维模型预览](https://jingjingtu.github.io/fresh-fridge-3d/model/)** · **[独立体验 App](https://jingjingtu.github.io/fresh-fridge-3d/app/?view=single)**

拍一下，说一句，或拍张小票。轻松记下来，到期心里有数。

这是独立开发的品牌产品首页：Blender Python 创建可编辑复古冰箱，Three.js 加载真实 GLB，GSAP 驱动连续缩放、固定铰链开关门、食材驶出与归位。包含 MiSans Heavy、响应式排版和可实际操作的 App 演示。

## 核心体验

- 拍食材与语音：独立可见的入口，首页可轻量切换流程示意；App 可选照片预览、手动补记，或使用支持的浏览器语音输入，始终有明确的示例入口。
- 小票拍照：浏览器内实际识别照片，整理为可编辑食材清单，整批确认入库；示例小票可直接体验。
- 到期提醒：显示“还有 N 天到期 / 今天到期”，未知日期保留待核对。吃完同步清单，可撤销。
- 相同库存：首页与 App 共用当前浏览器库存。提醒时间可调整，刷新保留，支持重置演示。
- 绿色品牌开场：清爽的两行标题与同一个真实三维冰箱。开门后食材依次放入层板，胡萝卜入抽屉后一起推进；随后有独立的一屏完整展示。自动播放停在“新鲜，都收好了”，继续滚动后才进入到期提醒；也可滚动控制与倒放。
- 真实三维：固定双门铰链、内胆、隔板、门内架、抽屉和食材。支持滚动动画、悬停自动旋转和拖动。

线上版是可交互演示；系统锁屏通知尚未接入。食品到期日需核对包装，不能从小票购买日期猜测。小票照片在当前设备内读字，不提交到外部图像识别服务。拍食材的任意照片识别尚未接入；实际语音由浏览器提供，可能使用其在线语音服务。首次识别会按需下载识别资源，首页不预加载它们。

## 本地运行

需要 Node.js 22 或更新版本。

```sh
npm ci
npm run build:pages
npm run preview:pages
```

打开 `http://127.0.0.1:4190/fresh-fridge-3d/`。它使用与 GitHub Pages 相同的项目路径和浏览器 OCR。

原 Mac 本机版可运行 `npm run build:home`、`npm run preview:home`，地址 `http://127.0.0.1:4188/`；自己的图片由 macOS Vision 识别，需要编译 `scripts/receipt-ocr.swift`。原独立三维查看器使用 `npm run dev`，地址 `http://127.0.0.1:4186/`。

## 验证与自动发布

```sh
npm test
npm run build:pages
node scripts/check-pages-build.mjs
```

推送到 `main` 后，GitHub Actions 自动测试、构建并发布 GitHub Pages。发布目录为 `landing/site/`；它在构建时生成，未把依赖、运行工具或本机缓存提交到仓库。`model/` 同时发布本机 4186 的原独立查看器，加载保留完整网格的无损 Meshopt 副本，并提供原始 GLB 下载；首页和 App 地址不变。

## 文件

- `landing/`：首页、共享录入/库存逻辑、App、本地提案副本与自查报告。
- `blender/fresh-fridge.blend`：可编辑原始场景。
- `blender/build_fridge.py`：自动建模脚本。
- `public/models/fresh-fridge.glb`：原始网页模型。
- `public/landing-assets/fresh-fridge.meshopt.glb`：首页压缩模型，约 927 KB，比原始 GLB 小 91.1%。
- `renders/`：Blender 实际渲染。
- `src/`：独立三维查看器；使用方法见 [MODEL.md](MODEL.md)。
- `.github/workflows/pages.yml`：自动发布。

本项目保留原始模型、材质与铰链结构，没有修改既有鲜有数汇报网站。App 基于用户提供的 [冰箱搭子原型](https://zhaizhiqiang1993-art.github.io/fridge-buddy-showcase/) 本地整合。

首页适配大屏汇报：核心正文在桌面使用 24–28px，精简重复小字，补充说明可展开；App 演示聚焦一部放大的手机。食材入位、抽屉推进后有完整静止展示，自动播放在此结束，继续滚动才进入提醒章节。

依赖及素材来源见 [THIRD_PARTY.md](THIRD_PARTY.md)。
