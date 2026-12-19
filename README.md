# dsh-qqbot-guard · QQ 群管家

**dsh 的 QQ 群管理插件**：违规防护、入群审批、入群欢迎与答题、观察期、公告、群成员管理。默认不聊天，管理动作全部走 OneBot v11（LLBot / NapCat / go-cqhttp 等协议端）。

- 当前版本：**v1.7.16** ｜ 更新记录：[CHANGELOG.md](./CHANGELOG.md)
- 指令集：[COMMANDS.md](./COMMANDS.md) ｜ 许可证：MIT
- 宿主：**dsh ≥ 0.2.0-rc.2** ｜ 运行时：**Node.js ≥ 24.9.0**
- 仓库：[XIAOzsdn/dsh-qqbot-guard](https://github.com/XIAOzsdn/dsh-qqbot-guard)（默认分支 `main`）

---

## 衍生项目声明（重要）

本项目是**对 [zaofan-make/dsh-qqbot](https://github.com/zaofan-make/dsh-qqbot) 的重写衍生版本（derivative rewrite）**，不是原版官方仓库，也不是在原仓库上直接提交的分支，未获得原作者的官方背书或联合署名。

| 项目 | 地址 / 说明 |
|---|---|
| 上游原版 | [https://github.com/zaofan-make/dsh-qqbot](https://github.com/zaofan-make/dsh-qqbot) |
| 上游分支 | `main`（本次重写基于原版公开源码） |
| 本仓库 | [https://github.com/XIAOzsdn/dsh-qqbot-guard](https://github.com/XIAOzsdn/dsh-qqbot-guard) |
| 本版标签 | `v1.7.16` |
| 关系 | 保留原版群管理核心能力，移除原版 AI 会话 / 表情包 / 语音模块，对架构、面板、依赖与资源占用重写 |
| 版权 | 原版版权归原作者 `zaofan-make` 所有，本仓库以其公开源码为基础衍生，遵循同一许可证（MIT） |

- 本项目**不声明**对原版名称、标识、文档内容的任何权利；如原版文档表述与本仓库重复，其权利仍归原作者。
- 使用、分发或二次修改本项目时，请同时遵守原版仓库的许可证与使用条款。
- 若原作者认为本仓库存在署名、许可或表述不当，请通过仓库 Issue 联系，我会立即调整或下架相关内容。

### 与上游同步

本仓库不自动跟随上游更新。手动对比或同步原版：

```bash
git remote add upstream https://github.com/zaofan-make/dsh-qqbot.git
git fetch upstream
git diff main upstream/main --stat
```

---

## 能做什么

| 能力 | 说明 |
|---|---|
| 违规防护 | 词表 / 正则 / 模糊变体 / 链接 / 刷屏 / 图片广告检测，命中后警告、禁言或移出；失败自动降级 |
| 入群审批 | 风险自动拒绝、关键词自动通过、黑名单拦截、面板手动审批；可选 AI 全权审批 |
| 入群欢迎与验证 | 多变体欢迎语、默认 10 分钟观察期、入群答题（常识题为主、算术题校正答案） |
| 公告 | 草稿 / 定时 / 立即发布 / 历史；可发 QQ 原生群公告，失败回落普通群消息 |
| 群与成员 | 群注册表、成员台账、按 QQ 号搜索、禁言 / 解除 / 移出、协议端花名册同步 |
| 独立控制台 | 局域网面板 `http://本机IP:8790/`，双密码分权（最高管理员 / 普通管理员），审计与修改日志、配置备份 |
| 群内运维 | 白名单成员可查设备与资源占用、查 AI 余额、重启插件；`/warn` `/mute` `/kick` `/rule` `/help` |
| 可选 AI 辅助 | 默认关闭：违规补判、入群审批、答题判卷、自然语言指令解析；有超时、并发、限流与缓存 |

默认**不发任何模型请求**；不依赖原生模块，无需编译工具链。完整边界与普通成员可用范围见 [COMMANDS.md](./COMMANDS.md)。

### 与原版 dsh-qqbot 的差异（摘要）

| 维度 | 原版 `dsh-qqbot` | 本版 `dsh-qqbot-guard` |
|---|---|---|
| 定位 | 综合 QQ 机器人（AI 对话 + 多种媒体能力 + 群管理） | 以群管理为主，可选轻量 AI 辅助 |
| AI | 依赖 AI 会话 / 模型调用 | **可选、默认关闭**：违规补判、入群审批、答题判卷、指令解析 |
| 聊天回复 | 有 | 可选（仅非信任成员 @机器人 时的受控闲聊） |
| 表情包 / 图片 / 语音 | 有相关模块与依赖 | 表情包与语音移除；图片仅用于可选的违规识别 |
| Web 面板 | 大型内置设置页 | 精简设置页 + 独立局域网控制台（双密码分权） |
| 依赖 | 依赖链较重 | 零原生模块，仅 `@deepseek-ai/schemastery`（宿主提供 cordis） |
| 资源 | 轮询与定时器较多 | 单条 WebSocket、单个公告调度器、状态合并写盘、硬上限缓存 |

> 原版完整功能说明请以 [上游仓库](https://github.com/zaofan-make/dsh-qqbot) 为准；本表仅说明差异，不替代原版文档。

---

## 安装

### 方式一：AI 安装（推荐）

把下面这段发给 Trae / dsh 里的 AI 助手，它只做五步：环境 → 下载 → 校验 → OneBot v11 协议检测 → 首次部署。

```text
安装 dsh-qqbot-guard（dsh 的 QQ 群管理插件）。只执行步骤，不复述过程，不询问语言。

1. 环境：node -v ≥ 24.9.0，dsh --version ≥ 0.2.0-rc.2；缺 pnpm 则 npm install -g pnpm。
2. 下载：git clone --depth 1 https://github.com/XIAOzsdn/dsh-qqbot-guard.git（无 git 则下载 main 分支 ZIP 解压），然后 npm install --no-audit --no-fund。
3. 校验：npm run validate && npm run doctor，必须全部通过；失败立即停止，给出失败项与修复命令。
4. OneBot v11 协议检测：只判断本机是否已安装协议端（LLBot / NapCat / go-cqhttp 任一即可，优先 LLBot），不读端口、不改协议端配置。
   - 已安装：记录类型，继续第 5 步。
   - 未安装：告知「未检测到 OneBot v11 协议端，插件暂不可用」，给出 LLBot 下载地址，然后继续第 5 步。
   - 不要推荐 Lagrange.OneBot：官方 V1 OneBot 分支已停止维护且中央 SignServer 终止；未部署签名服务时进程启动数秒即退出。仅当用户明确要求时说明需自建或接入第三方 SignServer。

5. 首次部署：dsh plugin --profile web add "<插件绝对路径>"，重启 dsh web；界面语言默认简体中文，不要改动其它插件配置，不要删除数据。

结束后只输出不超过 5 行摘要：安装结果、校验结果、协议端是否已安装、面板入口、下一步（登录 + 确认连接已建立）。
```

> 三条红线：**环境版本达标**、**validate + doctor 必须通过**、**协议端已安装且提供 OneBot v11 接口**。

### 方式二：手动安装

```bash
node -v                 # ≥ 24.9.0
dsh --version           # ≥ 0.2.0-rc.2
npm install -g pnpm     # 如未安装

git clone https://github.com/XIAOzsdn/dsh-qqbot-guard.git
cd dsh-qqbot-guard
npm install --no-audit --no-fund
npm run validate && npm run doctor

dsh plugin --profile web add "<插件绝对路径>"
```

装完重启 dsh web，进入「设置 → qqbot-guard」，或直接打开控制台 `http://本机IP:8790/`。

---

## 连接协议端

插件通过 OneBot v11 收发消息，协议端二选一即可：

| 类型 | 默认地址 | 说明 |
|---|---|---|
| **LLBot（Lucky Lillia Bot，原名 LLOneBot，推荐）** | `ws://127.0.0.1:3001` | WebUI 默认 `http://127.0.0.1:3080`；OneBot 11 需在 WebUI 启用「WebSocket 服务端（正向）」，端口与插件一致；签名随 QQ 客户端自带 |
| NapCat | `ws://127.0.0.1:3001` | QQNT 插件或无头版；WebUI 默认 6099 |
| go-cqhttp | `ws://127.0.0.1:6700` | 老牌实现，已停止维护 |
| Lagrange.OneBot | `ws://127.0.0.1:8081` | 官方 V1 OneBot 分支已停止维护，需自建或接入第三方 SignServer |

连接顺序：**自动为主、手动为辅**。插件启动时自动探测并连接；连不上时可在「设置 → 协议端连接」用「完全手动模式」手填全部参数，再点「手动连接」。

### AI 一键填写手动连接参数

不需要改代码，也不需要图形界面。把下面这段发给 AI，它自己按文件名找文件、写数据。

```text
给 dsh-qqbot-guard 配置「完全手动模式」。自己按文件名查找，不要假设固定安装路径；只改本地文件，不改协议端配置。

一、定位文件（都靠文件名与进程自己找）
- 插件数据文件：settings.json（插件数据目录内，与 state.json、announcements.json、audit.jsonl 同目录）。
  定位方式：搜 qqbot-guard 目录下的 settings.json；或从 dsh 进程 --profile 参数推出 profile 名，取同级 settings.json。
  只改 settings.json，不要动 state.json / announcements.json / audit.jsonl。
- 协议端：先查运行中进程（LLBot: llbot；NapCat: napcat / NapCatWinBootMain；go-cqhttp: gocqhttp）拿可执行文件路径，
  再在其安装目录内按文件名找：
  - 正向 WS：onebot11_*.json（LLBot 常在 data/config/，NapCat 常在 config/）
  - LLBot 主配置：default_config.json（含 webui.host / webui.port），WebUI 密码：webui_token.txt
  - NapCat WebUI：webui.json（含 port / token）

二、读协议端真实值（禁止用默认值猜）
- onebot11_*.json：LLBot 取 enableWs / wsPort / token；NapCat 取 network.websocketServers[] 中 enable=true 的 port / token
- default_config.json：取 webui.host / webui.port；webui.json：取 port / token
- 没有启用的正向 WS：告诉我该开哪一项，不要自己改协议端配置

三、改 settings.json 里的 napcat 对象（原代码 → 修改后）
原代码可能是这样（字段顺序、有无都可能不同，按 key 定位，不要整段替换）：
{
  "napcat": {
    "enabled": true,
    "backend": "llonebot",
    "wsUrl": "ws://127.0.0.1:3001",
    "webuiUrl": "",
    "token": "",
    "startCommand": ""
  }
}
改成（保留原有其它 key，只增改下面这些）：
{
  "napcat": {
    "enabled": true,
    "manualMode": true,
    "backend": "custom",
    "wsHost": "127.0.0.1",
    "wsPort": 3001,
    "wsPath": "",
    "wsUrl": "ws://127.0.0.1:3001",
    "token": "",
    "startCommand": "C:\\LLBot\\llbot.exe",
    "startArgs": "",
    "webuiHost": "127.0.0.1",
    "webuiPort": 3080,
    "webuiUrl": "http://127.0.0.1:3080"
  }
}
逐项规则：
- manualMode: true（必须，关闭自动探测与地址纠正）；backend: "custom"（必须，避免被协议端预设覆盖）；enabled: true。
- wsHost / wsPort / wsPath 取第二步的值；wsUrl 必须等于 ws://<wsHost>:<wsPort><wsPath>。
- token 取第二步；没有就空字符串。
- startCommand 只写可执行文件绝对路径，反斜杠写成 \\；startArgs 写启动参数，没有就空字符串。
- webuiHost / webuiPort 取第二步；webuiUrl 必须等于 http://<webuiHost>:<webuiPort>。
- 其它已有 key 一律保留，不要删除、不要重置为默认值；写完保证 JSON 可被解析。

四、生效与自检
- 插件只在启动时读 settings.json：改完重启 dsh web（或重载插件）才生效。
- 输出一张表：key / 值 / 来源文件与字段（≤10 行），并附改前改后两段 JSON 片段供我核对。
- 报「端口不可连」：协议端未启动或未启用正向 WS，或与 wsPort 不一致 → 改 wsPort 与 wsUrl；
  报「连接失败」：token 不对 → 改 token。
```

---

## 安装后必做两件事

1. **登录 QQ**：「设置 → QQ 账号登录」用协议端扫码或快速登录；该 QQ 号不要同时在其它客户端登录。
2. **确认连接**：「设置 → 协议端连接」点「检查协议端状态」，看到「连接：已建立」即可。

---

## 控制台与权限

- 地址：`http://本机IP:8790/`（控制台「总览」会列出可用地址）
- **最高管理员**：全部权限，改设置直接生效，不在群里发通知
- **普通管理员**：可改设置，机器人级设置需连续确认 3 次，并留修改日志与群内通知
- 首次访问由部署方设置密码：8–64 位、必须含字母和数字，两个角色密码不能相同
- 密码只存 PBKDF2 哈希；面板走 HTTP，仅适合可信局域网，公网访问请用 VPN 或带 HTTPS 的反向代理

---

## 开发与验证

```bash
npm run validate   # AST 语法 + 配置校验
npm run doctor     # 环境与依赖自检
npm test           # 单元与集成测试
```

---

## 许可证与署名

- 本项目：**MIT**，见 [LICENSE](./LICENSE)
- 上游原版：`zaofan-make/dsh-qqbot`，版权归原作者所有；本项目基于其公开源码重写衍生，遵循同一许可证
- 原版文档、名称与标识的权利归原作者；本仓库文档仅描述自身实现，不主张对原版内容的任何权利

> 再次提示：本仓库为衍生项目，不是原版官方仓库。分发或商用前请自行确认上游许可证与使用条款。
