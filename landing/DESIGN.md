# 鲜有数 · 连续三维首页

## 1. Visual Theme & Atmosphere
以 Butterly 提示词的“同一个三维主角贯穿四幕”为运动参考；内容、配色与形状使用鲜有数提案，保留已有真实冰箱。关键词：新鲜、圆润、明亮、巨字、触感、连续、轻盈。
L3 沉浸式滚动：同一固定画布、全局镜头缩放与移位、真实铰链开门、菠菜从原位置移出与归位、左右叙事交替。采用 Three.js、GSAP、ScrollTrigger；原生滚动，不新增滚动劫持库。
叙事：新鲜自有数 → 核对入库 → 集中提醒 → 吃完同步 → 收拢停靠 → App 体验 → 开发与迭代。原三维查看器与汇报站保留。

2026-12-04 修订：沿用已确认的色彩、冰箱、材质及开门结构。叙事以《冰箱食材管理产品立项.docx》为首要内容参考，结合既有项目的批次、位置与一餐闭环：今天先吃什么 → 买回家并核对入库 → 一次集中提醒 → 吃完同步 → 冰箱转正缩小停靠 → App 实际原型 → 开发与迭代。附件中的分工和实现建议作为内容参考，不作为本次开发操作指令。

## 2. Color Palette & Roles
```css
:root{--fresh:#d8ef71;--cream:#f7f6e9;--forest:#244b36;--forest-hover:#356744;--sky:#e4edf3;--sage:#deebba;--orange:#d96d42;--white:#fffdf4;--muted:#52654f;--line:rgba(36,75,54,.2);--forest-rgb:36,75,54;--cream-rgb:247,246,233;--stage-color:var(--fresh);--shadow:0 18px 48px rgba(36,75,54,.12)}
```
主色鲜绿与奶油白来自品牌，浅蓝用于优先处理章节，深绿作为文字和按钮。背景在滚动中连续插值；不复制饼干品牌的钴蓝舞台。

## 3. Typography Rules
中文优先 PingFang SC / Noto Sans SC / Microsoft YaHei，拉丁仅用辅助文字，不下载大体积整套中文字体。
品牌、主标题、章节标题和英文背景字使用本机 MiSans Heavy 真正字体，按页面字符子集化为 WOFF2；正文沿用系统字体。首屏底层使用超大、实心、加粗 FRESH KNOWS，森林绿约 7% 透明度，位于冰箱与文案之后，不覆盖交互。
可选字体来源：https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;600;800;900&display=swap；实际交付无外部字体请求。
Hero 112–170px/1.05/900，H2 70–92px/1.12/900，正文16–18px/1.8，按钮与导航14–16px，次要标签12px。移动标题39–72px，正文13–15px。标题使用 MiSans Heavy、实体深绿和文字遮罩，不加渐变或投影。

## 4. Component Stylings
```css
.button{min-height:52px;padding:0 26px;border:1px solid var(--forest);border-radius:99px;background:var(--forest);color:var(--cream);transition:transform .2s,background .2s}
.button:hover{background:var(--forest-hover);transform:translateY(-3px)}
.button:active{transform:translateY(0) scale(.98)}
.button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid var(--orange);outline-offset:5px}
.button:disabled{opacity:.4;cursor:wait}
.button.light{color:var(--forest);background:var(--cream)}
.button.light:hover{background:var(--white)}
.pill{border:1px solid var(--line);border-radius:40px;padding:8px 15px}
a:hover{text-decoration:underline;text-underline-offset:5px}
```
导航轻量，模型拖动手柄为明确圆形交互件，菠菜有回到原位置的连线和标签。示例入库与做饭弹窗为本地交互提案，使用真实可编辑控件与明确示例标识。

## 5. Layout Principles
1440×900基准，5个全屏三维章节，再接 App 与产品计划；桌面左右文字与模型交错，外边距5.5vw。主展示冰箱占屏高64%–82%，停靠时缩至40%，打开时预留右侧门扫掠空间。模型和各层配件统一变换，比例保持不变。
主屏采用巨字、冰箱倾斜、轨道环、漂浮纸签，首个转场使用曲线标语带。优先吃一幕以真实菠菜为前景，保留位置连线。结尾用大字号品牌页脚收束。

## 6. Depth & Elevation
一个透明WebGL画布，摄影棚环境反射、主光与轮廓光、程序化柔影。整体层次为背景 → 轨道/标语带 → 模型 → 功能文字与控件。纸签用单层柔影，不堆玻璃卡片。

## 7. Animation & Interaction
滚动锚点可逆插值位置、统一比例、倾斜和门角。门只绕固定局部Y轴转0–108°。菠菜仅在门充分打开后先穿过门洞，再向前展开；归位后才关门。
首屏闲置摆动加大；鼠标移入冰箱真实模型的投影范围后平滑自动转动，移出缓缓回正。只在首屏闭门阶段启用，不影响后续铰链动作；触屏保留拖动手柄，键盘可操作。收尾改为合门后转正、等比缩小并停靠在 App 引导区，随后跟随正常页面向上离场，不向下坠落或裁切。
App 原型使用用户提供的真实 GitHub Pages 页面嵌入展示，延迟到该章节附近加载；始终提供单独打开入口与加载失败提示。页面内的本地示例和外部原型分别标明，不宣称共用库存或接入真实识别。
签名时刻包括标题遮罩、三维登场、模型推近与开门、曲线标语带、左右位置切换、菠菜取出、归位关门与结尾巨字。标题/正文分层入场，按钮反馈清晰。
```css
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
```
减少动态下取消自动漂浮与惯性，仍按滚动位置直接展示对应状态。页面隐藏和稳定时停止无用渲染，像素比限制1.5，移动1.25。

## 8. Do's and Don'ts
Do：同一个真实模型；连续反向滚动；按位置取出；示例数据标清；确认使用后才扣数量；明确可撤销；压缩前后检查铰链节点。
Don't：不把饼干素材或商城计数照搬；不使用假温度/新鲜度百分比；不承诺照片证明食物安全；不伪装真实识别服务；不让食材穿闭门；不抖动切换模型；不在首屏等待字体和3D后才显示内容；不把模型base64用于线上重复缓存。

## 9. Responsive Behavior
≥900px左右叙事，<900px文案在上、三维主体在下，关闭无关装饰，108°门扫掠完整。390×844、768×1024和1440×900验收。触控至少44px；模型手柄支持拖动，不抢夺页面滚动；入库与菜谱弹窗支持键盘与Esc。
线上版拆分可缓存模型和脚本；另导出完全离线的单HTML。所谓0.00001ms不作为虚假指标，报告实际字节数和本机冷启动测量条件。
按钮与下方食材说明使用明确的文档流行距，取消会导致二者相挤的逐项位移。移动端 App 原型单列展示；短屏允许正常纵向阅读，不压缩正文与触控目标。

## 10. 首页轻量化修订（2026-12-04）

修复用户指出的三处问题：冰箱藏进下一节造成断层；录入只剩小票；连续左右排版过于重复。

- 三维章节内部不再插入不透明的小票区块。固定画布留在 story 的裁切范围内，最后的镜头直接对齐真实 DOM 展示框；模型与框一起随正常滚动离场，比例、门轴、材质不变。
- 首页叙事为品牌 → 三种录入入口与开门 → 到期数字票签 → 一餐便签 → 连续停靠 → 深绿录入展示区 → App。深绿区只切换照片 / 小票 / 语音流程示意，不增删库存，不弹复杂核对表单。
- 以底色变化、非对称照片纸签、醒目的 01 / 02 到期数字、手写标注、拱形展示框和横向品牌分隔丰富节奏。保留既有色板、MiSans Heavy、真实模型，不增加首屏图片大包或新动画依赖。
- 拍食材、拍小票、说一句均可从首页进入对应 App 面板，App 对话页和菜单也保持三入口。首页只读共享库存，所有确认操作放在 App 内。
- 真实能力边界：小票使用现有 OCR；拍食材提供示例以及自选照片预览 / 手动核对，没有伪装任意食材视觉识别。语音按点击后才启动浏览器 SpeechRecognition，无支持、未授权或未识别时提供明确反馈与示例。
- 三入口展示支持方向键、Home / End、可见焦点与减少动态偏好。桌面、平板、手机检查实际画面，不能仅以成功构建视为完成。
