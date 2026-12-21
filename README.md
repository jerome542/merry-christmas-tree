<div align="center">

# 🎄 Merry Christmas · 我们的圣诞树

**一棵挂着三张专属照片、挥手就能控制的 3D 粒子圣诞树。**

[🌐 打开线上圣诞树](https://jerome542.github.io/merry-christmas-tree/) · [🎬 自动演示模式](https://jerome542.github.io/merry-christmas-tree/?demo=1)

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live-d4af37?style=flat-square&logo=github&logoColor=white)](https://jerome542.github.io/merry-christmas-tree/)
[![Three.js](https://img.shields.io/badge/Three.js-r160-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![MediaPipe](https://img.shields.io/badge/MediaPipe-Hand%20Tracking-00897b?style=flat-square)](https://developers.google.com/mediapipe)
[![License](https://img.shields.io/badge/License-MIT-d4af37?style=flat-square)](LICENSE)

![圣诞树预览](assets/og-image.jpg)

</div>

## ✨ 这棵树有什么

- **午夜蓝 + 香槟金**：1500 个圣诞装饰、2000 粒金尘与 1000 片飘雪组成会呼吸的 3D 圣诞树。
- **双手势控场**：握拳收树、张开手掌炸成星云、捏合居中打开照片。
- **三张照片轮换**：每次捏合依次切换下一张照片，切换时不会重复同一张。
- **艺术字延迟浮现**：照片飞到正中央并稳定后，金色花体 `Merry Christmas!` 才缓缓淡入上浮。
- **圣诞氛围**：顶部双层彩灯与垂坠水晶、虚焦暖色灯斑、松枝剪影、半透明玻璃挂球和轻摆挂饰。
- **手机/桌面适配**：电脑横屏和手机竖屏分别排版，照片不会重叠或超出屏幕。
- **一键导出**：点 `Save Image` 保存干净的成品图。

## 🎮 操作方式

| 手势 / 操作 | 效果 |
| --- | --- |
| ✊ 握拳 | 粒子聚合成圣诞树，照片与文字收进树内 |
| 🖐️ 张开手掌 | 炸裂成星云，三张照片分别停在左上、右上、下方 |
| 🤏 捏合手指 | 居中放大下一张照片；稳定后艺术字缓缓出现 |
| 鼠标拖动 / 单指拖动 | 旋转视角 |
| 滚轮 / 双指缩放 | 缩放画面 |
| 桌面按 `T` / `S` | 切换聚成树 / 散开 |
| 桌面按 `H` | 隐藏全部界面，方便截图或录屏 |
| 桌面按 `D` | 查看手势识别数值 |

> 打开页面会先展开操作提示；提示显示期间不启动摄像头、不识别手势，圣诞树保持闭合。点击“开始”后才开始识别。

## 💻 本地预览

需要 Node.js。在项目目录运行：

```powershell
node serve.cjs
```

打开 `http://localhost:8000` 即可。不要直接双击 `index.html`，摄像头与 ES Modules 需要 HTTP/HTTPS 环境。

## 🖼️ 照片与字体

- 照片位于 `images/memory-01.jpg`、`memory-02.jpg`、`memory-03.jpg`，由 `images/manifest.json` 控制顺序。
- 替换照片时保持文件名不变即可；建议 3:4 竖图、每张 1MB 以内。
- 艺术字使用 SIL OFL 开源字体 **Great Vibes**（本地使用附带字体，GitHub Pages 上从 Google Fonts 加载）。

## 🧱 项目结构

```text
index.html          页面入口
css/style.css       界面、彩灯、教程与装饰样式
js/
  main.js           启动流程与渲染循环
  photos.js         照片加载、相框、艺术字纹理
  particle.js       树形 / 散开 / 聚焦三种运动状态
  gestures.js       MediaPipe 手势识别与轮换逻辑
  topLights.js      顶部多层彩灯生成
  scene.js / tree.js / snow.js / demo.js / ui.js
assets/
  decor/            松枝剪影 SVG
  fonts/            Great Vibes 艺术字字体
images/             三张专属照片与 manifest
```

## 🙏 致谢

本项目基于 [Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo)，遵循原项目 MIT License，详见 [LICENSE](LICENSE)。

> 这是公开网页，任何拿到链接的人都能查看和保存照片；请只放愿意公开的照片。

<div align="center">

**Merry Christmas! 🎅🎄**

</div>
