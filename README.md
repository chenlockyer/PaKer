# PaKer · 纸牌建筑师

用扑克牌搭出能抵挡强风和落物的建筑，或在同一台电脑上轮流攻城。纸牌的碰撞、滑动和倒塌由 Rapier 物理引擎模拟。界面支持中文和英文。

**[全部中文文档](docs/README.md)** · [建造快捷键](docs/02-操作与规则/建造操作与快捷键.md) · [玩法改进与试玩计划（提案）](docs/01-玩法与教学/玩法改进与试玩计划.md)

## 从哪里开始

故事设计见[《纸牌王国》世界观与主线剧情（含结局）](docs/01-玩法与教学/纸牌王国世界观与主线剧情.md)。

[原创 IP、角色、二创与商业化愿景](docs/01-玩法与教学/纸牌王国IP与角色、二创及商业化愿景.md) 收录衍生作品、实体牌和玩家共创设想。

| 想做什么 | 入口 |
| --- | --- |
| 从两张牌开始闯关 | [六章战役与关卡一览](docs/03-关卡制作/官方战役章节与关卡一览.md) |
| 自由搭建、保存和复用建筑 | [蓝图选址与旋转](docs/02-操作与规则/蓝图选址与旋转.md) · [纸牌宫殿示例](docs/02-操作与规则/纸牌宫殿存档与验证.md) |
| 建造堡垒，弹射纸牌击倒对方一半站牌 | [纸牌攻城规则](docs/02-操作与规则/纸牌攻城规则与判负条件.md) |
| 制作自己的关卡 | [关卡编辑器使用教程](docs/03-关卡制作/关卡编辑器使用教程.md) |

![纸牌攻城建造阶段](docs/screenshots/battle-build.png)

## 本地运行

安装 Node.js 和 npm 后，在项目根目录运行以下命令。

```sh
npm install
npm run dev
```

桌面开发版会同时启动 Vite 和 Electron。按 F11 或 Alt + Enter 切换全屏，Esc 退出全屏。

| 命令 | 用途 |
| --- | --- |
| `npm run dev:web` | 仅启动浏览器开发版 |
| `npm run build` | 构建前端到 `dist/` |
| `npm run desktop` | 构建并启动桌面正式版 |
| `npm run pack:win` | 生成免安装目录 `release/win-unpacked/` |
| `npm run dist:win` | 生成 Windows 安装包到 `release/` |
| `npm run test:battle` | 检查攻城回合和判定逻辑 |
| `npm run test:level-factory` | 复验生成的官方关卡 |

桌面正式版启用上下文隔离和渲染进程沙箱，关闭渲染进程的 Node 集成，限制外部导航并拒绝浏览器权限请求。

项目使用 React、Three.js、Rapier、Vite 和 Electron。原项目声明采用 MIT 许可。
