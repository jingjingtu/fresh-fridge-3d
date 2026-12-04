# 鲜有数 · Fresh Fridge 3D

独立复古冰箱三维预览。所有源文件、模型、参考分析和验证证据均位于本目录；没有接入或修改原有鲜有数汇报网站。

本地地址：**http://127.0.0.1:4186/**

线上地址：**https://jingjingtu.github.io/fresh-fridge-3d/model/**

线上页使用相同查看器，加载原始模型的无损 Meshopt 副本；没有减少面数或量化顶点。构建时逐个验证全部顶点属性、三角面与朝向、节点变换。支持所有旋转、缩放、门角度、食材和完整动画操作。页脚仍可直接下载原始 GLB，可编辑 Blender 文件位于本仓库 `blender/fresh-fridge.blend`。

## 打开预览

```sh
cd fresh-fridge-3d
npm install
npm run dev
```

固定端口 4186，避免占用原网站的 4173。依赖保存在 package-lock.json 中。网页不依赖外部 CDN、远程字体或图片服务。

## 交付文件

- `blender/fresh-fridge.blend`：可编辑场景，独立门、固定铰链、内胆、五金、食材与摄影棚；包含原生开关门关键帧动画。
- `public/models/fresh-fridge.glb`：网页使用的 glTF 2.0 二进制三维模型，保留全部独立节点。
- `blender/build_fridge.py`：确定性的 Blender Python 自动建模与渲染脚本。
- `renders/fridge-closed.png`、`fridge-half-open.png`、`fridge-open.png`：Blender Cycles 实际渲染。
- `references/`：FFmpeg 视频抽帧、品牌参考图及分析。
- `src/main.js`、`src/style.css`：Three.js、GSAP 和独立预览界面。
- `qa/`：模型格式校验、采样几何检查、网页交互记录和截图。

## 预览操作

拖动旋转，滚轮/双指缩放；水平方向可完整 360° 旋转。支持打开、关闭冰箱，两扇门分别开关，0–108° 开合角度调节，七组食材飞出/归位，完整动画播放/停止，一键重置。

经典、正面和背面视角可快速切换，也可开启自动环绕。双击模型开关门；模型画布获得焦点后，空格/回车开关门，R 重置，+/- 缩放。

## 结构与动画

箱体、内胆、背部冷凝管、玻璃隔板、抽屉和门内架均为真实网格。食材包括带果梗的番茄、独立曲面与叶脉的菠菜、非对称鸡蛋与蛋托、旋转体玻璃奶瓶、酸奶罐、胡萝卜和柠檬。

`Door_Main_Pivot` 与 `Door_Freezer_Pivot` 是固定铰链节点，位置分别为 glTF 坐标 `[0.69, 0.91, 0.555]`、`[0.69, 1.985, 0.555]`，只绕局部 Y 轴旋转。每组铰链具有固定支臂、独立活动页片、交替轴套及轴销，轴套有真实通孔，内孔半径 11.8mm、销半径 10.5mm。门板、把手、密封条和门架属于各自门的子树，不进行形变或动画缩放。

动画通过确定的路径参数控制，支持中途打断和反向归位。关门和重置会先等待食材归位；抽屉先滑出，胡萝卜抬起后再飞向展示位置，归位时反向执行。所有食材在整个动画中保持同一网格和材质。

原生模型保留独立对象以方便编辑。网页加载后仅在同一个刚性分组内按材质合批，减少绘制调用，不跨越门轴或食材分组。网页透明隔板采用透明 PBR 材质，关闭实时折射二次渲染；Cycles 渲染保留折射。两种渲染器的照明与色调映射存在正常差异。

## 重新生成

本次使用 Apple Silicon Blender 4.5.3 LTS，项目内工具位于 `tools/Blender.app`，没有改动系统应用目录。Cycles 使用 Apple M2 Metal GPU，96 samples、去噪、1400×1400 输出；无 Metal 时建模脚本回退 CPU。

```sh
./scripts/build-model.sh
./scripts/build-model.sh -- --no-render
npm run check:model
node scripts/validate-glb.mjs
npm run build
```

可通过 `FRIDGE_BLENDER` 指定其他 Blender 可执行文件。模型里的中文字形来自本机 Arial Unicode 字体并已转换为网格，打开交付文件不需要字体依赖。

## 验证边界

几何检查对 0–108° 门角度按 3° 采样，并对食材往返路径按 2% 进度采样，检查门与箱体、食材与结构、食材与抽屉、食材之间的三角面相交。它是可视化资产的离散几何检查，不等同于连续碰撞证明或制造工程认证。

参考视频只提供外观建模过程；内胆、分区和铰链由本项目补充设计。品牌徽标、便签和配色为结合品牌图的再设计，未将参考图贴在门面冒充三维模型。
