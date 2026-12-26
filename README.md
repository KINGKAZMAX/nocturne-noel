# 圣诞雪地大雪仗 · 多人联机 3D 雪村

点进来就能玩的零服务器多人联机 3D 雪地大雪仗小游戏，基于 **Three.js + Kenney CC0 3D 资产 + Trystero WebRTC P2P** 构建。

## 核心玩法

- **即时多人联机**：同设备多标签页通过 `BroadcastChannel` 秒级同步，跨设备通过 `Trystero` WebRTC P2P 自动直连，支持自定义房间号与二维码扫码邀约。
- **抛物线蓄力打雪仗**：金色虚线抛物线瞄准弧线、左键蓄力巨球、雪堡掩体阻挡、击退翻倒动画、屏幕微震与 3D 投影飘字。
- **空降神秘礼盒与金星狂热**：定时空降 `三连雪球`、`巨无霸球`、`极速冰鞋`、`雪球连发` 道具；定时开启 `x2` 得分金星狂热与天空烟花。
- **三段式滚雪球堆雪人**：按 `B` 键滚大雪球叠加礼帽大雪人（`3/3` 半透明轮廓预览），完成奖励 `+3` 分并实时同步给其他在线玩家。
- **暖夜 / 雪晨双天色**：默认暖夜极光雪村（含发光圣诞树、绕树三节蒸汽小火车、北欧木屋、冰裂纹滑冰湖与柔化圆雪花），按 `V` 键一键切换晴朗雪晨。

## 本地开发与构建

```bash
npm install
npm run dev
npm run build
```

## 开源许可与致谢

- 3D 场景与角色模型：**Kenney** Holiday Kit 与 Mini Characters（**CC0 1.0 Public Domain**，来源 `https://kenney.nl` / 镜像 `shorepine/kenney`）。
- 零服务器多人联机：[Trystero](https://github.com/dmotz/trystero)（MIT）。
- 背景音乐与字体：`public/audio/silent-night-music-box.mp3` 与 OFL 协议字体（见 `public/fonts/OFL-*.txt`）。
