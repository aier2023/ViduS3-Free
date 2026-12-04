# Vidu S3 Studio Free

> 开源免费的 **Vidu S3 实时数字人直播导播台**（Desktop 桌面端 · BYOK 自有密钥直连版）

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/aier2023/ViduS3-Free?label=Download)](https://github.com/aier2023/ViduS3-Free/releases/latest)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/Electron-34-47848F.svg)](https://www.electronjs.org/)

> **Windows 桌面安装包直接下载**：前往 [**GitHub Releases**](https://github.com/aier2023/ViduS3-Free/releases/latest) 下载 `Vidu-S3-Studio-1.0.0-Setup.exe`，双击安装即可使用，无需配置 Node.js 开发环境。

**Vidu S3 Studio Free** 是一款基于 Electron + React + TypeScript 构建的纯本地开源数字人直播工作台。  
软件**不包含任何私有后端、账号体系、会员收费或中转服务器**——你在前端界面填入自己的官方 Vidu API Key 后，客户端会使用系统级安全存储（Electron `safeStorage`）将其加密保存在本机，并直接与 Vidu 官方接口通信。

---

## 界面预览

> 说明：以下预览截自 Vidu S3 Studio 完整工作台界面；本开源仓库提供核心数字人导播台、角色与资产中心及多路推流输出功能，部分标注 `PRO` 的模块（实时视频编辑、多频道独立代理矩阵与云端积分服务）为完整商业版扩展特性。

### 1. 实时数字人直播导播台
![实时数字人直播导播台](./docs/images/1.png)

### 2. 角色与资产中心
![角色与资产中心](./docs/images/3.png)

### 3. 推流输出与 OBS 原生联动中心
![推流输出与 OBS 原生联动中心](./docs/images/5.png)

### 4. S3 Editing 实时视频编辑与换装（完整版特性）
![S3 Editing 实时视频编辑](./docs/images/2.png)

### 5. 多频道矩阵与独立代理配置（完整版特性）
![多频道矩阵与独立代理配置](./docs/images/4.png)

### 6. 关于与联系作者
![关于 Vidu S3 Studio](./docs/images/6.png)

---

## 核心功能

- **实时数字人导播台（Avatar Studio）**
  - 一键启动 / 停止 Vidu S3 实时交互数字人直播，支持 **720p / 1080p** 分辨率与横屏 / 竖屏画幅切换。
  - 支持中国大陆（`cn`）与海外国际（`global`）双区域节点，自动匹配可用音色。
  - 实时字幕、口播打断、手动控场指令、快捷动作按钮、麦克风语音控场与多音频路由。
- **弹幕采集与智能互动引擎**
  - 内置网页直播间弹幕采集器（支持抖音、TikTok 等主流直播间网页端），可自动监听公屏评论、礼物、进房事件。
  - 可视化互动规则调度：支持防刷屏冷却、关键词触发、高价值礼物优先致谢、冷场自动暖场口播。
- **资产与角色管理中心（Assets Center）**
  - **无限自定义角色方案**：自由组合形象图、官方/克隆音色、人设 Prompt、动作库与知识库，一键套用到直播间。
  - **统一知识库**：支持免服务器本地直读 `.txt` / `.md` / `.csv` / `.json` 话术文档，也支持直接管理 Vidu 官方云端知识库（PDF/Word 等大文档）。
  - **音色试听与克隆**：支持官方真声试听（试听约 8 秒自动挂断防扣费），以及基于自有 API Key 调用官方声音克隆。
  - **云端资产管理**：直连管理 Vidu 官方数字人形象资产、动作库与用户长期记忆。
- **多路输出与推流中心（Output Center）**
  - **内置虚拟摄像头**：免装 OBS，直接接入抖音直播伴侣 / TikTok Live Studio / 腾讯会议等软件。
  - **OBS Studio 联动**：原生支持 OBS WebSocket v5，一键建场景、切换画面、启停推流与录制。
  - **FFmpeg RTMP 直推**：填写直播平台 RTMP 地址与推流码即可直接推流。
- **历史会话记录**
  - 使用自有 Vidu API Key 直接查询官方历史会话列表、状态与时长统计。

---

## 目录结构

```text
ViduS3-Free/
├── apps/
│   └── desktop/                # Electron + React + Vite 桌面应用主程序
│       ├── electron/           # Electron 主进程、预加载脚本、OBS/RTMP/虚拟摄像头桥接
│       ├── public/             # 静态资源与内置角色示例图
│       └── src/                # React 前端界面、组件与运行时服务
├── packages/
│   ├── vidu-sdk/               # Vidu S3 官方 HTTP & WebSocket TypeScript SDK
│   └── interaction-engine/     # 弹幕过滤、优先级排队与冷场调度引擎
├── package.json                # npm workspaces 根配置
├── tsconfig.base.json          # 共享 TypeScript 编译配置
└── LICENSE                     # MIT 开源协议
```

---

## 环境要求

- **操作系统**：Windows 10 / 11（64 位，推荐）
- **Node.js**：`>= 20.0.0`（推荐使用 Node.js 20 LTS 或 22 LTS）
- **npm**：`>= 10.0.0`（随 Node.js 自带）
- **Vidu API Key**：需前往 Vidu 官方开放平台申请（按量计费，由 Vidu 官方结算）
- **可选组件**：
  - [OBS Studio](https://obsproject.com/)（如需使用 OBS WebSocket 联动推流）
  - [FFmpeg](https://ffmpeg.org/)（如需使用内置 RTMP 直推功能，需加入系统 `PATH` 或在界面指定 `ffmpeg.exe` 路径）

---

## 快速开始（本地开发与运行）

### 1. 克隆仓库

```bash
git clone https://github.com/aier2023/ViduS3-Free.git
cd ViduS3-Free
```

### 2. 安装依赖并构建内部 SDK

```bash
npm install
npm run build:packages
```

### 3. 本地启动桌面端

方式 A：完整构建后直接启动 Electron（最稳定，推荐首次体验）：

```bash
npm run build:desktop
npm run start --workspace=apps/desktop
```

方式 B：开发模式（先编译 Electron 主进程，再热更新调试前端）：

```bash
# 终端 1：启动 Vite 前端开发服务器（默认端口 5173）
npm run dev:desktop

# 终端 2：编译 Electron 主进程并启动窗口
npm run build:electron --workspace=apps/desktop
set VITE_DEV_SERVER_URL=http://localhost:5173 && npm run start --workspace=apps/desktop
```

### 4. 打包 Windows 安装包与便携版

```bash
npm run dist:win
```

打包完成后，产物位于 `apps/desktop/release/` 目录，包含：
- `Vidu-S3-Free-1.0.0-Setup.exe`（NSIS 安装包）
- `Vidu-S3-Free-1.0.0-Portable.exe`（免安装单文件便携版）
- `.zip` 绿色压缩包

---

## 使用教程：从零开播

### 第一步：获取并填入 Vidu API Key

1. 登录 Vidu 官方开放平台（国内区或海外区），在控制台创建你的 **API Key**，并确保账户内有可用余额 / 额度。
2. 打开 **Vidu S3 Studio Free**，进入左侧 **「数字人」** 视图，切换到右侧 **「密钥/设定」** 面板：
   - 选择与你 API Key 匹配的 **接入区域**（中国大陆 `cn` 或海外 `global`）。
   - 粘贴你的 **Vidu API Key**（密钥会自动通过操作系统级加密保存在本机，不会上传到任何第三方服务器）。
   - 点击 **「测试连接」** 或直接切换音色/角色。

### 第二步：配置数字人形象、音色与话术

- 可直接在左侧 **「资产中心」** 选择内置角色预设，或上传本地角色图片（支持 JPG/PNG，建议 15MB 以内）。
- 在 **「知识库」** 标签页导入本地 `.txt` / `.md` 商品卖点与 FAQ 话术，或新建 Vidu 官方云端知识库。
- 在 **「音色」** 标签页选择官方音色（支持点击试听真声），或上传参考音频进行声音克隆。

### 第三步：启动直播并输出画面

1. 在 **「数字人」** 主控台点击 **「启动直播」**，等待数字人视频流连接成功。
2. 前往 **「推流输出」** 页面，任选以下一种方式输出给观众：
   - **内置虚拟摄像头（最简单）**：点击「输出到虚拟摄像头」，然后在抖音直播伴侣 / TikTok Live Studio 添加「摄像头」并选择 `Vidu S3 Virtual Camera`。
   - **OBS Studio 联动**：在 OBS 打开 `工具 → WebSocket 服务器设置` 并启用（默认端口 `4455`），回到本软件点击「一键连接本机 OBS」并「自动建场景并切换」。
   - **FFmpeg RTMP 直推**：填入直播平台的 RTMP 服务器地址和推流密钥，点击「启动本频道 RTMP 直推」。

---

## 注意事项与常见问题

1. **费用与配额说明**
   - 本软件完全免费开源，但调用 Vidu S3 实时数字人、音色试听、声音克隆等接口会产生 Vidu 官方 API 费用，计费标准以 Vidu 官网公布为准。
   - **直播结束后请务必点击「停止直播」或关闭软件**，避免后台会话持续保持导致不必要的 API 扣费。
2. **密钥安全**
   - 请勿将包含你真实 API Key 的配置文件或 `.env` 文件提交到任何公开仓库。
   - 本项目的 `.gitignore` 已默认屏蔽 `.env*`、`secrets.vault.json` 与 `studio-config.json`。
3. **区域与音色匹配**
   - 海外区（`global`）与国内区（`cn`）的 API Key 不互通；另外豆包（`doubao`）音色通常仅支持中国大陆区域，海外区请优先使用 `qwen_omni` 音色。
4. **验证与测试命令**
   - 运行全部单元测试与类型检查：
     ```bash
     npm run typecheck
     npm test
     ```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源，你可以自由使用、修改与二次开发，请保留原作者版权声明。