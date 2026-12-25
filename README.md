# Aurora Noël · 极光圣诞树（高定复刻与增强版）

基于 MIT 开源项目 [Aurora Noël](https://github.com/EggPackage/aurora-noel)（`Copyright (c) 2026 wdaaaa`，详见 [LICENSE-Aurora-Noel.txt](./LICENSE-Aurora-Noel.txt)）进行高保真复刻与体验升级。

## 渲染与核心特性

- **23 层真实程序化松针体积树**：`mergeGeometries` + `InstancedMesh` 构筑有前后遮挡的雪松层次，配 `TubeGeometry` 暖金螺旋灯串、3D 倒角五角星冠及底部红绿金礼盒群。
- **实时 GLSL 极光星空与电影级 HDR 后期**：自定义纵向极光射线着色器、雪山与松林剪影、地面暖金反射光池、`ACESFilmicToneMapping(1.12)`、`RoomEnvironment` 金属反射、`UnrealBloomPass(0.31, 0.49, 0.59)` + `OutputPass`。
- **定制冬日插画拍立得相框**：内置 4 张定制水粉风冬日明信片（极光雪屋、星辰列车、窗边可可、暮色市集）与 1 张冬夜初雪，并支持本地上传自定义照片（IndexedDB 存储）。
- **零后端永久分享 + 二维码 + 竖版海报导出**：
  - 将祝福语、4 套风格预设（`极光松夜 / 粉金星河 / 冰晶雪境 / 鎏金丝绒`）与展示模式直接编码进 URL Hash（`#gift=...`），无需任何服务器或 Netlify Functions，在 GitHub Pages 永久有效。
  - 内置 `168px` 高清二维码生成与一键导出 `1080×1440` 竖版高清 PNG 圣诞海报。
- **全本地零追踪静态资源**：已移除原仓库第三方统计脚本；内置 OFL 衬线字体、真实八音盒音频 `silent-night-music-box.mp3` 及可选本地 MediaPipe 手势控制模型（仅在用户主动开启手势时加载）。

## 本地开发与构建

```bash
npm install
npm run dev
npm run build
```

## 开源许可

本项目的 3D 渲染与基础交互基于 MIT 许可的 `Aurora Noël`（`Copyright (c) 2026 wdaaaa`），完整许可证见 [LICENSE-Aurora-Noel.txt](./LICENSE-Aurora-Noel.txt)；字体遵循 OFL 协议（见 `public/fonts/OFL-*.txt`）。

## 多人雪地大雪仗（CC0 资产致谢）

新增的「雪地大雪仗」模式使用了 **Kenney** 发布的 **CC0 1.0 Public Domain** 3D 美术资产（Holiday Kit 与 Mini Characters，来源 `https://kenney.nl` / 镜像 `shorepine/kenney`），以及 [Trystero](https://github.com/dmotz/trystero)（MIT）实现零服务器 WebRTC P2P 多人联机（搭配 `BroadcastChannel` 同机多标签瞬时同步）。
