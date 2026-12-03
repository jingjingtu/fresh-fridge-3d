# Fresh Fridge 3D · 设计规范

## 1. Visual Theme & Atmosphere
独立产品模型鉴赏室。奶油白复古冰箱、大圆角双门、镀铬横把手为视觉主角。
参考视频决定体量与五金，品牌图决定奶油白、浅蓝、鲜绿的温柔材质语言。
交互采用 L3 实时三维，依赖 Three.js + GSAP；这是单屏模型查看器，采用轨道相机、铰链旋转和食材编舞，不添加滚动叙事。

## 2. Color Palette & Roles
```css
:root {
 --bg: #f4f3ef; --surface: #ffffff; --surface-alt: #eaece5;
 --surface-hover: #edf0e4; --border: #dcded5; --border-hover: #b4bda1;
 --text: #28362c; --text-secondary: #626e63; --text-tertiary: #727c71;
 --accent: #d5ec8a; --accent-hover: #c4df71; --blue: #dceaf1;
 --success: #52743f; --error: #a24935; --warning: #926b35;
 --bg-rgb: 244,243,239; --accent-rgb: 213,236,138; --text-rgb: 40,54,44;
 --shadow: 0 12px 40px rgba(40,54,44,.06);
}
```
颜色由 CSS 变量管理。Three.js 材质来自 GLB，灯光以中性和微暖为主，不更换模型材质。

## 3. Typography Rules
```css
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap');
body { font-family: 'Noto Sans SC', 'PingFang SC', sans-serif; line-height: 1.7; letter-spacing: .02em; }
```
页面部署后不依赖字体网络加载，实际优先本机 PingFang SC；上面 URL 为可选字体来源。
主标题 56px/1.24/600，移动端 34px；面板标题 20px/600；正文 16px；按钮和标签 14px；次要元数据 12px。
不对文字使用渐变、投影或持续闪动；不使用装饰性英文长段落。

## 4. Component Stylings
```css
button { color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: 13px; min-height: 46px; cursor: pointer; transition: background .2s, transform .2s; }
button:hover { background: var(--surface-hover); border-color: var(--border-hover); }
button:active { transform: translateY(1px); }
button:focus-visible, input:focus-visible, a:focus-visible { outline: 3px solid var(--accent-hover); outline-offset: 4px; }
button:disabled { opacity: .42; cursor: wait; }
.primary { background: var(--accent); }
.primary:hover { background: var(--accent-hover); }
.panel { background: var(--surface); border: 1px solid var(--border); border-radius: 24px; box-shadow: var(--shadow); }
a { color: var(--text-secondary); text-decoration: underline; text-underline-offset: 4px; }
a:hover { color: var(--text); }
a:active { opacity: .7; }
.badge { color: var(--success); background: var(--surface-alt); border-radius: 99px; padding: 5px 12px; }
```
顶部品牌区、紧凑使用提示、右侧控制面板、底部视角条。状态只展示实际门角度、食材状态和播放进度。

## 5. Layout Principles
桌面满屏，高度至少 760px，外边距 40px，右侧面板 290px；模型区域占可用空间约 70%。
背景采用柔和摄影棚环境和接触阴影；模型不被文字遮挡。间距梯度为 8/12/16/24/32/48px。
```css
.workspace { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 24px; }
```

## 6. Depth & Elevation
网页卡片低对比边框和单层柔影。模型用 HDR 摄影棚反射、主光、轮廓光、地面柔影体现深度。
冰箱表面有光泽清漆，铬件保持光滑，食品材质统一为细腻写实的风格化处理。

## 7. Animation & Interaction
铰链只绕固定竖轴旋转，门体不缩放、不变形。最大角度 108°，两扇门可单独控制。
食材先沿各自通道驶出门洞，再展开到悬浮位置；归位沿原路径反向执行；关门自动等待食材归位。
```js
gsap.to(pivot.rotation, { y: angle, duration: 1.4, ease: 'power2.inOut' });
```
页面一次性淡入，按钮轻微位移，进度条随播放更新。用户手动旋转会停止自动环绕。
```css
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
```
减少动态偏好下停用持续悬浮，开关门使用较短且连续的插值。

## 8. Do's and Don'ts
Do：保持参考比例；保留真实中空内胆；全部食材使用三维曲面；门配件跟随门轴；按模型实际加载状态启用控件。
Don't：禁止图片冒充模型；禁止动画缩放门体；禁止替换开关门贴图；禁止任意位移铰链；禁止门关闭时飞出食材；禁止食材未归位直接关门；禁止默认自动播放干扰验收；禁止修改原汇报网站。

## 9. Responsive Behavior
桌面 >1100px 右侧控制，768–1100px 面板 260px；<768px 模型在上、控制在下，完整纵向滚动。
所有触摸目标至少 44px。模型支持单指旋转、双指缩放；极角保留地面以上合理范围，水平方向完整 360°。
```css
@media (max-width: 767px) { .workspace { grid-template-columns: 1fr; } .panel { width: 100%; } }
```


## 首页 V3 自查定稿 · 2026-12-04
保留复古 3D 冰箱、固定铰链、荧光青柠 / 奶油 / 森林绿、MiSans Heavy 与底层 FRESH KNOWS。信息顺序改为品牌 → 小票拍照整批录入 → 真实冰箱分区 → 明确剩余天数 → 吃完同步 → App 实操 → 立项与验证。
小票先生成可编辑清单，用户确认才入库；购买日与到期日分开，未知到期日待核对。每天汇总提醒必须显示“还有 N 天到期 / 今天到期”，已过期单列。当前提醒是样式预览，不假称已发送系统通知。App 基于用户提供的原型本地整合，图片压缩、按需加载，与首页共享库存。
竞品已存在小票识别、临期提醒；差异表述限于整批核对、倒计时、吃完同步与位置线索组成的体验，不宣称功能独有或编造提升数据。
