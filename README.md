# 亚德里亚海之翼

[中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

![亚德里亚海之翼 · 飞越群岛](public/images/adriatic-launcher-poster.jpg)

[下载 Intel Mac 安装包 · 0.45.3](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Surf-Preview-0.45.3-macOS-x86_64.dmg) · [下载演示视频 · 1080p / 1:44](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Adriatic-On-Golden-Wings-1080p.mp4) · [版本说明与校验值](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/tag/v0.45.3)

驾驶水上飞机，漫游阳光下的亚德里亚风格群岛。

[在线体验](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site) · [三语介绍](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site/about.html?lang=zh)

公开试玩，无需注册或登录任何账号。


## 飞行画廊

![红翼一号迎着晨光离水](docs/screenshots/v0453/dawn.jpg) | ![俯瞰珊瑚群岛](docs/screenshots/v0453/coral.jpg)
:---: | :---:
![风车小镇](docs/screenshots/v0453/windmills.jpg) | ![花园酒店上空的横滚](docs/screenshots/v0453/hotel.jpg)
![M.5 飞越浅滩](docs/screenshots/v0453/m5.jpg) | ![MC.72 从灯塔岛起飞](docs/screenshots/v0453/lighthouse.jpg)

![飞向夕阳](docs/screenshots/v0453/sunset.jpg)

## 游戏特色

- 七处群岛目的地，从灯塔岛、花园酒店到废弃军港。
- 在主菜单选择「空中画报」。四条航线各有两个地标，按 P 取景、C 辅助构图、回车保存。完成第一张后可以从第二站继续，每期首次完成奖励 250 航空币和 10 点观光声望。
- 自由飞行按 M 打开航图，点击设置最多五个航点。航图会显示航迹、剩余距离和预计用时。
- 红翼一号、M5、Macchi MC.72，三种飞行风格。
- 全岛游览挑战、岛屿委托、空中特技与摄影。
- Supermarine S.6、Gloster VI 和马基 MC.72 同场竞速。比赛机库可选择练习、标准或专家难度，穿过 5 道主航门后查看分段成绩。
- 35 分钟昼夜周期、四种天气、体积云与动态海浪。

## 本地运行

需要 Node.js 22.12 或更新版本，建议使用开启硬件加速的 Chrome。

```sh
npm ci
npm run dev
```

打开终端显示的地址。验证和构建：

```sh
npm test
npm run build
npm run preview
```

静态输出位于 `dist/`，介绍页为 `about.html`。

## 操作

W / S 俯仰，A / D 转弯，Q / E 偏航，Shift / Ctrl 油门。
C 视角，M 航图，F 靠泊，J 手册，P 摄影，L 着水指导，Esc 暂停，H 完整指南。
空格 + A / D 翻滚（红翼一号、MC.72）；MC.72：X 筋斗、Z 殷麦曼。I 反转俯仰。

进度保存在当前浏览器。性能为游戏调校，纪念赛并非历史赛事复刻。

Three.js · TypeScript · Vite · Blender

[资产来源](docs/ASSET_MANIFEST.md) · [飞机参考](docs/RACE_REFERENCES.md)
