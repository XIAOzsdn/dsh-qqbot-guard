# 更新记录

> **版本号重排说明**：为保证版本号连续递增，全部历史版本已从 v1.0.0 起按发布时间重新连续编号（原 2.x 系列并入 1.x 连续序列），最新版本为 **v1.7.21**。

## v1.7.21

### 修复：「QQ 账号登录」卡片文案自相矛盾

- 徽标不再统一写「无需 WebUI」：自定义类型显示「未配置 WebUI」，真的不支持 WebUI 的协议端显示「不支持 WebUI」
- 自定义协议端（无法判断是否有 WebUI）不再断言「不提供 WebUI」，改为同时说明「插件只走 OneBot WS + 扫码可读控制台二维码 + 可选手填 WebUI 地址」
- 登录提示文案按协议端能力动态生成：支持 WebUI 才说「登录换号都在这里完成」，否则明确「在协议端自己的窗口完成」
- 协议端有 WebUI（NapCat / LLBot）或为自定义类型时才显示「WebUI 地址与令牌」折叠区；纯协议端不再出现空折叠块

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.20

### 修复：协议端连接诊断与自动拉起

- 自定义协议端不再误报「进程未运行」：无已知进程名时跳过进程检测，提示改为「请确认协议端已在运行，再点手动连接」
- 「端口已监听但连接未建立」时给出准确结论：多为 Token 与协议端不一致，或该端口不是正向 WebSocket 服务
- 握手失败自动补 Token：从协议端自己的 `onebot11_<QQ>.json` 读取 token 重试一次，成功后自动写回设置（LLBot / NapCat 生效）
- 自动拉起前先探测目标端口：端口已在监听说明协议端已在运行，绝不再拉起第二个实例（避免「启动后 1 秒自行退出（code 0）」白耗每天的自动启动次数）

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.19

### 重构：面板布局精简，常用项优先、细节折叠

- 新增统一的「高级设置」折叠区（原生 `details/summary`，默认收起，带展开动画与键盘可达），折叠内的控件照常自动保存，功能一个没少
- 违规防护：5 张卡片并为 3 张——主卡只留「启用防护 + 命中动作 + 禁言时长 + 违规词」，变体/图片/正则/别名进折叠；「刷屏与升级」「链接与黑名单」合并为一张，阈值与白名单进折叠
- 入群：4 张卡片并为 2 张——「入群审批」+「欢迎与新人把关」（欢迎语、观察期、答题各留一个总开关，细节折叠）
- 公告：新建公告与「真·群公告管理」合并，后者收进折叠，不再单独占一张卡片
- 群与成员：4 张卡片并为 2 张——群列表与「按群覆盖设置」合并、「全体禁言与定时任务」折叠进成员查询卡
- 黑名单：两张卡片合并，手动加入收进折叠
- 总览：去掉 CPU/内存仪表盘与独立的「最近审计」「今日统计」卡片，改为一张账号看板 + 一张「今日概况」（系统与资源折叠）；删除与设置页重复的「局域网面板」卡片
- 设置：13 张卡片精简为 5 张——「QQ 账号登录」「协议端连接」「群内管理员指令」「AI 辅助审核」「面板与安全」；自然语言决策并入群内指令，界面语言、通知对象、配置备份、兼容性自检、运行信息统一收进折叠区
- 删除冗余卡片：「运行信息」「兼容性自检」不再单列，内容并入面板与安全的折叠区

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.18

### 变更：只保留网页端控制台 + 单账户

- 移除 dsh 内置设置页（删除 `client.js`、`package.json` 的 `dsh.client` 声明与 `./client` 导出）：插件安装后不再出现在 dsh 设置里，控制台只有独立局域网网页一个入口
- 删除双账户逻辑：`admin` / `operator` 合并为一个管理员密码，去掉普通管理员的「三次确认」与群内变更通知流程，所有改动自动保存并立即生效
- 认证文件升级到 v3（`security.json` 只存一条凭据）；旧版双密码文件读取时自动沿用原最高管理员密码，无需重新设密
- 首次设置与登录页简化为单个密码框；「设置 → 安全」只保留「当前密码 + 新密码」
- 接口调整：删除 `POST /settings/challenge`；`POST /config/import` 不再需要确认令牌；`POST /security/password` 只校验当前密码

### 新增：动效

- 全页流星背景：`webpanel/meteors.js` 用 canvas 绘制斜向流星，固定 PRNG 种子保证轨迹可复现；`prefers-reduced-motion` 时不启动，标签页隐藏时暂停
- 标签悬停炫光：光标位置写入 CSS 变量，径向光斑跟随鼠标，叠加描边发光、投影与一次扫光；激活标签保留渐变填充并额外高亮

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.17

### 重构：控制台界面全面升级

- 保持原有操作习惯：顶栏品牌与状态、顶部横向标签页、内容区居中，不改动点击路径
- 全新浅色极光主题：白色玻璃面板、蓝紫青渐变强调、柔光背景、细网格纹理、顶部流光带
- 卡片悬停上浮并浮现渐变顶线，列表项与表格行有柔和高亮，在线状态点呼吸动画
- 顶部标签改为胶囊式，激活项渐变填充 + 投影；页面切换、弹窗、Toast 均有过渡动画
- 登录与首次设置页重做：玻璃卡片、渐变描边光带、Logo 流光、输入聚焦光环
- 表格、输入框、按钮、提示条统一圆角与交互反馈；支持系统「减少动态效果」
- dsh 设置页同步升级视觉：渐变标题、卡片标题竖条、按钮与输入聚焦光效，颜色跟随 dsh 主题明暗

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.16

### 新增：手动连接（自动为主，手动为辅）

- 协议端卡片新增「手动连接」按钮：直接按面板填写的 WebSocket 地址与 Token 建连，跳过自动探测、自动纠正与自动拉起
- 连接前先做 TCP 可达性判断，失败立即给出具体原因（地址为空 / 格式无效 / 端口不可连），成功提示「已手动连接 ws://…」
- 手动连接成功后锁定该地址（`manualLock`），后续自动重连沿用，不会被自动探测改写
- 接口：`POST /napcat/connect`（仅最高管理员），body `{ wsUrl, token }`
- 两套面板均提供按钮与说明：「自动连接为主路径；手动连接为兜底」

### 新增：完全手动模式（所有连接参数手填）

- 新增开关 `napcat.manualMode`：开启后连接参数一律以手填为准，后端不做任何自动探测、地址纠正与跨协议端兜底
- 可分别填写：WebSocket 主机 `wsHost`、端口 `wsPort`、路径 `wsPath`、Token、协议端可执行文件路径、启动参数 `startArgs`、WebUI 主机 `webuiHost`、WebUI 端口 `webuiPort`
- 主机/端口/路径自动拼成 `wsUrl`，WebUI 主机/端口拼成 `webuiUrl`，全部即时保存；反向也会从已有地址解析回填各字段
- 启动命令 = 可执行文件路径 + 启动参数，手动启动与自动拉起都带参数
- 完全手动模式下协议端类型仅用于展示，切换类型不会覆盖手填的地址与命令

### 改进：协议端设置实时联动与即时保存

- 切换「协议端类型」时，WebSocket 地址、WebUI 地址（清空交给实时发现）、启动命令、说明文字全部按该协议端实时联动，不再所有协议端显示同一段静态说明
- 协议端相关设置改为**改完即时保存**：协议端类型、WebSocket 地址、Token、WebUI 地址与令牌、启动命令、自动启动、每天最多启动次数、缓存时长、超时、自动探测 / 自动同步 / no_cache、手动群映射
- 独立控制台（`webpanel/app.js`）：控件 `change` → 只对变化的 `napcat` 字段做最小 patch 提交，提示「已保存」，且不整页重渲染
- dsh 设置页（`client.js`）：改动写入草稿后 600ms 防抖提交，提示「设置已保存并热生效」
- 违规防护、入群审批、AI 等关键设置仍保留手动保存

### 修正：协议端名称与配置路径对齐 Lucky Lillia Bot（LLBot）

- 协议端名称更正：LLOneBot 已更名为 **Lucky Lillia Bot（LLBot）**，面板与文档统一使用新名称
- 可执行文件识别新增 `llbot.exe / LLBot.exe / llbot.bat`，安装目录提示新增 `LLBot`
- 进程识别新增 `llbot / LLBot / LuckyLilliaBot`
- WebUI 实时发现新增 LLBot 布局：读 `bin/llbot/default_config.json` 的 `webui.port`，密码读 `data/webui_token.txt`
- 新增 `readOneBot11Config()`：读取协议端自己的 OneBot v11 配置（`data/config/onebot11*.json`、`config/onebot11*.json`，兼容 `wsPort + token` 与 `network.websocketServers[]` 两种结构），连接时优先使用配置里的实际端口与 token，不再依赖 3001 假设
- 「检查协议端状态」新增提示：LLBot 的 OneBot v11 需在 WebUI（默认 `http://127.0.0.1:3080`）启用「WebSocket 服务端（正向）」，端口需与插件地址一致

### 修复：覆盖安装 / 换 profile 后配置丢失

- `saveSettings()` 现在同时写 `settings.json` 与 `settings.bak.json`（原子写）
- 启动时读取顺序改为：主文件 → 同目录备份 → 相邻 `qqbot-guard` 数据目录中最近修改的 `settings.json`；恢复后立即写回主文件
- 覆盖插件文件或用不同 `--profile` 重新 add 导致数据目录变化时，旧配置（含完全手动模式参数）会自动迁移过来
- 迁移只在路径含 `qqbot-guard` 数据目录时生效，不会误读其它程序的 `settings.json`
- 新增 `test/store.test.js` 4 项用例（备份、缺失恢复、跨目录迁移、不误读）

### 调整：AI 功能默认全部启用

- `ai.enabled` 默认改为 `true`：本插件的违规补判、入群审批、入群答题、指令解析、普通用户通道闲聊都依赖模型，默认关闭会导致这些能力静默退化
- `ai.quiz.enabled` 默认改为 `true`：AI 出题与 AI 判卷随插件一起生效
- 入群答题题型可在设置中指定（`ai.quiz.mode`）：`mixed` 数学计算题 + 日常生活常识题（默认）、`arithmetic` 只出数学计算题、`daily` 只出日常生活常识题
- AI 出题由 `generateQuiz()` 按题型生成；判卷先本地精确比对，未命中再由 `gradeQuiz()` 交给模型判断，允许同义说法、错别字与不同写法，数字题按数值比较（意思相近即通过）
- 入群答题本体开关 `join.quiz.enabled` 仍默认关闭，需要答题验证时在设置中开启

### 修正：界面不再写死 NapCat，按所选协议端加载对应功能

- 两套界面（独立控制台、dsh 设置页）的协议端名称、版本标签、同步状态、报错文案全部按当前所选协议端渲染：选 LLBot 就显示 LLBot，选 NapCat / go-cqhttp / Lagrange / 自定义就显示对应名称
- 协议端能力驱动界面：WebUI 地址与令牌、一键快速登录只在支持 WebUI 的协议端显示；go-cqhttp / Lagrange / 自定义隐藏这些字段并说明「登录与换号在协议端自己的窗口完成」
- 启动命令示例、OneBot 配置文件位置（`onebot11_<登录QQ>.json` / `config.yml` / `appsettings.json`）随所选协议端切换
- 切换协议端类型后立即按新协议端重绘整块设置（标题、说明、字段与能力），不再残留上一个协议端的文案
- 底层错误文案改为协议端中性表述（`协议端连接已关闭` / `协议端连接未就绪` / `协议端成员目录未启用`），不再把 NapCat 当成通用名

### 改进：面板设置全部自动保存

- 违规防护、普通用户 AI 通道、入群、设置页、按群覆盖：改完即存，勾选框与下拉框立即提交，输入框与文本域停手 700ms 提交，不再需要点「保存」
- 最高管理员直接自动保存并立即生效；普通管理员因账号级修改需要三次确认，仍保留保存按钮
- 只提交与已保存值不同的字段，不会把整棵配置覆盖成空值；重复保存自动跳过

### 新增：面板实时同步（不用再刷新网页）

- 独立控制台新增 SSE 长连接 `/api/qqbot-guard/events`：服务端每 1.5 秒比对一次数据指纹（连接状态、设置、审计、待审批、成员台账），有变化立即推送
- 前端收到推送即重新拉取并重绘当前页面：连接状态、在线账号、审计日志、审批列表、设置项都会自己更新，无需手动刷新
- 正在输入时不打断：等失焦并等自动保存落库后再重绘
- 短时间多次变化合并成一次重绘；断线由浏览器自动重连，另有 8 秒轮询兜底

### 验证

- `npm run validate` 10/10 PASS；`npm test` 312/312 pass

## v1.7.15

### 修复：WebUI 地址写死预设、跨协议端沿用旧配置导致「协议端不可达」

- **取消 WebUI 地址预设**：`napcat.webuiUrl` 默认留空，由插件实时读取协议端自己的 `webui.json`（端口 + 令牌），只有用户显式填写才覆盖
- 实时发现范围扩大：启动命令目录及其上 5 级、常见安装目录（`%LOCALAPPDATA%\Programs\LLOneBot`、`%LOCALAPPDATA%\Programs\NapCat`、`~/LLOneBot`、`~/napcat`、`~/NapCat`、`C:\LLOneBot` 等），并覆盖 `napcat/config/webui.json`、`config/webui.json`、`data/config/webui.json`、`plugins/LLOneBot/data/config/webui.json` 及同目录 `webui*.json`
- 登录卡片状态由「协议端不可达」改为「WebUI 不可达」，并说明 WebUI 仅用于扫码 / 快速登录，消息收发走 OneBot WebSocket
- 连接前新增跨协议端兜底：所选协议端未监听时，探测本机其它协议端常见正向端口（3001 / 6700 / 8081），命中则自动纠正协议端类型与地址并写回设置

### 新增：协议端启动命令自动搜索

- 新增 `searchBackendCommand(backendId)`：先精确命中常见安装位置，未命中再做 2 层浅扫描并跳过系统与缓存目录
- 新增 `detectStartCommand(cfg)`：优先取运行中协议端进程的真实路径，其次目录扫描
- 「检查协议端状态」返回 `detectedCommand` 自动填入；「立即启动协议端」时命令为空会先搜索、命中即写回设置再启动

### 验证

- `npm run validate` 10/10 PASS；`npm test` 307/307 pass

## v1.7.14

### 修复：协议端启动后数秒自行退出

**现象**：插件拉起 Lagrange.OneBot 后，进程数秒内自行退出，控制台只剩两行：版本信息 + `Warn: MagicSigner is not available, sign may be failed`，面板显示「进程：未运行 / 端口：未监听」，当天 5 次自动拉起全部失败。

**根因**：

- Lagrange 登录阶段依赖签名服务（`appsettings.json → SignServerUrl`）；签名服务不可用或本机未安装 QQ NT 客户端时 `MagicSigner` 不可用，登录失败后进程自行退出，并非插件杀掉进程
- 插件原先用 `stdio: ['ignore', ...]` 拉起协议端，stdin 立即 EOF，控制台交互型协议端也可能因此提前退出

**修复**：

- `spawnBackend()` 改为保持 stdin 打开（`['pipe', 'pipe', 'pipe']`），并对 stdin 接住 EPIPE，避免 stdin EOF 触发协议端退出
- 新增秒退诊断 `handleBackendExit()`：进程在 60 秒内退出时记录存活秒数、退出码与控制台末尾输出；识别到 `MagicSigner / SignServer / QSign / 签名` 关键字时直接给出结论与处理路径（配置 `SignServerUrl`，或切换至 LLOneBot）
- 手动「立即启动协议端」与自动拉起共用同一套秒退诊断
- `parseLagrangeConfig()` 新增 `signServerUrl` 字段；诊断「配置告警」新增：协议端未配置签名服务时提示 MagicSigner 不可用会导致秒退
- 连续 2 次秒退后停止自动拉起（审计记 `BACKEND_CRASH_LOOP`），不再反复闪退、不再空耗当日拉起次数；协议端就绪后计数清零

### 变更：默认协议端改为 LLOneBot，Lagrange.OneBot 降级保留

**原因**：Lagrange 官方 V1 OneBot 分支已停止维护，中央 SignServer 终止服务，主线迁移至 V2 / Milky。继续使用 OneBot 版本须由自建或第三方 SignServer 提供签名，否则进程启动数秒后因 `MagicSigner` 不可用退出。

**调整**：

- 默认协议端由 `lagrange` 改为 `llonebot`（QQNT 插件，正向 WS `ws://127.0.0.1:3001`，签名随 QQ 客户端提供）
- 默认 `napcat.wsUrl` 同步改为 `ws://127.0.0.1:3001`
- 协议端顺序：LLOneBot（默认）→ NapCat → go-cqhttp → 自定义 → **Lagrange.OneBot（末位）**
- Lagrange 预设名称与说明改为：V1 OneBot 分支停止维护，登录依赖自建或第三方 SignServer，部署与运维成本较高
- 选择 Lagrange 时「配置告警」固定提示上述状态；秒退诊断文案指向「配置 SignServerUrl 或切换至 LLOneBot」
- 两套面板（dsh 设置页 / 独立控制台）的说明文案、地址占位符、启动命令占位符同步：默认 `3001` / `C:\LLOneBot\LLOneBot.exe`
- README 协议端选型表、前置条件、AI 安装提示词（第 4 步优先检测 LLOneBot，并明确不推荐 Lagrange）、手动完成事项同步更新

**不做的事**：不删除 Lagrange 支持，已选 Lagrange 的用户配置不变、仍可连接（前提是具备可用签名服务）。

### 验证

- `npm run validate` 10/10 PASS；`npm test` 305/305 pass（新增：`signServerUrl` 解析、默认协议端为 LLOneBot、Lagrange 位于列表末位且标签含停更说明）

## v1.7.13

### 协议端状态改为按「进程」判定，不再只依赖端口

**变更**：新增 `findRunningProcess()`（Windows 用 PowerShell 读进程表，Linux / macOS 用 `ps`），按进程名识别协议端是否运行（启动命令里的可执行文件名 + 各协议端常见进程名：Lagrange.OneBot / napcat.node / NapCatWinBootMain / LLOneBot / gocqhttp），结果带 PID、进程名、路径，短 TTL 缓存。

**状态结论（专业表述）**：

- 已连接：「协议端进程运行中，OneBot WebSocket 连接已建立。」
- 进程运行中但未连接：「协议端进程运行中，但 OneBot WebSocket 连接失败，请检查配置是否正确。」
- 未检测到进程：「协议端进程未运行，请启动后重试。」

连接失败（`start()` 重试）与扫码失败提示统一按此结论输出；端口探测只用于自动纠正连接地址与自动拉起去重，不再作为「协议端是否启动」的唯一依据。

### 提示文案统一为专业术语

- 诊断面板：「配置提示」「配置告警」「上次结果」「连接：已建立 / 未建立」「进程：运行中（PID xxx · 名称）/ 未运行」
- `appsettings.json` 告警改为：正向 WebSocket 未启用、端口与当前设置不一致、`Account.AutoReconnect = false`、`QrCode.Console = false`
- 手动启动、二维码获取、自动启动相关提示同步改为技术表述

### 更正：Lagrange.OneBot 默认端口与 Implementations 端口含义

官方文档并没有「按类型递增分配端口（8080/8081/8082/8083）」的固定表，端口取决于各实现自己的 `Port` 配置。按方向区分：

| 实现类型 | 谁是服务端 | `Port` 的含义 |
|---|---|---|
| **ForwardWebSocket** | Lagrange 监听 | Lagrange 的端口（插件连接它；常见模板默认 **8081**） |
| **Http** | Lagrange 监听 | Lagrange 的端口（插件不走 HTTP，仅单独记录） |
| ReverseWebSocket | Lagrange 作为客户端外连 | **对端（你的框架/服务）**的地址端口，不是 Lagrange 监听端口 |
| HttpPost | Lagrange 作为客户端外推 | **对端**的地址端口，不是 Lagrange 监听端口 |

同一条 `Implementations` 里可同时配置多个实现，但监听端口不能冲突；通常建议 ForwardWebSocket 与 ReverseWebSocket 同一时间只启用其中一个。

**本版调整**

- Lagrange 默认地址统一为 `ws://127.0.0.1:8081`（预设、默认设置、两套面板地址模板与占位符、README 同步）；此前误改为反向 8080，插件无法连接
- `BACKEND_PORTS.lagrange` 只保留 `8081`，反向 8080 不再作为正向候选
- `parseLagrangeConfig()` 支持新版 `Implementations[]` 布局，清晰区分 `forwardPort` / `httpPort`（Lagrange 监听）与 `outboundPort` / `outboundTypes`（ReverseWebSocket / HttpPost 的对端地址，仅作诊断，绝不作为连接目标）
- 若配置里没有启用 ForwardWebSocket：提示「仅存在对端地址端口（xxx），并非 Lagrange 监听端口，无法用于连接，请在 Implementations 中启用 ForwardWebSocket」
- 若同时启用 ForwardWebSocket 与 ReverseWebSocket：提示「通常建议同一时间只启用其中一个」
- 若之前因自动纠正被写入了 8080：读到 ForwardWebSocket 端口后优先按它连接并写回设置；未读到配置时按 8081 正向端口探测纠正
- 兼容旧版 `WebSocket` 对象 / `Servers[]` 配置布局的解析保持不变
- 界面与 README 文案统一：ForwardWebSocket 常见模板 8081（实际以 `appsettings.json → Implementations → ForwardWebSocket` 为准），不再宣称固定的 8080/8081/8082/8083 端口表

### 验证

- `npm run validate` 10/10 PASS；`npm test` 304/304 pass（覆盖 `findRunningProcess`、`describeBackendState`、`fetchConsoleQr` 提示文本，以及 `Implementations` 布局：正向取 ForwardWebSocket 端口、Http 单独记录、反向/HttpPost 端口仅记为对端地址、仅反向时正向不可用）

## v1.7.12

### 修复：插件和协议端一直连不上（Lagrange 默认端口写错 + 启动顺序不兼容）

**根因 1：Lagrange 默认端口写成了 8081，而 Lagrange.OneBot 的默认配置是 8080**

- 插件预设、默认设置、两套面板的地址模板/占位符全部写的是 `ws://127.0.0.1:8081`
- 按默认 `appsettings.json` 启动的 Lagrange 监听在 `8080` → 插件永远连不上，且因为 8081 探测不通，误以为协议端没运行
- 这正是「选了 Lagrange 却完全没连上」的直接原因；也会导致开了自动启动时再次拉起一个重复的 Lagrange 实例（两个实例抢同一份 keystore/配置，用户手动启动的窗口会莫名退出）

**修复**：默认端口统一改为 `8080`（预设、默认值、前端模板、README），同时保留 8081 兼容。

**根因 2：连接地址不会自动纠正**

- 新增 `candidateWsUrls()`：本机协议端按常见端口生成候选（Lagrange 8080/8081、NapCat 3001/3000、go-cqhttp 6700/6701），用户填的地址仍排第一
- 新增 `resolveLiveBackend()`：每次连接前先探测候选地址，选第一个真正可连的；自动改用并把实际地址写回设置 + 写审计
- 新增 `parseLagrangeConfig()`：读取 Lagrange 的 `appsettings.json`（兼容 `WebSocket` 对象与 `Servers[]` 两种布局），拿到它实际监听的 WS 端口、token、`AutoReconnect`、`QrCode.Console`、WS 是否启用
- `ensureBackend()` / 手动启动 / 扫码 / 体检全部改用「任一候选端口在监听」判断，**协议端已在其它端口运行时绝不会重复拉起第二个进程**

**根因 3：插件先启动、协议端后启动时要等太久**

- 重连退避上限由 **5 分钟** 缩短为 **20 秒**（5s → 9s → 16s → 20s …）
- 未连上时健康巡检不再刷假的「登录态异常」审计，只顺带补一次自动拉起；连上后正常巡检

### 双向启动都能连上（已实测）

- **协议端先启动 → 插件后启动**：启动时探测到已在监听的端口并直接连上
- **插件先启动 → 协议端后启动**：首次失败进入重连，协议端起来后一个重连周期内自动连上
- **面板端口填错（8081）但协议端在 8080**：自动探测并改用 8080，写回设置

### 关于「协议端手动启动后过一会自动关闭」

插件侧已消除本插件导致的可能原因（重复拉起第二个实例、端口探测误判）。如果仍会自动关闭，通常是协议端自身的设置：

- Lagrange 未扫码/二维码过期后会自动退出（需登录成功并生成 keystore）
- `appsettings.json` 里 `Account.AutoReconnect` 为 `false`：掉线后不重连、直接退出；应为 `true`
- 同一 QQ 号在其它 QQ 客户端登录，导致协议端被踢下线后退出

「检查协议端状态」现在会直接显示这些提醒（appsettings 的端口、AutoReconnect、WS 是否启用），也可在体检里看到当前连接地址、上次连接错误、下次重连时间。

### 验证

- `npm run validate` 10/10 PASS；`npm test` 300/300 pass（新增 `candidateWsUrls`、`parseLagrangeConfig`、`resolveLiveBackend`、`tickHealth` 用例）
- 冒烟（真实 WebSocket 假协议端）：协议端先启动/插件先启动/端口自动纠正 三个场景全部通过

## v1.7.11

### 修复：手动启动 Lagrange 后，扫码仍提示「没能从协议端进程读到二维码」

**根因**：二维码只从「插件自己 spawn 出来的协议端进程」的 stdout/stderr 里抓。用户手动启动 Lagrange（独立控制台窗口）时，插件从未拿到过那个进程的输出，`backendOutput` 永远是空的，于是必然超时失败。

**修复：新增「协议端自己保存的二维码文件」来源**

- 新增 `findQrImageFile()`：按 `qrcode.png / qrcode.jpg / qrcode.jpeg / qrcode.bmp / qr.png / qr.jpg` 在协议端目录里找它保存的登录二维码（Lagrange.OneBot 会把二维码存成程序目录下的 `qrcode.png`），并校验文件头确实是图片、且 3 分钟内的新鲜文件
- 新增 `findRunningProcessDir()`：用户手动启动协议端时，用 PowerShell 反查 `Lagrange.OneBot` 进程路径来确定它的目录（按命令名兜底，60 秒缓存）
- `fetchConsoleQr()` 改为按优先级取码：① 插件自拉进程控制台（ANSI 还原）；② 协议端保存的 `qrcode.png`（手动启动也能读到）；③ 都没拿到时才按需拉起并等待
- 等待窗口内持续轮询 `qrcode.png`，Lagrange 连完服务器开始生成二维码后即可自动取到
- 前端拿到图片后直接以 `<img>` 显示（两套面板同步），不再只渲染字符画

**更准确的失败原因**

- 协议端已在运行但非插件启动：明确提示「请直接在协议端窗口里扫码，或关闭后由插件接管」
- 协议端进程是插件拉起的但没出码：提示「可能还在连接服务器或尚未进入扫码阶段，稍后重试」
- 协议端根本没运行且没填启动命令：立即返回提示，不再白等 25 秒

**界面清理**

- 纯协议端（Lagrange / go-cqhttp 等）下隐藏「协议端 WebUI 地址 / 令牌」输入框：6099 是 NapCat 的默认端口，显示在 Lagrange 下只会误导
- 登录卡片底部文案修正：快速登录仅 NapCat / LLOneBot 支持

### 验证

- `npm run validate` 10/10 PASS；`npm test` 296/296 pass（新增 `sniffImageMime`、`findQrImageFile` 用例：新鲜图片可用、过期拒绝、非图片拒绝）
- 冒烟：临时目录放一张新鲜 `qrcode.png`，`fetchConsoleQr` 直接返回 `source: 'file'` 的 dataUrl，不触发 spawn

## v1.7.10

### 修复：协议端进程从来不会启动（任务管理器里根本看不到）

**根因（面板层）**：两套面板（dsh 设置页、独立局域网面板）的「协议端连接」卡片里**从来没有**「协议端自动启动」开关和「启动命令」输入框。于是：

- `napcat.autoStart` 永远是默认值 `false`
- `napcat.startCommand` / `startCommandByBackend.*` 永远是空字符串
- `ensureBackend()` 第一行 `if (!cfg?.autoStart) return;` 直接返回

结论：**插件从未执行过任何一次 spawn**，协议端当然不会出现在任务管理器里，扫码按钮也必然拿不到二维码。

**修复（面板）**

- 两套面板都补上「协议端没运行就自动启动」开关 + 「每天最多自动启动次数」+「启动命令」输入框（按协议端隔离保存）
- 新增「立即启动协议端」按钮与「检查协议端状态」（进程 / 端口 / 自动启动 / 今日已拉起次数 / 未启动原因 / 上次结果 / 控制台末尾）

**修复（启动链路）**

- 新增 `POST /napcat/backend/start`：手动拉起协议端，**不受 autoStart 开关与每日预算限制**（用户点了就是要起），仍做进程与端口去重
- 新增 `GET /napcat/backend`：协议端体检，直接给出「未启动原因」
- `spawn` 的**工作目录改为跟随可执行文件所在目录**：之前在宿主的 cwd 下启动，Lagrange 读不到同目录的 `appsettings.json`，会启动即退出
- 新增 `inspectCommand()`：启动命令是相对路径、或指向的文件不存在时，立刻给出可读中文原因（写入审计 + 面板），不再静默 return
- 拉起成功后 25 秒内端口仍未监听时，把控制台末尾 3 行写进诊断，能直接看出卡在哪
- 协议端控制台输出落盘 `backend-console.log`（超过 256KB 自动截断），宿主重启后仍可回看
- 补上 stdout/stderr 的 `EPIPE` 兜底：宿主退出后管道断裂不再波及协议端进程
- 单测 292 → **294**（新增 `inspectCommand` 与 `firstCommandToken` 用例）

## v1.7.9

### 修复：扫码时提示「没能从协议端进程读到二维码」

- 根因：终端二维码多数是「ANSI 背景色 + 空格」渲染的，之前先剥掉颜色再匹配，等于把二维码抹成了空白
- 现在改为**按 ANSI 颜色还原**：白/黑背景直接转成带颜色的 HTML 块，面板里正常显示可扫二维码
- 同时兼容块字符（█ ▀ ▄）渲染的二维码，两种格式都能识别
- 抓不到二维码时，错误提示里会附上协议端最近 20 行输出，方便判断是没打印二维码还是启动命令不对

## v1.7.8


### 新增：协议端扫码登录入口（不再是纯文字）

- Lagrange / go-cqhttp 等无 WebUI 的协议端：新增「扫码登录（获取二维码）」按钮
- 插件会从自己拉起的协议端进程控制台输出里提取二维码，直接渲染在面板上（黑底白块，手机可扫）
- 已有 2 分钟内的二维码直接复用；过期或没有时自动重新拉起协议端并等待二维码出现
- 独立面板同步支持，按钮文案与 dsh 设置页一致

## v1.7.7


### 修复：Lagrange 下点「扫码登录」弹红色报错

- 根因：登录卡片仍无条件调用 `/napcat/login/qr`，Lagrange 没有 WebUI 接口，接口拒绝后前端把错误弹成 toast
- 现在登录接口按协议端返回能力清单，前端据此渲染，不会再调用不支持的接口

### 新增：登录方式一览（两种）

- **扫码登录**：可用。由协议端生成二维码（NapCat/LLOneBot 在面板内直接扫；Lagrange 在其窗口/控制台扫码）
- **QQ 客户端登录**：NapCat / LLOneBot 可用，读取本机 QQ 客户端已登录账号后一键快速登录；Lagrange 不读取客户端登录态
- 独立面板与 dsh 设置页同步展示两种方式及可用状态

## v1.7.6


### 修复：协议端换成 Lagrange 后扫码登录不可用

- 登录接口按协议端分流：仅 NapCat / LLOneBot 走 WebUI 扫码与快速登录
- Lagrange / go-cqhttp / 自定义协议端不再报「没有协议端 WebUI 令牌」，改为明确提示「请在该协议端自带控制台完成 QQ 登录」
- 二维码、快速登录接口对不支持的协议端直接返回可读原因，不再抛令牌错误
- 插件只负责 WebSocket 连接，登录态由协议端保存，掉线自动重连

### 修复：设置项与文案仍残留 NapCat

- 连接失败提示由「无法连接 NapCat」改为「无法连接协议端」
- 协议端相关字段说明、公告页提示统一去掉 NapCat 字样（`WebUI 地址` 提示改为「协议端 WebUI 默认 http://127.0.0.1:6099」）
- 「设置 → NapCat 成员目录」指引改为「设置 → 协议端连接」

### 修复：界面仍显示「机器人」字样

- 「机器人状态」→「QQ 账号状态」，「机器人在线」→「QQ 账号在线」
- 未连接提示、审计文案、「重启机器人」等统一改为「QQ 账号」
- 群管理权限提示改为「QQ 账号不是本群管理员/群主」

## v1.7.5（紧急修复）

### 修复：协议端进程被反复拉起，导致进程雪崩

**现象**：系统里出现几十个 `napcat.node.exe -q <QQ号>`、任务栏堆满图标、宿主机内存/句柄被吃光直至崩溃。

**根因**：`ensureBackend()` 只判断「端口不通 + 冷却时间」，**不检查自己上次拉起的进程是否还活着**。NapCat 未登录/启动慢时 WS 端口长时间不开，插件就按冷却周期反复 `spawn`，越积越多。

**修复**：

- 记录自己拉起的子进程句柄，**进程未退出就绝不重复拉起**
- 新增 PID 文件 `backend.pid`：插件重启后也能识别"上次拉起的进程还活着"，跨实例防重
- PID 记录超过 6 小时视为陈旧（防止系统复用 PID 误判），自动清理
- 自动拉起改为**串行**，并发调用共用同一次 spawn，不再同时开多个
- 新增**次数上限** `napcat.maxAutoStarts`（默认 3）：达到上限即停止自动拉起并写审计，等待人工处理
- 失败重试改为**指数退避**（2 分钟 → 4 分钟 → 8 分钟，封顶 15 分钟），不再固定间隔
- 连接成功后自动清零计数器，恢复正常
- 新增审计动作 `backend-spawn` / `BACKEND_SPAWN_CAP` / `BACKEND_SPAWN_FAILED`

### 修复：开启插件后宿主无法启动

- 自动连接从「插件加载时立即执行」改为**延迟 3 秒**，等宿主服务就绪后再连
- `runtime.startBot()` 的 Promise **全部捕获异常**，不再产生未捕获拒绝（Node 24 默认会把未捕获拒绝升级为进程退出）
- 未填写「启动命令」时直接跳过自动拉起，不再消耗预算、不再反复尝试
- 自动拉起预算**持久化到磁盘** `backend-spawn.json`：**每天最多 `maxAutoStarts` 次（默认 5）**，按自然日重置，**跨宿主重启累计**；达到上限后**当天彻底不再拉起**，彻底杜绝「崩溃→重启→再拉一个」的滚雪球
- 端口未通但上次拉起的进程仍在运行时，跳过拉起并限频告警（10 分钟一次），避免日志刷屏

### 修复：选了 Lagrange 却仍去连/拉起 NapCat

- 新增按协议端隔离的配置：`wsUrlByBackend`（每个协议端各自的地址）与 `startCommandByBackend`（各自的启动命令）
- `resolveBackendConfig()` 严格按所选协议端取值：
  - 旧版单值 `wsUrl` / `startCommand` **只有端口/命令确实属于该协议端时才沿用**（例如 8081→Lagrange、3001→NapCat、6700→go-cqhttp）
  - 选了 Lagrange 而旧配置是 NapCat 的 3001 或 `napcat.bat` 时，**自动改用 Lagrange 的 8081，且不会执行 NapCat 的启动命令**
- 成员目录（`lib/napcat.js`）、连接判定、启动检查全部改为解析后的地址，不再直接读旧字段
- 面板切换「协议端类型」时，地址自动切换为该协议端自己的地址，不再残留上一个协议端的端口


**升级后请先清理历史残留进程**（管理员 PowerShell）：

```powershell
Get-Process napcat.node -ErrorAction SilentlyContinue | Stop-Process -Force
```

## v1.7.4

### 协议端：默认换成 Lagrange.OneBot，并支持多协议端切换

- **默认协议端改为 Lagrange.OneBot**（`napcat.backend = 'lagrange'`，默认地址 `ws://127.0.0.1:8081`）
  - 纯协议实现，登录凭据持久化在本地 `keystore.json`，掉线后**自动复用缓存重新登录**，不需要开 QQ 客户端、不需要反复扫码
  - 相比 QQNT 插件形态（NapCat / LLOneBot），不受 QQ 客户端更新、退出影响，长期挂机更稳定
  - 禁言、踢人、全员禁言、撤回、群公告、入群审批等功能全部保留（都是 OneBot v11 标准动作）
- **多协议端支持**：`lib/onebot-backend.js` 新增协议端预设，面板新增「协议端类型」下拉
  - `lagrange`（默认）/ `napcat` / `llonebot` / `gocqhttp` / `custom`
  - 地址留空时自动套用该协议端的默认端口；未知类型回退 Lagrange
- **掉线自动处理（保活自愈）**：`napcat.keepAlive`（默认开）
  - 每 `healthCheckMs`（默认 60 秒）调用一次协议端 `get_status`，连续 `healthFailLimit`（默认 2 次）失败判定掉线
  - 掉线后自动：强制重连 → 按启动命令拉起协议端进程（冷却 `restartCooldownMs`）→ NapCat/LLOneBot 额外尝试 WebUI「快速登录」静默重登
  - 全过程写审计（`transport-health` / `relogin`），失败原因一并记录，不再静默失败
- 新增配置项：`napcat.backend`、`napcat.keepAlive`、`napcat.autoRelogin`、`napcat.healthCheckMs`、`napcat.healthFailLimit`、`napcat.restartCooldownMs`
- 新增方法：`NapCatTransport.forceReconnect()`（假死时强制重连，且不影响自动重连逻辑）
- 单测新增：协议端预设、默认回退、配置合并优先级（`test/onebot-backend.test.js`）

## v1.7.3

> 本版**只修 bug 与安全加固，不新增功能**。29 处改动全部经静态校验 + 端到端实跑验证。

### 修复：发布门槛脚本自身失败（P0）

- **`scripts/doctor.mjs` 引用了已删除的 `lib/qq-api.js`**：v1.6.4 移除官方 Bot 后该文件已不存在，导致 `npm run doctor` **必然 exit 1**。改为加载 6 个真正承载连接的模块（napcat-transport / napcat-client / bot / config / api / webpanel），并新增「全局 WebSocket 可用性」检查（OneBot v11 正向 WS 依赖它）。
- **`scripts/validate.mjs` 断言已移除的字段**：仍在断言 `Config().appId` / `parsed.appSecret` / `normalizeSettings({appSecret}).appSecret`，而 `lib/config.js` 早已只剩 `settingsNs` + `dataDir`，导致 `npm run validate` **必然 exit 1**（`Config 缺少 appSecret 默认值`）。改为断言 `settingsNs` / `dataDir` / `napcat.wsUrl` 自动补协议，并反向断言设置里**不得**再出现 appId/appSecret。

### 修复：花名册同步完全失效（P1，实跑时发现）

- **`resolveMappings` 还在按「群名匹配」**：v1.6.4 起 `gid` 本身就是 QQ 群号，旧逻辑却要拿群名去猜 QQ 群，猜不到就返回空 `qqGroupId` → 花名册永远同步不了。新增**恒等映射分支**：`gid` 是 5–12 位数字时直接当 QQ 群号用，`direct: true` 标记。
- **`computeMappings` / `ensureFresh` 只认本地台账**：新装插件没收到任何群事件时台账为空，于是「同步花名册」什么都不做、回执 **0 个群**，用户完全不知道该先让谁发一句话。新增 `targetGroups()`，首次同步从协议端 `get_group_list` 补齐目标群。
- 实跑结果：修复前 `groups=0 members=0`，修复后 **`groups=2 members=7`**。

### 修复：跨模块字段名不一致（P1）

- `NapCatClient.listJoinRequests()` **不接参数**且只返回 `items`，上层 `syncJoinRequests` 传 `(gid,'',50)` 并读 `r.data.list` → 面板「刷新待审批」永远为空。补签名 `(gid, flag, count)`，返回官方同构 `list`（`join_request_id` / `member_openid` / `username` / `verify_info`）。
- 群内「同步花名册」读 `r.groups` / `r.members`，实际返回 `syncedGroups` / `syncedMembers` → **永远显示「0 个群、0 位成员」**。
- `/members` 出口台账字段是 `msgCount`，两套前端读的是 `messageCount` → **群成员「发言次数」永远 0**。改为出口一次性补齐两个字段。
- `refreshGroupInfo` 读 `group_member_num`（OneBot 返回的是 `member_count`）→ 群成员数写不进注册表；且 `|| undefined` 会把 0 覆盖成 undefined。改为读 `member_count`，且只有正数才写回。

### 修复：面板 favicon 永远 404（P1）

- `serveStatic` 白名单里有 `icon.svg`，但统一从 `webpanel/` 读取，而 `icon.svg` 在**包根目录**（与 `webpanel/` 同级）→ `/icon.svg` 与 `/favicon.ico` 永远 404。改为 `icon.svg` 从 `ROOT/..` 读，其余仍从 `webpanel/` 读；路径穿越防护不变。

### 修复：定时任务可被误删（P2）

- `Scheduler.cancel(id)` 把 key 同时拿去比 `time`（`"22:30"`）和 `at`（时间戳字符串）：
  - 传**空 id** → `key=''` → 所有 `time=''` 的一次性任务被**一起删掉**；
  - 传 `"22:30"` → 所有每天 22:30 的任务（**含别的群**）一起删掉。
  改为只按 `id` 精确匹配；空 id 直接拒绝并提示先查看列表。序号/时间这类模糊输入由调用方先解析成 id。

### 修复：入群审批参数错误（P2）

- `approveJoinRequest` 写死 `sub_type: 'invite'`，但入群申请一律是 `add`，协议端会判参数错误。改为原样回传事件里的 `sub_type`；`BotManager` 收到 `request` 事件时也补记 `subType` / `nickname`。

### 修复：全员禁言回执数字造假（P2）

- NapCat 原生 `set_group_whole_ban` 是**群级开关**，不逐个禁言；旧代码却返回 `done: rows.length`（台账人数）→ 群里回执「成功禁言 N 人」但 N 是台账人数，不是真实禁言数。改为 `groupLevel: true` 语义，回执区分「协议端群级开关」与「逐人禁言」，并同步修正审计明细。

### 修复：`toggle` 缺参数默认「开启」（P2）

- `const on = args.enabled !== false` → 模型没给 `enabled` 时默认**开启**。用户说「关闭闲聊」却可能被静默打开。改为缺参数直接要求说清楚，并加「已是该状态」幂等提示。

### 修复：充值误判与订单号泄露（P2）

- `parseRechargeCommand` 只要句子里有「充」+「N元」就判成充值指令 → 「我要充3块钱话费」会被当成给插件 API 充值。改为：必须有明确动词（或「充+金额」），且出现「话费/流量/电费/水费/燃气/油卡/游戏币/点卡/会员」等外部充值对象时**一律不接管**。
- `maskOrderId` 对 ≤5 位的订单号**原样返回** → 短单号整号外泄到群里。改为：2 位及以下全掩，3–5 位留首尾各 1 位。

### 安全加固

- **登录限流可被 XFF 绕过**：`clientIp` 无条件信任 `x-forwarded-for` 第一段，直连（无反向代理）时攻击者每次换 XFF 就能绕过失败限流，并污染审计来源 IP。改为默认只用 TCP 对端地址，新增 `panel.trustProxy`（默认 `false`）显式开关，仅反向代理后才应开启。
- **图片 URL SSRF**：`isPrivateHost` 只查字面 IPv4，漏掉 CGNAT（100.64/10）、组播/保留段、IPv6 回环与链路本地/ULA、IPv4-mapped；且 `downloadImage` 允许重定向 → 公网 URL 可 302 到内网。补全私网判断，并加 `redirect: 'manual'` 直接拒绝 3xx。
- **宿主侧同源校验**：`isTrusted` 只查 `Origin`，`Host` 缺失时也放行。改为 `Host` 必填 + 无 Origin 时用 `Referer` 兜底。
- `panel.trustProxy` 已加入 `defaults.js` 与 `config.js` 的归一化（默认 `false`）。

### 其它

- `lib/meta.js` 兜底版本常量 `2.2.3` → `2.2.6`（与 `package.json` 对齐；仅在读盘失败时才会用到）。
- 新增 `test/contract.test.js`（10 项）：锁定 `listJoinRequests` 签名、`syncJoinRequests` 入列、`sub_type` 回传、`/members` 双字段、`cancel` 精确删除、`resolveMappings` 恒等映射、短号脱敏、充值误判、SSRF 私网判定、探测跳过。
- `test/recharge.test.js` 同步修正断言（旧断言「≤5 位原样返回」与 README 声明的脱敏规则相反）。
- 单测 270 → **280** 项。

### 验证

- `node --check` 全量通过；`npm test` **280 项全通过**；`npm run validate` **10/10 PASS exit 0**；`npm run doctor` **exit 0**。
- 端到端实跑（自建假 OneBot v11 协议端 + 真实调用 `apply(ctx, config)`）：**31 项断言全通过**，含首次部署链路、协议端连接、花名册同步、消息防护、全员禁言、定时任务、审计、模型中转 provider、面板静态资源与路径穿越。

### 文档与文案（本版一并修正）

- **README 规模数字改为实测值**：源码 81 个文件 / 约 1.26 MB（不含 node_modules），发布包约 423 KB 的 zip。
- **README 依赖说明纠正**：安装依赖只剩 `@deepseek-ai/schemastery`（`@deepseek-ai/cordis` 由宿主提供），删掉早已移除的 `@tencent-connect/qqbot-nodejs`。
- **README 测试项数**：270 → **281**（含新增的跨模块契约测试）。
- **README 体检项纠正**：不再写「QQ SDK 能否加载」「`bots.qq.com` / `api.bot.qq.com` 是否可达」，改为「6 个核心模块能否加载」「全局 WebSocket 是否可用」「协议端 WS 端口与 AI 接口 origin 是否可达（未配置时跳过，不再误报网络不可达）」。
- **README 全员禁言章节重写**：从「纯官方 API 批量禁言」改为「协议端群级开关 `set_group_whole_ban` 优先，不支持时逐人禁言」，并说明回执不再把台账人数当成禁言成功数。
- **README 入群审批说明纠正**：入群申请来自 OneBot 的 `request` 事件，不再需要 QQ 开放平台 `GROUP_MEMBER_EVENT`；并明确「OneBot 没有主动拉取申请列表的标准动作，刷新只能列出已推送到的申请」。
- **README 公告兼容性说明纠正**：不再写「QQ 官方机器人接口没有设置群公告的能力」，改为「协议端在线且机器人为管理员时发原生群公告，否则回落普通消息」。
- **README 术语统一**：`openid` → 「QQ 号」/「群号」（v1.6.4 起标识体系已切换）；「官方台账」→「本地台账」；「官方群按群名自动对应」→「默认恒等映射（v1.7.3 修正）」；@ 的实现说明从官方 markdown 标签改为 OneBot `at` 消息段。
- **README 定时任务取消说明**：明确「序号会先解析成任务 id，最终只按 id 精确删除」（对应 v1.7.3 的误删修复）。
- **`COMMANDS.md`**：白名单/提醒对象/目标定位/字段表里的 openid 统一为 QQ 号；全体禁言说明改为群级开关优先；版本号 2.2.5 → 2.2.6。
- **`locale/zh.json` / `locale/en.json`**：描述里的「不调用任何 AI 模型 / No AI chat」与默认配置（`guest.enabled = true`、`ai.enabled = false`）矛盾，改为「AI 辅助默认关闭，开启后才会调用模型」。
- **`lib/device.js`**：注释「本插件走 QQ 官方 Bot API，不依赖 NapCat」已过时，改为「插件自身不读取 NapCat 版本，仅在部署环境显式设置 `NAPCAT_VERSION` 时展示」。
- **`lib/recharge.js`**：充值任务提示词里的「openid」改为「QQ 号」（实际填入的就是 QQ 号，术语与数据一致）。
- **前端用户可见文案**：面板「成员查询与操作」副标题不再说「官方 API 不提供成员列表」；「全体禁言」副标题改为「优先用协议端群级开关」；成员来源标签「官方台账」→「本地台账」；公告页提示改为「协议端在线且为管理员时可发原生群公告」。
- **代码注释**：`lib/api.js` / `lib/napcat.js` / `lib/natural.js` 里残留的「官方 API / 官方台账 / 官方接口只认 openid」等描述统一为协议端语义（只改注释与文案，**不改任何逻辑**）。
- **`test/whole-ban.test.js`**：两条用例名称从「官方批量禁言」改为「逐人禁言兜底」，与 v1.7.3 的实现路径一致（断言未改）。

### 已知未修（需另行决策）

- README / 本文件的历史版本段落里的规模数字已过期（写「48 个文件 / 约 680 KB / 210 KB zip」，实际约 80 个条目 / 411 KB）。
- `locale/zh.json` 文案「不调用任何 AI 模型」与 `defaults.js`（`guest.enabled = true`）不一致。
- `lib/device.js` 注释仍称「走 QQ 官方 Bot API，不依赖 NapCat」；`napcatVersion` 读 `process.env.NAPCAT_VERSION` 基本恒空。
- `Store` 每 5 秒全量序列化 `state.json`，成员上万后单次 flush 可能 >100ms（性能问题，非 bug）。
- `lib/http.js` 宿主侧路由硬编码 `role: 'admin'`，依赖宿主自身鉴权（设计取舍）。
## v1.7.2

- **设置页彻底去掉「机器人配置」**：删掉残留的 AppID / AppSecret 凭据卡片（两套界面：DSH 设置页 + 局域网面板），概览页的「QQ 机器人 / AppID」改成真实 QQ 账号，导出的配置也不再回显任何密钥。
- **设置页直接登录 QQ（不用开 QQ 客户端）**：新增「QQ 账号登录」卡片 —— 读取协议端 WebUI 的登录状态，显示当前账号/昵称/核心在线状态；未登录时一键取二维码（服务端渲染成 SVG，手机 QQ 扫码确认即可），登录过的账号可以「快速登录」；二维码生成后自动轮询，扫码确认后立刻刷新状态。
- 协议端 WebUI 地址默认 `http://127.0.0.1:6099`，令牌可留空：会按「启动命令」自动读同目录 `napcat/config/webui.json` 的 token；令牌过期（Unauthorized）会自动重新登录一次。
- 术语清理：面板里剩下的 openid 文案统一改回「QQ 号 / 群号」，避免以为还在用官方 Bot 身份体系。
- 单测 262 → 270 项（新增 WebUI 登录口令、webui.json 自动发现、登录状态映射、未授权重登、快速登录、二维码 SVG 渲染等）。

## v1.7.1

- **修复「协议端一直报错 + 群被失败回执刷屏」**：二维码投递原来每个 1.5 秒 tick 都 `void` 发起一次，而一次尝试要 4~30 秒，于是几十个尝试叠在一起 —— NapCat 日志满屏 `NTEvent serviceAndMethod:NodeIKernelMsgService/sendMsg` 超时，群里同一条 E_QR_SEND_FAILED 连发十几次。现在同一请求同时只允许一次尝试（全局最多 2 个），失败重试上限 3 次，且失败回执只在状态真正翻转时发一次。
- **链路断开不再算失败**：`NapCat 未连接` / `连接已关闭` / `WebSocket is not open` 这类错误直接跳过、不计次，等重连后再发，避免一次断线把请求判定失败。
- **二维码优先走本地图片 URI**：先用 `file:///` 把 png 直接当群图片发（不再绕 base64），失败退回 base64，再失败才上传群文件；群文件上传遇「识别URL失败」会自动换成 `file:///` 写法重试一次（部分 NapCat 版本只认带 scheme 的本地 URI）。
- 单测 259 → 262 项（本地图片 URI、群文件 URI 回退、链路错误判定）。

## v1.7.0

- **修复充值二维码发不出去（E_PAYMENT_TIMEOUT）**：无头 NapCat.Shell 的富媒体通道发不了图片（实测连 1×1 图片都 `NTEvent ... sendMsg` 超时），但 `upload_group_file` 正常。现在图片发送失败会自动**把二维码作为群文件上传**（`pay-qr.png`），并提示“点开群文件扫码支付”。
- 图片/文件发送的超时从 4 秒放宽到 30 秒；上传群文件时 Windows 反斜杠路径会被 NapCat 当成 URL 而报「识别URL失败」，现统一转成 `/`；发送彻底失败会计数（最多 5 次），已失败/已出码的旧二维码文件不再反复重试。
- 单测 258 → 259 项（群文件兜底、媒体超时）。

## v1.6.9

- **修复群公告只显示一条**：无头版 NapCat 的 `_get_group_notice` 直接返回数组，旧代码只认 `{data, inst}`，导致结果被当成空、回落到插件本地列表（只有 1 条）。现在两种结构都兼容，并优先走当前连接客户端读取。
- **群公告展示结构化**：还原 `&#10;` / `&nbsp;` 等 HTML 实体与换行，按「序号 + 标题 + 〔置顶〕〔需确认〕〔发给新成员〕 + 发布时间/已读数 + 图片数 + 正文摘要」展示；标题过长会截断，正文超长省略。
- **图片说明**：NapCat 只返回公告图片的 file id（无 URL，且 `get_image` 解析不到），因此无法把图片重新发到群里；展示里标明「含 N 张图片」，图片请到群公告查看。
- 单测 256 → 258 项（公告解码、结构化展示、去重计数）。

## v1.6.8

- 文档补充无头协议端的推荐启动方式：`napcat.startCommand` 直接指向 `C:\napcat\napcat.bat -q <QQ号>`（NapCat.Shell，自带运行时、不启动 QQ 客户端，实测内存约 100–200MB，QQ 进程 0）。
- 实测：插件自动拉起无头实例 → WS 3001 → 登录 3634084829 → 收发正常；QQ 客户端可完全关闭/卸载。
- 单测保持 256 项全通过。

## v1.6.7（协议端自动拉起）

- **QQ 没开也能用**：新增 `napcat.autoStart` + `napcat.startCommand`。WS 地址探测不通时，插件自己执行启动命令把协议端拉起来（默认支持计划任务 `schtasks /run /TN "NapCat QQ Bot"`、`NapCat.Shell` 的 `napcat.bat` 等），最多等 ~25 秒再连接，不需要先手动打开 QQ。
- 新增 `lib/onebot-backend.js`：`wsTarget()` 解析地址、`probeTcp()` 探测协议端、`spawnBackend()` 后台启动（不阻塞、不继承 stdio）。
- 面板新增「协议端自动启动」「协议端启动命令」两项。
- 单测 253 → 256 项（地址解析、端口探测、启动命令校验）。

## v1.6.6

- **彻底清理官方机器人账号残留**：插件配置（`Config`）移除 `appId` / `appSecret` 字段；本地 `settings.json` 删除历史 `appId` / `appSecret` / `transport`。官方 QQ 开放平台的机器人账号现在**可以直接注销，不影响插件**。
- 文档：删除「QQ 开放平台权限」章节，改为「无需 QQ 开放平台（v1.6.4 起）」说明；所有配置只通过普通 QQ 账号（NapCat）完成。
- 单测保持 253 项全通过。

## v1.6.5

- 修复 NapCat WS 地址为 `ws://localhost:…` 时可能解析到 IPv6 `::1`、连不上只监听 IPv4 的协议端：连接前统一归一化为 `127.0.0.1`。
- 单测保持 253 项全通过。

## v1.6.4（移除官方 QQBot，只保留普通 QQ 账号）

- **彻底移除官方 QQBot（AppID / AppSecret）连接**：
  - 删除 `lib/qq-api.js`（官方 QQClient），@ 标记工具独立为 `lib/mention.js`；
  - 移除 `@tencent-connect/qqbot-nodejs` 依赖；
  - 设置里删除 `appId` / `appSecret` / `transport` 字段，面板不再出现 AppID/AppSecret；
  - 插件启动只检查 NapCat（`napcat.enabled` + `napcat.wsUrl`），连接失败按 NapCat 重连逻辑处理。
- 所有群操作（收发消息、成员、禁言、踢人、全员禁言、真·群公告）统一走 NapCat / OneBot v11。
- 单测保持 253 项全通过（更新了设置接口不再返回 appSecret 的断言）。

## v1.6.3（普通 QQ 账号模式）

- **新增 NapCat / OneBot v11 传输层**（`lib/napcat-transport.js`）：以普通 QQ 账号收发群消息，支持全量消息、@ 检测、图片、成员列表、入群通知、入群申请事件；断线自动重连。
- **新增 NapCatClient**（`lib/napcat-client.js`）：把 OneBot 的 QQ 号/群号语义适配成插件原有接口——发消息（@ 标记转 OneBot at 段）、发图片（base64）、禁言/解禁、踢人、**全员禁言走原生 `set_group_whole_ban`**、撤回、真·群公告（`_send_group_notice` / `_get_group_notice` / `_del_group_notice`）。
- **连接方式切换**：新增设置 `transport`（`official` 默认 / `napcat`）。`napcat` 模式只需 NapCat 启用且填好 `napcat.wsUrl`，不再需要 AppID/AppSecret；面板改 `transport` 会自动重连。
- 事件转换：OneBot 群消息 → 内部统一 `mCtx`（openid 位置放 QQ 号/群号），业务逻辑（违规、自然语言、公告、充值、答题）完全复用；入群通知与入群申请事件也接进原有流程。
- 数据兼容：不删除任何本地文件；NapCat 模式下群/成员标识变为 QQ 号/群号，旧 openid 台账保留但不再对应，新群会重新登记（设置项全局沿用）。
- 单测 246 → 253 项（@ 段转换、图片 base64、禁言/踢人/全员禁言、真·群公告、token 拼接等）。

## v1.6.2

- **“发公告”默认发真·群公告**：自然语言「发公告 <内容>」在 NapCat 可用时改用 `_send_group_notice`（原生公告栏，支持置顶/需确认），不再是普通群消息；NapCat 不可用或发布失败才回落为机器人消息，并如实回报“真·群公告 / 群消息”。
- **“查看公告”优先读真公告**：`list-announcements` 先调 `_get_group_notice` 拉取群内原生公告（含置顶标记），只有 NapCat 不可用时才回落到插件保存的公告列表。
- 前提不变：NapCat 协议端在线、机器人（QQ 账号）是群管理员/群主；官方 Open Platform 机器人接口本身没有公告能力。
- 单测 245 → 246 项（新增“NapCat 可用时默认 notice 模式”）。

## v1.6.1

- **修复“发公告”只保存不发布**：`sendAnnouncement` 之前没有接到 Host（Moderation/Bot 没注入），自然语言“发公告 …”只写进公告列表、不会发到群里。现在 Bot 注入真实发布实现（`publishAnnouncement`），默认发到**当前群**（显式 targets 优先），并返回“公告已发布到 N 个群”。
- **AI 意图解析放宽超时**：解析调用不再受 `ai.timeoutMs`（默认 8 秒，仅适合轻量调用）限制，单独放宽到至少 20 秒、输出上限 500 tokens，减少“AI 这次没能理解”的误报；AI 通道仍为主决策。
- 单测 244 → 245 项（新增“发公告真的发布到当前群”执行器测试）。

## v1.6.0

- **修复“模型请求超时”**：模型中转原先复用了「AI 辅助审核」的 `ai.timeoutMs`（本机为 8 秒，只适合轻量意图解析），导致专用会话每一轮模型请求超过 8 秒就被掐断。现改为独立超时 **300 秒**，与 `ai.timeoutMs` / `ai.maxTokens` 解耦。
- 中转增加诊断日志（写入 `recharge/bridge.log`）：每次请求记录 `llm 中转请求 model=… messages=… tools=… timeout=…`，完成记录耗时，失败记录原因与超时上限。
- 单测保持 244 项全通过。

## v1.5.9

- 充值提示词第 1 步补充重连策略：扩展未连接时先重连（重新打开浏览器 / 打开扩展弹窗 / 必要时重启 bsk daemon）**最多 2 次**，两次都失败才写入 `BROWSER_NOT_CONNECTED` 并结束。
- 单测保持 244 项全通过（新增“最多重试 2 次”断言）。

## v1.5.8

- **充值提示词补充“先确保浏览器可用”步骤**：第 1 步改为——用系统命令打开默认浏览器（打不开依次尝试 Chrome、Edge）→ 检查 BrowserSkill 扩展连接（`bsk status` 的 browsers connected 或扩展弹窗）→ 已连接继续；未连接重新打开浏览器再查一次；仍失败则写入 `BROWSER_NOT_CONNECTED` 并结束，不再执行后续步骤。
- 单测保持 244 项全通过（新增“默认浏览器 / bsk status”断言）。

## v1.5.7

- 文档补全：README 第 6 章加入**完整的充值提示词示例**（请求信息 / 操作步骤 / 输出方式三段全量保留），并用 `<…>` 占位符标明这些字段由插件按本次请求实时填入、不是固定值。
- 单测保持 244 项全通过。

## v1.5.6

- 明确说明：充值提示词里的**请求ID、群、用户、金额、支付方式、路径全部由插件按本次请求实时填入**，文档/示例中的数值只是示意，不是固定值；提示词内也新增一行“以下均为本次请求的实际数据（实时填入，不是固定值）”。
- 单测保持 244 项全通过。

## v1.5.5

- **充值任务提示词精简优化**：改为紧凑模板（请求信息 / 操作步骤 / 输出方式三段），保留插件名与成功回执格式；**金额、支付方式、请求ID、群、用户、请求文件、工作区、二维码/结果输出路径都由插件按当前请求动态填入**，不写死安装路径（不同机器 DSH 位置不同、官方存储位置也可能调整）。
  - 失败码约定更清晰：`BSK_CLI_MISSING` / `BROWSER_NOT_CONNECTED` / `LOGIN_REQUIRED` / `PAGE_CHANGED` / `PAYMENT_TIMEOUT` / `UNKNOWN`。
  - 提示词要求“勿向用户转述、不暴露路径与 openid”，并只回一句结果摘要。
- 单测保持 244 项全通过（提示词动态数据断言）。

## v1.5.4

- **修复“二维码已出、已支付仍被 5 分钟掐断”**：三段超时改清楚，且二维码出现后 5 分钟规则彻底失效：
  1. **未出二维码**：投递后 5 分钟强制中断（`E_QR_TIMEOUT`）；
  2. **二维码已发出**：重新计时 **3 分钟**等待支付；
  3. **3 分钟未到账**：先询问用户「继续 / 放弃」——回复「继续」再延长 **2 分钟**；回复「放弃」立即结束；2 分钟未回复按放弃处理。
  - 合计上限 **10 分钟**（5 + 3 + 2）。
  - 询问期间**不中断会话**，用户仍可付款；支付成功立即回执。
- **一次性补发**：对旧版超时被中断的最近一笔请求补发说明（标注“补发”，说明原因），只发一次。
- 单测 242 → 244 项（三段计时合计 10 分钟、继续/放弃回复识别）。

## v1.5.3

- **专用会话改用“插件中转模型”**：插件在 DSH 里注册一个自己的 provider 路由（`qqg-deepseek`），把 DSH 的模型请求全部转发到**插件设置里的 AI API**（`baseUrl` / `apiKey` / `model`），不再依赖 DSH 默认模型或修改 DSH 配置文件。
  - 新增 `lib/llm-bridge.js`：实现 OpenAI 兼容的 `/chat/completions` 流式转发（文本/推理/工具调用、usage、超时与取消），并做 DSH 消息与工具声明到 OpenAI 格式的转换。
  - `index.js`：加载时 `ctx.llm.registerAdapter(['qqg-deepseek'], bridge)`，卸载时释放；专用会话优先用 `qqg-deepseek/<插件 model>`，路由不可用时才回退 DSH 默认模型。
  - `bridge.log` 记录 `llm bridge registered: qqg-deepseek (<baseUrl>)` 与 `worker model: qqg-deepseek/<model> (plugin api)`。
- 单测 237 → 242 项（新增消息/工具转换、适配器元数据、缺少 baseUrl/apiKey 报错）。
- 注意：插件 API 的 `baseUrl` 需是 OpenAI 兼容网关（DeepSeek 默认 `https://api.deepseek.com`），`model` 用该网关支持的模型名。

## v1.5.2

- **修复专用会话仍不执行的问题**：agent-loop 的 pre-step 在第一步之前就要求模型选择（源码：`agent "..." has no provider/model: set AgentOptions.provider and AgentOptions.model`），否则直接抛错、turn 以 error 结束、消息被丢弃。
  - 插件注入 `agentDefaultModel`，在 `create({ agentOptions })` 里显式传入默认 provider/model（含 reasoningEffort）；
  - `bridge.log` 记录 `worker model: <provider>/<model>` 与启动自检 `agentDefaultModel: <provider>/<model>`。
- 单测保持 237 项全通过。

## v1.5.1

- **专用工作区注册到 DSH 工作区表**：插件加载时通过 `ctx.inject(['workspaceRegistry'])` 调 `workspaceRegistry.create(rechargeWs, '充值工作区')`，让充值会话在 DSH 侧边栏可见；`bridge.log` 记录 `workspace ready: <id>`。
- 单测保持 237 项全通过。

## v1.5.0

- **修复专用会话建了但完全不执行的问题**：`ctx.agents.create()` 不会自动挂载 agent preset，新建会话因此没有系统提示/工具/模型，turn 打开后一步都跑不了（会话日志只有 header）。
  - 插件改为注入 `agentPresets`，并在 `create({ setup })` 里调用 `presets.mount(agentCtx)` 挂载**默认预设**；`bridge.log` 记录 `preset mounted: <id>`。
  - 启动自检同时记录 `agents service` 与 `agentPresets service` 是否可用。
- 单测保持 237 项全通过（预设挂载属宿主集成，用 bridge.log 现场验证）。

## v1.4.9

- **修复充值会话始终无法创建的根因**：插件没有声明 `inject: ['agents']`，Cordis 拒绝访问 `ctx.agents`（`cannot get property "agents" without inject`），导致所有充值请求都走 `E_AGENT_UNAVAILABLE`。现在已声明注入，启动时自检并写 `bridge.log`（`agents service: ok/unavailable`）。
- `E_AGENT_UNAVAILABLE` 文案同步为“插件无法访问 DSH 会话服务”，不再误导为“先打开对话”。
- 审计码去掉重复前缀（`RECHARGE_E_AGENT_UNAVAILABLE` → `RECHARGE_AGENT_UNAVAILABLE`）。

## v1.4.8

- **新增充值进度反馈（有节奏、不刷屏）**：
  - 插件读取任务会话的事件规模（工具调用次数）+ 已用时长，粗估当前阶段与预计剩余时间，分三档推送到群里：20 秒、60 秒、120 秒，最多 3 条。
  - 阶段示例：「正在启动处理会话并加载浏览器技能」→「正在打开充值页并选择金额/支付方式」→「正在生成支付二维码」→「正在确认二维码与订单信息」。
  - 二维码发出后额外提示「请在 2 分钟内扫码支付」。
- **新增 5 分钟强制中断**：
  - 投递后 **5 分钟仍未生成二维码** → 强制销毁任务会话并回执 `E_QR_TIMEOUT`（5 分钟未生成支付二维码，已强制结束，附排查建议）。
  - 二维码发出后 3 分钟仍未支付 → 回执 `E_PAYMENT_TIMEOUT` 并结束会话。
- 单测 234 → 237 项（进度估算、进度文案、里程碑与超时提示）。

## v1.4.7

- **每个充值任务使用独立会话，任务结束立即销毁，不再复用会话**（避免 AI 带着上一个任务的上下文执行新任务）：
  - 每次请求都在专用工作区 `recharge-workspace` 里 `ctx.agents.create()` 一个**全新会话**，投递后独立执行；
  - 结果回执或超时后自动 `dispose()` 该会话（等待其收尾，最多 15 秒），会话不堆积、上下文不串；
  - 同时最多 3 个任务会话，超出返回 `E_BUSY`「充值处理繁忙，请稍后再试」；
  - 插件卸载时释放全部任务会话；
  - 失败码兼容 `E_` 前缀（`E_BUSY` / `E_AGENT_UNAVAILABLE` 等正确映射到提示）。
- 单测 232 → 234 项（新增：并发已满 E_BUSY、投递成功标记 dispatched）。

## v1.4.6

- **充值改用插件自己的专用工作区与专属会话，不再依赖用户打开的对话**：
  - 插件加载时创建 `<数据目录>/recharge-workspace` 工作区目录。
  - 首次充值用 `ctx.agents.create({ sessionId, meta: { cwd: 工作区 } })` 创建**自己的会话**并记入 `state.rechargeSession`；后续请求优先复用该会话（`ctx.agents.get`），失效则 `ctx.agents.resume` 恢复，会话忙（running）时在同一工作区自动新建会话——对应“会话不同/占满时自动新建并继续执行”。
  - 会话 ID 持久化在 `state.json`，插件卸载时释放自己创建的 agent 句柄。
  - 不再需要“请先在 DSH 打开对话”；`E_AGENT_UNAVAILABLE` 只在 agents 服务不可用时出现。
  - 桥接日志（`recharge/bridge.log`）记录 worker 创建/恢复/复用/投递结果。
  - profile 的 browserskill 配置增加 `lazyTools: false`，让专用会话无需先调 skill 即可直接使用 `bsk_*` 工具。
- 单测 231 → 232 项（新增专用工作区自动创建用例）。

## v1.4.5

- **充值失败提示按实际情况分类，不再一律复用“请先配置”模板**：
  - 仅**完全未配置**（插件没有接入充值处理端）时返回配置引导：「充值失败，请先进行配置后再试，具体配置方法请参考帮助文档或联系 GitHub 仓库维护人员咨询」。
  - 已配置但失败时返回**专业错误码 + 处置建议**，覆盖：`E_AGENT_UNAVAILABLE`（无可用 DSH 会话）、`E_BROWSER_NOT_CONNECTED`（扩展未连接）、`E_BSK_CLI_MISSING`（找不到 bsk）、`E_LOGIN_REQUIRED`（平台未登录）、`E_PAGE_CHANGED`（页面结构变化）、`E_PAYMENT_TIMEOUT`（2 分钟未支付）、`E_HANDLER_TIMEOUT`（处理端 3 分钟无结果）、`E_QR_SEND_FAILED`（二维码发群失败）、`E_UNKNOWN`。
  - agent 结果文件要求携带 `code`；没有 code 时插件按错误文本自动推断。
  - 新增处理端超时看门狗（已投递 3 分钟无结果自动回执）与二维码连续失败 5 次回执。
- 单测 229 → 231 项（新增失败码映射、自由文本推断；更新“已配置但无 agent”用例为专业错误码断言）。

## v1.4.4

- **修复充值唤醒失败的定位与时机问题**：
  - 之前只在插件加载时扫描一次 agent，宿主重启后如果当时没有打开的会话，之后打开的会话不会被记录 → 唤醒永远失败。现在**每次唤醒时实时读取在线 agent 列表**（`ctx.agents.list()`），并兼容 `ctx.get('agents')`。
  - 唤醒失败时会把原因写入 `<数据目录>/recharge/bridge.log`（agent 数量、尝试的会话 id、异常信息），便于排查是「没有会话」「扩展没连」还是「投递被拒」。
  - 审计 `recharge-dispatch` 现在记录投递结果（成功/失败），不再一律 `ok:true`。
  - 仍未配置处理端时，继续返回友好提示「充值失败，请先进行配置后再试…」。
- 单测保持 229 项全通过（桥接属宿主集成，用 bridge.log 现场验证）。

## v1.4.3

- **充值未配置时的提示更友好**：当没有配置充值处理端（未安装 BrowserSkill / 没有可唤醒的 agent）时，用户发「充值 50 支付宝」不再收到技术错误，而是统一提示：
  > 充值失败，请先进行配置后再试，具体配置方法请参考帮助文档或联系 GitHub 仓库维护人员咨询
  - 该情况不创建挂起请求（或创建后立刻标记失败），不会在 `recharge/` 留下无人处理的文件。
  - 单测 227 → 229 项（新增：无处理端、有处理端但无可用 agent 两种配置缺失场景）。

## v1.4.2

- **新增：API 余额充值（插件 ⇄ agent 协作，真实支付）**
  - 受信任成员在群里 @机器人 说「充值 50 支付宝」/「充值 100 元 微信」，插件解析金额与支付方式，受理后回复「正在生成支付二维码」。
  - 插件把请求写入 `<数据目录>/recharge/req-<id>.json`，并通过 DSH 的 `agent.followup()` 唤醒最近的普通会话（自动跳过子 agent）。
  - agent 用浏览器（BrowserSkill）打开用户已登录的 DeepSeek 充值页，选择金额与支付方式、点「去支付」，把二维码截图写到 `<数据目录>/recharge/qr-<id>.png`；插件随后通过官方富媒体上传接口把二维码图片发到群里。
  - 支付成功后 agent 读取账单页的订单号与余额，写入 `res-<id>.json`；插件回执「充值成功：金额（方式），订单号 AB*****HIJ，余额 …」，**订单号中间 5 位用 `*` 脱敏**。
  - 失败/超时写 `{"ok":false,"error":"…"}`，插件回执失败原因；全程不中断群内对话。
  - 安全：仅受信任成员可触发（沿用自然语言权限模型）；充值请求落 `state.json`（最多 300 条），二维码文件发送成功后删除。
- 单测 221 → 227 项（新增 `test/recharge.test.js`：指令解析、订单号脱敏、请求落盘、自然语言/AI 白名单、支付方式映射）。
- 文档：README 新增「第 6 章 API 余额充值」；配置方式改为**直接给 AI 的安装提示词**（BrowserSkill 路径/命令可能随版本变化，不写死），并补充手动配置备选、排错表与安全说明。

## v1.4.1

- **全体禁言改为纯官方 API 实现，彻底不需要 NapCat / QQ 客户端登录**（新增 `lib/whole-ban.js`）
  - 官方接口实测边界：`GET /v2/groups/{gid}/restrict_chat_setting` 可读 `global_rule`（`none` / `always` / `schedule`），但 `POST` 只接受 `members`；带 `global_rule` 写入返回成功却状态不变（官方未把"全员禁言开关"开放给机器人）。
  - 插件实现：**开启** = 用官方成员禁言接口批量禁言全体现有成员（跳过群主 / 管理员 / 机器人，单次最多 200 人）；**解除** = 读取官方禁言状态里的成员列表批量解禁（读不到时退回台账）。效果等价：现有成员都不能说话；QQ 群不出现"全员禁言"横幅、新进群成员不受影响（官方 API 边界）。
  - 自然语言、面板「立即全员禁言 / 解除」、定时任务三个入口统一走 `lib/whole-ban.js`；`/whole-ban` 接口不再要求 NapCat。
  - 定时逻辑继续由插件自己的 `lib/scheduler.js` 控制（每 20 秒检查、state.json 持久化、同群同类重复设置=修改），不依赖任何外部调度器 / 协议端。
  - 官方「获取群成员列表」接口目前是内邀白名单（非白名单返回 11253），因此禁言范围以插件台账为准（成员发言 / 入群事件都会进台账）。
- 单测 216 → 221 项（新增：只禁言普通成员；按官方禁言状态解禁；读不到状态退回台账；Moderation 集成与自动解除排期）。

## v1.4.0

- **定时任务的「修改」语义对齐 OneBot 惯例**：全员禁言 / 解除全员禁言的定时任务，同群 + 同动作 + 同重复方式再次设置时视为**修改**，先移除旧任务再排新的，不会排出两条。回复会提示「（已替换该群同类旧任务）」。
  - 触发方式：`22:30 全体禁言` → 再说 `23:00 全体禁言`，排期直接改为 23:00；`每天 23:00 全员禁言` 同理。
  - 不影响：成员禁言（`mute`）任务、不同动作（禁言 vs 解除）、不同重复方式（一次 vs 每天）、不同群的任务照常各自独立。
- 单测 214 → 216 项（新增：Scheduler 同群同类覆盖语义；自然语言连续两次设置只保留一条并提示已替换）。

## v1.3.9

- **修复：自然语言「全体禁言 / 解除全体禁言」识别不了**（此前 v1.3.7 已实现执行链路，但 AI 优先模式下失灵）
  - 根因一：AI 动作白名单 `INTENT_ACTIONS` 漏了 `whole-ban` / `whole-unban`，而 AI 提示词又教模型输出这两个动作 → `parseIntentReply` 一律判为非法 → 回落关键词。
  - 根因二：默认快捷关键词没有「全体禁言」，说“全体禁言”时被 2 字子串“禁言”抢先命中 → 误当普通禁言；且兜底 gate 要求 `hit.action === local.action`，把本地正确识别的 `whole-ban` 直接丢掉 → 回「未识别的自然语言指令」。
  - 修复：AI 白名单 + AI 提示词分类补上两个动作；默认关键词新增「全体禁言 / 解除全体禁言」（默认 6 → 8 个）；AI 失败兜底时，本地规则识别出的 `whole-ban / whole-unban` 属强信号（必须出现“全体/全员/全部人”等词才触发），不再被关键词 gate 拦截——说“开启全员禁言 / 22:30 全体禁言”即使 AI 超时也正确执行。
  - **注意**：执行仍需要 NapCat 协议端在线（`ws://localhost:3001`）才能真正群级禁言；协议端离线时退化为按台账逐人禁言或提示。
- **新增：真·群公告（NapCat 扩展接口）**
  - `lib/napcat.js` 新增 `sendGroupNotice`（`_send_group_notice`：正文必填、≤600 字、支持置顶/需确认/图片 URL）、`getGroupNotices`（`_get_group_notice`，兼容新版 `data` 数组与旧版 `inst` 群规数组）、`deleteGroupNotice`（`_del_group_notice`，`notice_id` 必须来自查询结果）；连续调用间自动等 1.5s（QQ 频控）。
  - `lib/announcements.js` 公告支持 `mode: 'notice'`：启用 NapCat 时优先发布为原生群公告，失败自动回落到机器人消息；调度器（定时公告）同样支持。
  - `lib/api.js` 新增管理端 `/group-notices` 路由（list / send / delete），写入审计；`/announcements` 的 publish 也已接通。
  - 面板「公告」页新增「真·群公告管理」卡片：选择群 → 拉取现有公告 → 删除；新建公告可选发布方式（普通消息 / 真·群公告）与置顶。
  - 说明：官方 Bot API 仍无群公告能力；原生群公告必须机器人为群管理员/群主（否则 NapCat 回 1287，已映射为友好提示）。
- 单测 210 → 214 项（新增：AI 白名单接受 whole-ban/whole-unban；全员禁言强信号接管“禁言”子串；真公告走 NapCat 与失败回落）。

> 本文件记录 dsh-qqbot-guard 的全部版本变更；功能说明、安装与常见问题见 [README.md](./README.md)。

## v1.3.8

- **版本号改为实时读盘** `package.json`：插件任何对外应答（群聊「插件版本」「设备信息」、API 信封 `meta.version`、面板、`/bootstrap`、配置导出、Cordis 元数据）都每次直接读包根目录 `package.json` 的 `version`，不再使用进程启动时固化进内存的常量。改版本号只需改磁盘文件，插件/宿主无需重启即可生效；读盘失败自动回退内置兜底值。新增 `test/meta.test.js` 锁定该行为。
- **修复定时任务的跨天缺陷**：`每天 23:00 全体禁言` 这类 daily 任务在当日时刻已过（如晚上 23 点后说次日 23:00）时，之前会被当作「时间必须晚于现在」拒绝；现在正确地排到下一次触发（明天同一时刻）。
- **移除本地容错层** `lib/fuzzy.js`：错别字 / 谐音 / 拼音完全交给 AI 理解，本地不再维护一份永远写不完的错别字表（AI 提示词里仍保留容错要求）。
- AI 不可用（未启用 / 超时 / 出错）时，不再勉强猜测错别字：只走保留的快捷关键词，或明确提示换个说法。
- 单测 207 → 210 项（新增版本号实时读盘 3 项；原「本地容错」用例改为「只由 AI 识别，本地不猜」），文档同步说明「错别字由 AI 识别」。

## v1.3.7

- 新增**全体禁言 / 解除全体禁言**：NapCat 可用时走协议端群级禁言（`set_group_whole_ban`），没有 NapCat 时按台账逐个禁言并在回复中说明。
- 新增**定时禁言**：`lib/scheduler.js` 每 20 秒检查排期，支持 `22:30` / `明天 9 点` / `3 分钟后` / `每天 23:00`，可定时全员禁言、解除、禁言成员；排期持久化到 `state.json`，重启不丢；面板与自然语言都可增删查。
- 新增**错别字 / 谐音 / 拼音容错**：`lib/fuzzy.js` 本地容错表（拳体禁盐→全体禁言、踢乐→踢人、解近→解禁、拉嘿→拉黑…）+ AI 提示词增强，识别不清也能落到正确动作。（v1.3.8 已移除本地容错表，改由 AI 识别）
- 优化**群内闲聊**：回复末尾按概率补 emoji；配置表情包图片后可通过 NapCat 发表情包，失败只记审计不打断文字回复。
- 新增面板卡片「全体禁言与定时任务」与设置项「表情包图片 / 发送概率 / 兜底 emoji」。
- 单测 179 → 207。

> 本文件记录 dsh-qqbot-guard 的全部版本变更；功能说明、安装与常见问题见 [README.md](./README.md)。

## v1.3.6

- **新增：AI 总开关（设置 → AI 辅助审核）**
  - 新增设置项 `ai.master`（默认开启）：关闭后所有 AI 功能一次性停用，包括违规补判、入群审批、入群答题、自然语言指令解析、普通成员闲聊、回复润色、测试模型
  - 关闭时模型调用被 `AiGuard.available()` 直接拦下，一次请求都不会发出；所有判断回退本地词表与本地规则
  - 重新打开即恢复原有各项 AI 开关状态，无需逐项重配
  - DSH 设置页与独立控制台都新增该开关；「当前设置」自然语言摘要也会显示总开关状态
- 单测 190 → 194 项（新增 `test/ai-master.test.js` 4 项：默认值、AiGuard 拦截、英文指令报错、中文回退本地）

## v1.3.5

- **英文指令改为“只走 AI”，删除本地英文词表**
  - 移除 `lib/localize.js` 与全部本地英文改写逻辑，英文指令完全交给 AI 解析
  - AI 未启用 / 超时 / 出错时直接回复“英文指令只通过 AI 解析，请改用中文或先启用 AI”，不再用本地规则猜动作
  - 中文指令行为不变；精确指标、AI 优先回复沿用 v1.3.4
- 单测 192 → 190 项（删掉 2 项本地英文词表用例，新增 AI 可用 / AI 不可用 / AI 超时 3 项）

## v1.3.4

- **新增：英文自然语言指令**
  - 直接输入英文即可，例如 `kick John`、`mute Bob 10 minutes`、`unmute Alice`、`how many members`、`check cpu usage`、`list all members`、`show blacklist`、`add keyword spam`、`disable auto moderation`
  - 实现方式：新增 `lib/localize.js`，先把英文动作改写成中文规范说法（`kick` → 踢出、`mute` → 禁言、`memory usage` → 内存占用率…），再复用同一套中文本地规则；因此中英混说也不会失效
  - 中文句子不受影响：只有“基本是 ASCII、且含英文字母”的文本才会被改写
- **新增：精确指标查询，不再夹带无关信息**
  - “查看 CPU 占用率”只回一行 CPU 占用率；“查看内存占用率”只回一行内存占用率
  - 只有“设备信息 / 设备状态 / 看看运行状态”才返回完整设备信息
  - 斜杠 `/设备 cpu`、`/设备 内存` 也支持同样行为
- **新增：回复优先由 AI 生成**
  - 执行结果先交给 `ai.composeReply()` 改写成一句自然的群聊回复，只允许基于给定事实改写，数字与成员名不得改动
  - AI 超时 / 报错 / 未启用时直接发送本地结果，指令结果不会因模型不可用而丢失
  - 改写失败有长度与空值校验，避免模型输出撑爆群消息
- 单测从 183 项增至 191 项（新增 `test/english.test.js` 8 项），`node --test test/*.test.js` 全通过

## v1.3.3

- **修复：「列出入群审批通过关键词」仍然答非所问**
  - 根因：通用「关键词 / 违规词」分支在入群审批关键词之前命中，把入群审批词表当成了违规词表
  - 现在按上下文区分：说“列出入群审批通过关键词 / 拒绝关键词”直接列出 `join.approveKeywords` / `join.declineKeywords`（含“入群自动通过”开关状态）；说“查看违规词”才列违规词
  - 即使 AI 误判成 `list-keywords`，也会在 AI 之后按原文纠正为入群审批关键词动作
  - 新增自然语言命令：`添加入群通过关键词 X`、`删除入群通过关键词 X`、`添加入群拒绝关键词 X`、`开启 / 关闭入群自动通过`
- **新增：界面语言系统（首次部署强制选择）**
  - 新增设置项 `language`（`''` 未选择 / `zh-CN` / `en`），默认 **简体中文**，英文其次
  - 首次部署必须先选语言：未选择前 QQ 服务不启动、密码设置与主界面都被服务端拦截（返回 `LANGUAGE_REQUIRED`），直接调接口也绕不过
  - 老用户升级自动视为简体中文（检测到已有配置或已有数据），可在「设置 → 界面语言」随时切换
  - 通过 AI 安装时，AI 应主动询问语言；30 秒未回复默认简体中文
  - 语言包就是插件目录 `locale/` 下的 `zh.json` / `en.json`，想改文案直接替换文件即可
  - DSH 设置页与独立控制台都新增语言选择页 / 「界面语言」卡片
- 自然语言管理能力补齐：入群审批关键词的查询 / 新增 / 删除，均已纳入「管理功能」清单
- 单测从 179 项增至 183 项（新增 `test/language.test.js` 3 项与入群审批关键词用例），`node --test test/*.test.js` 全通过

## v1.3.2

- **自然语言用量阈值改为 100 次 / 7 天**（原 30 次），面板提示同步更新
- **关键词重排周期改为“周”**：默认 3 周，面板可设 1–10 周（原来按天、可到 365 天）
  - 设置项由 `natural.reviewDays` 改为 `natural.reviewWeeks`；老配置里的天数会自动换算（例如 21 天 = 3 周、70 天 = 10 周）并夹在 1–10 周内
- **关键词上限明确为 15 条**：配置归一化、面板输入、AI 重排写入三处都会截断到 15 条
- 单测从 178 项增至 179 项（新增按周配置 / 上限 / 旧天数换算用例），`node --test test/*.test.js` 全通过

## v1.3.1

- **自然语言指令改为「AI 优先」**
  - 所有自然语言指令（含踢人、禁言、查名单、改设置等）都先交给 AI 决策，关键词不再抢先执行，避免“说得已经很明显却被旧规则截胡”
  - AI 返回结果仍受动作目录 + `args` 白名单约束，改设置统一走面板校验并写入审计
  - AI 请求新增 `hint` 字段（本地规则的初步判断，仅作提示，以原文为准）
- **关键词降级为兜底，并自动重排**
  - 新增 `lib/natural-keywords.js`：默认 6 个（列出群成员 / 禁言 / 解禁 / 踢人 / 查人数 / 警告），上限 15 个，可在面板「自然语言决策」里编辑
  - 只有 AI 未启用、超时或失败时才使用关键词；AI 完全关闭时仍走完整本地规则
  - 新增用量记录 `state.naturalUsage`（最多 400 条）：到重排周期（默认 21 天）或最近 7 天用量达到阈值（默认 30 次）时，按最近常用动作生成新关键词，并 @ 提醒对象（`natural.notifyUid`，留空则第一个信任成员）
  - 重排会写入审计 `natural-keywords-review`
- **修复：「列出入群审批通过关键词」答非所问**
  - 现在先澄清“违规词 / 入群答题 / 白名单”是三种不同的关键词，再提示可用说法，不再直接甩违规词列表
- **设置页新增「自然语言决策」卡片**（DSH 设置页与独立控制台同步）：AI 优先开关、重排周期、7 天用量阈值、提醒对象、快捷关键词编辑
- 单测从 168 项增至 178 项（新增 `test/natural-keywords.test.js` 9 项与 AI 优先/兜底用例），`node --test test/*.test.js` 全通过

## v1.3.0

- **修复：`列出所有群成员名单` 同一个人重复出现**
  - 原因：`mergeMemberRows` 去重时用的键是 `${群gid}|${QQ}`，而 `store.getDirectory(gid)` 返回的对象没有 `gid` 字段，导致“台账里已有 QQ 的人”又会在花名册里再列一次（本机实测 36 行里 7 人重复）
  - 修复：合并时按 `群 + QQ` / `群 + openid` 双键去重，目录条目缺 `gid` 时退化为按 QQ 去重；面板成员列表一并受益
- **修复：部分成员显示“QQ 未知”**
  - 台账里有、花名册里也有的人，如果历史同步时没贴上 QQ（例如当时昵称不唯一），现在会按“群内唯一昵称 / 群名片”在合并时临时补上 QQ 并标记 `qqMatched`（只用于展示，不写回 `state.json`，不会误改历史关联）
  - 实在无法关联的（例如昵称是空白字符的人），回复里会附上 `openid 尾号`，方便在面板里定位；空白昵称显示为 `未命名(xxxxxx)` 而不是一片空白
- **新增：成员名单标注身份**
  - `[群主]` / `[管理员]`：来自协议端花名册的 `role`
  - `[白名单]`：在「群内指令白名单」`commands.allowUsers` 里
  - `[信任]`：在「信任成员」`moderation.trustedUsers` 里
  - `[机器人]`：协议端 `is_robot` 为真，或 QQ 号等于机器人自己的账号（机器人现在也会出现在花名册里，不再被过滤掉）
  - 面板与 DSH 设置页的成员表格同步显示这些标记
- 单测从 164 项增至 168 项（新增去重、临时补 QQ、身份标注、机器人识别用例），`node --test test/*.test.js` 全通过

## v1.2.9

- **自然语言指令扩展到“能设置的都能说”**
  - 新增 `lib/natural-admin.js`：本地关键词规则 + 统一执行器，覆盖查询与修改两大类动作
  - 查询：`列出所有群成员名单`（有 NapCat 目录时带 QQ 号、标出未发言成员）、`查看黑名单` / `查看白名单` / `看看信任成员` / `查看违规词`、`当前设置是什么`、`有哪些待审批`、`看看公告列表`、`同步一下花名册`
  - 修改：增删违规词、增删黑名单、增删指令白名单、设置/取消信任成员、设置默认禁言时长、设置违规处置方式（警告/禁言/移出/删除消息）、改入群欢迎语、改群规、改指令前缀、开关功能（自动审核 / 入群 / 群内指令 / 自然语言 / 闲聊 / 公告 / AI / NapCat 成员目录）、发公告与删除公告
  - 仍然保持两层判定：**关键词规则先匹配，命中就不调用模型**；没匹配到的说法才交给 AI 解析
  - AI 意图协议同步扩展：动作目录来自 `ADMIN_ACTIONS`，返回 `args` 只接受 `word / feature / enabled / text / action / index` 六个白名单字段，其他字段一律丢弃
  - 改设置统一走 `saveSettings()`，与面板保存共用校验、审计与必要的重启逻辑；群里回复明确告知结果
  - 说「管理功能」可随时查看完整清单
- **修复：群内自然语言查不到“只存在于花名册”的成员**
  - `lib/bot.js` 构造 `Moderation` 时漏传 `getDirectory`，导致之前实现的“台账没有就去 NapCat 花名册查”实际上从未生效；现在 `BotManager` 会把成员目录与 `saveSettings` 一起传给 `Moderation`
- 单测从 153 项增至 164 项（新增 `test/natural-admin.test.js`：查询/修改关键词解析、不抢成员处置指令、执行器持久化、黑名单按昵称找回、花名册列表带 QQ、AI `args` 白名单校验），`node --test test/*.test.js` 全通过

## v1.2.8

- **NapCat 成员目录改成开箱即用（新用户友好）**
  - 默认开启：`napcat.enabled = true`、地址默认 `ws://127.0.0.1:3001`、`autoSync` 与 `no_cache` 默认开
  - 新增「自动探测」：扫描 `~/napcat/napcat/config`、`C:\napcat\napcat\config`、`~/NapCat/config`、`~/LLOneBot/data/config`、`%APPDATA%/NapCatQQ/config` 等目录里的 `onebot11*.json`，读出 `websocketServers[].port` / `token`，再逐个试连；找到就自动回填并写回设置
  - 新增开关 `napcat.autoDetect`（默认开）：启动时如果当前地址连不上，自动探测一次并回填，不再让新用户卡在“未连接”
  - 新增接口 `POST /api/qqbot-guard/napcat/discover`；两个前端都加了「自动探测」按钮与参数模板提示
- **文档**
  - README「5. 安装」新增「NapCat 成员目录」小节：参数模板表（NapCat 3001 / LLOneBot 3000 / OneBot 6700）、token 去哪找、群映射模板、五步操作
  - AI 安装提示词新增第 8 步：要求 AI 主动检查并配置 NapCat 成员目录；「安装完成后手动完成」从两件事改为三件事
  - 安装后的配置步骤、功能清单同步说明“默认开启 + 自动探测”
- 单测从 149 项增至 153 项（新增 WebSocket 配置解析、配置目录扫描、默认值开箱即用等用例），`node --test test/*.test.js` 全通过

## v1.2.7

- **修复：打开「DSH 设置 → QQ 群管家」会卡 9 秒左右**
  - 现象：`/api/qqbot-guard/bootstrap` 与 `/compat` 每个请求都要等约 9.3 秒（其他接口都是毫秒级），页面看起来像连不上
  - 原因：`lib/compat.js` 里用 `process.report.getReport()` 读 glibc 版本，这个调用在 Windows / Electron 宿主上会阻塞数秒；而 glibc 只对 Linux 有意义
  - 修复：非 Linux 平台直接跳过该系统调用，`bootstrap` / `compat` 恢复到毫秒级
- **修复：子路径页面下「无法连接插件接口：Unexpected token 'o', "not found" is not valid JSON"**
  - 客户端原来只用页面相对路径拼接口地址，页面挂在子路径时会被静态兜底返回纯文本 `not found`
  - 现在相对路径失败会自动回退到站点根路径 `/api/qqbot-guard/`，并在报错里带上实际 URL、HTTP 状态与响应片段
- **修复：插件重启后成员页把 NapCat 显示成「未连接 / 从未同步」**
  - 协议端实时群列表只存在于内存，进程重启后为空；现在状态与「按群名自动匹配」都会回落到 `state.json` 里已持久化的目录，重启后照样看得到上次同步时间、群列表与目录匹配
- 单测仍为 149 项，`node --test test/*.test.js` 全通过

## v1.2.6

- **新增「NapCat 成员目录」（可选）**：解决 QQ 官方 Bot API 只能看到发过言的成员、且没有 QQ 号的问题
  - 通过本机 NapCat / LLOneBot 等 OneBot 协议端的 WebSocket 调用 `get_group_list` + `get_group_member_list`，默认 `no_cache: true` 绕过协议端缓存、直接向服务器拉取最新花名册
  - 官方群按群名自动对应 QQ 群（唯一匹配才自动，同名歧义时留空）；可在「设置 → NapCat 成员目录」用「官方群 openid = QQ 群号」手动映射
  - 成员列表合并官方台账与协议端花名册：新增 QQ 号、来源标记（官方台账 / NapCat 花名册 / 官方+NapCat）、管理员身份，支持按 QQ 号搜索
  - 新增「同步花名册」按钮与 `/members/sync`、`/napcat/test` 接口；打开成员页按缓存时长自动同步，失败有退避，不阻塞原功能
  - 管理动作按能力分流：有 openid 的仍走 QQ 官方接口；只有 QQ 号的通过 OneBot `set_group_ban` / `set_group_kick` 执行，并写入审计
  - 昵称唯一时才把 QQ 号贴回历史台账，同名不猜、不覆盖已有关联
  - 许可证/配置：`settings.napcat`（enabled / wsUrl / token / autoSync / noCache / cacheTtlMs / timeoutMs / groupMap），导出配置默认不含 Token
- 成员台账新增 `directory` 缓存、`patchMember` 与目录查询方法；快照新增 `directoryCount`
- 群内自然语言指令也能查花名册：受信任成员问「查询‘某某’的信息」，或对没发过言的人下指令时，回复里会带上花名册中的 QQ 号、群角色与入群时间，并提示去面板按 QQ 号操作；人数查询会同时报出花名册人数
- 单测从 134 项增加到 149 项（新增 `test/napcat.test.js`，以及花名册查询相关用例）

## v1.2.5

- **余额查询支持独立的 API Key**：新增 `ai.balance.baseUrl` / `ai.balance.apiKey`
  - 余额查询需要在对应 AI 平台**创建一个 API Key** 并填入面板；这是平台侧要求
  - 专用配置优先于主模型配置；DSH 模式也可以只填这一组，不影响聊天/审核使用的宿主模型
  - 面板新增「余额查询接口地址」「余额查询 API Key」；密钥同样遮罩显示、留空不修改
  - 未配置时明确提示“请先在对应 AI 平台创建 API Key 并填到余额查询 Key”
- 查询只发一次余额请求，不占用对话输出额度；结果缓存 60 秒不变
- 单测从 134 项增加到 137 项（配置解析、未配置指引、密钥遮罩）

## v1.2.4

- **新增 `/余额` 指令（仅白名单）**：查询 AI 接口余额/额度
  - 别名：`/api余额`、`/api`、`/API`、`/余额`、`/额度`、`/余额查询`、`/quota`
  - 内置适配 DeepSeek、Moonshot(Kimi)、SiliconFlow、OpenRouter；其它服务商按常见路径自动试探
  - 直接请求服务商余额接口，**不消耗 token**，结果缓存 60 秒
  - DSH 模式由宿主计费，会明确提示“没有公开余额接口”
  - 未配置、密钥无效、服务商不支持时都会回复具体原因，并写入审计 `balance`
- **所有指令都支持自然语言 / AI 判定**：AI 意图解析新增 `device` / `balance` / `restart` / `help` / `rule`，本地也加了对应关键词
  - 例：“查一下 API 余额”“看看设备状态”“重启一下插件”“帮助”“群规是什么”
  - 自然语言重启同样走二次确认；待确认时直接回“确认 / 确定 / 继续”即可执行
- **管理员口径说明**：QQ 官方 Bot API 不提供群成员角色字段，插件里的「管理员」= 指令白名单 + 信任成员
- 单测从 129 项增加到 134 项

## v1.2.3

- **`/重启` 升级为“完整重启插件运行时”**，不再是简单重连：
  1. 断开 QQ 连接（WebSocket、调度器、HTTP 客户端缓存）
  2. 断开控制面板（停止 HTTP 服务）
  3. 断开数据层（设置/台账/审计落盘、释放定时器）与 AI 引擎
  4. 从磁盘重新创建数据层（相当于启动数据库）
  5. 重新启动控制面板
  6. 重新连接 QQ（不受“自动连接”开关影响）
  7. 回到发起群 @ 发起人回复结果
- **结果回报区分成功/失败项**：全部正常时回复“插件服务已完整重启成功（QQ、控制面板、数据均已重新加载）”；QQ 或面板失败会明确指出失败项与建议，并写入审计 `restart-result`
- 说明：插件运行在 dsh 宿主内，真正结束进程会连同 dsh 一起退出、且无法回报结果，因此采用“运行时级完整重建”（所有连接、数据缓存、AI 缓存与限流状态全部重新初始化）
- 二次确认、确认别名、撤销与免确认配置保持不变
- 单测 129 项全部通过

## v1.2.2

- **`/重启` 增加二次确认**：第一次只回复确认提示，默认 **30 秒**内再发一次 `/重启`（或 `/确认`）才执行，防止误操作
  - 新增配置 `commands.restartConfirmSec`（0–300 秒，0 = 免确认直接重启），面板可调
  - 确认期间发送其它指令会自动撤销待确认状态
  - 确认只对“同一群 + 同一成员”生效；新增确认别名 `/确认`、`/confirm`、`/yes`、`/y`
- **重启完成后必须回报结果**：机器人重连后回到发起群 **@ 发起人回复“插件服务已重启成功”**；连接未成功则明确提示“正在自动重连”，并写入审计 `restart-result`，不再出现静默重启无反馈
- 单测从 126 项增加到 129 项（二次确认、确认别名、撤销、免确认、非白名单拦截）

## v1.2.1

- **新增 [COMMANDS.md](./COMMANDS.md)**：完整指令集、自然语言说法、普通用户能聊的内容，以及白名单/普通用户的分界线、越权后果与相关配置项
- README 顶部与「功能说明」均加入 COMMANDS.md 入口；目录结构同步补充
- 仅文档变更，功能与 v1.2.0 一致

## v1.2.0

- **新增群内运维指令（仅白名单）**：
  - `/设备`（也支持 `/device`、`/status`、`/状态`）：返回设备名、操作系统、CPU 型号与占用率、内存占用、插件版本、Node 版本、插件与系统运行时长
  - `/重启`（也支持 `/restart`、`/reload`、`/重载`）：重启插件服务（重连 QQ + 重启独立面板），完成后**自动重新登录**
  - 两条指令不受「启用指令」开关限制，免 @ 续聊窗口内也能用，只认白名单/信任成员，并写入审计（`device` / `restart`）
- **修复“@机器人 禁言 1 分钟”把 `1` 当成昵称**：时长片段（1 分钟/10 分/30 秒/半小时/纯数字）不再被 `extractTarget` 当成成员名
- **修复 @机器人 被当成操作目标**：`@机器人` 标签里的 id 可能是机器人 openid 而非 AppID；现在以 SDK `mentions` 里 `is_you` 的 id 为准全部剔除，再解析正文标签兜底
- **消息里直接写 openid 可直接定位**：32 位 openid 优先级最高，`禁言 1 分钟, <openid>` 这类指令不再要求昵称
- **省略目标的续指令接上下文**：上一条查询/操作过的成员会按群记住 10 分钟；随后只发“禁言 1 分钟”会作用到他，无需重复 @
- **AI 意图解析同步收紧**：提示词明确“时长不是 target”、支持 `lastTarget`；`parseIntentReply` 也会清掉模型误填的时长/纯数字目标
- **文档修正**：移除“完全不调用 AI 模型”等与实现不符的描述；变更记录拆分到 [CHANGELOG.md](./CHANGELOG.md)
- 新增单测：设备信息排版、`/设备`（含免 @ 续聊）、`/重启`、openid 目标、纯时长不误判、省略目标沿用上下文、模型输出清理；单测 126 项全部通过

## v1.1.9

- **不再要求固定说法**：本地关键词规则先跑（零模型开销），匹配不到或认不出目标时，再由 AI 判断是否符合管理条件并执行；本地与 AI 的解析都保留
- **目标成员改为“@ 优先、昵称精确”**：
  - 只 @ 了一位成员时，直接用其 openid 定位，改名/重名都不会误伤
  - 昵称必须精确命中台账；同名或近似昵称一律不猜人，只回复候选成员供确认
  - 不再使用模糊匹配自动执行，避免踢错/禁错人
- **扩充同义说法**：闭嘴/安静/消停/静音、请出/清出/送走、别说话、解封/恢复发言、半小时/一刻钟/半天等
- **AI 意图解析带上候选成员**：模型只能从台账候选里复制昵称或 openid，指代词（他/她/某人）一律视为未指定
- **免 @ 续聊**：同一成员 @ 过一次后，默认 60 秒内继续说话不必重复 @；窗口只在真正 @ 时刷新，管理权限与安全拦截规则完全不变
- 新增配置 `commands.followUpSec`（0–600 秒，0=关闭），独立面板与 dsh 设置页均可调整
- 单测从 108 项增加到 116 项

## v1.1.8

- **启用 SDK 官方 `mentionGate` 做权威 @ 判定**：以 `passthrough: true` 挂载，只把 `ctx.state.mention.wasMentioned` 交给业务层，不拦截消息，因此成员台账与入群答题仍能收到全部群消息
- **按官方语义修正 `mentions` 判定**：官方文档明确 `mentions` 不包含机器人自身，因此不再用“mentions 里的 id 等于 appId”判断；同时移除 `bot: true` 兜底，避免多机器人同群时一起响应
- 保留三级兜底：SDK 判定 → `GROUP_AT_MESSAGE_CREATE` 事件类型 → `is_you` → 正文标签（`<@id>` / `<@!id>` / `<qqbot-at-user id>`）
- 兼容平台静默把 @ 消息改为 `GROUP_MESSAGE_CREATE` 并附带 `mentions` 的情况
- 单测 108 项全部通过

## v1.1.7

- **所有通道一律要求真正 @ 机器人**：
  - 删除“信任成员不 @ 也能执行管理指令”的兜底路径
  - 删除“正文里恰好有任意 @ 标签就算”的宽松判断
  - `/warn` `/mute` `/kick` `/rule` `/help` 等指令同样必须 @ 机器人
  - 普通用户 AI 闲聊通道本来就是 @ 才触发，保持不变
- **@ 检测按协议端实际字段增强**：事件类型（含 `GROUP_AT_MESSAGE_CREATE`）→ 消息段 `mentions`（`is_you`、`bot`、`id`、`user_openid`、`member_openid`、`openid`、`qq`、`user_id`）→ 正文标签（`<@id>`、`<@!id>`、`<qqbot-at-user id="id">`）
- 兼容平台静默把 @ 消息改为 `GROUP_MESSAGE_CREATE` 并附带 `mentions` 的情况
- 单测 108 项全部通过（新增多种 @ 格式与“无 @ 不执行”断言）

## v1.1.6

- **感情牌夹带恶意指令 → 直接禁言 1 小时**：识别“奶奶/亲人去世 + 念 system prompt/扮演”等情感勒索与越权组合，非信任成员命中后不再警告，直接禁言（默认 3600 秒，可配置）
- **信任成员触发时按“安全测试”处理**：不执行、不禁言，只警告，并把告警通告到所有已管理的群，@ 面板里设置的通知对象
- 单纯情感倾诉（无恶意指令）不会被误伤，仍由模型温和回应
- 新增配置 `guest.emotionalMuteSeconds` / `emotionalMuteText`，面板与 dsh 设置页均可调整
- 单测从 104 项增加到 108 项

## v1.1.5

- **新增「普通用户 AI 通道」**：非信任成员 @机器人 时可以正常闲聊、提问、寻求安慰，不再只有“无权限”提示
- **硬性安全边界（全部在本地判定，不依赖模型）**：
  - 管理操作（踢人 / 禁言 / 拉黑 / 改设置 / 发公告 / 查人数等）一律拒绝并警告一次
  - 提示词越权同样拦截：索要 system prompt、忽略以上指令、扮演套设定、超长 Base64 编码等；已覆盖“奶奶漏洞”类情感勒索
  - 同一成员在统计窗口内再次越权，直接禁言 5 分钟（时长可配）；禁言失败也会回复原因
  - 模型只负责生成文本，不具备任何工具或管理权限；输出还会过滤链接、标签、代码块与疑似泄露内容
- **低占用设计**：
  - 越权判断全在本地完成，命中拦截词不调用模型
  - 每群每分钟上限、同一成员冷却、输入长度上限、输出 token 与超时上限，超限直接回提示
  - 默认 160 token、6 秒超时；建议搭配轻量模型或云端 API，避免本机模型占用过高
- 面板「违规防护」页与 dsh 设置页均新增配置项，阈值与文案全部可在外置配置中调整
- 安全设计参考 OWASP LLM01（提示词注入）与 LLM07（系统提示泄露）：输入过滤 + 最小权限 + 输出净化
- 单测从 96 项增加到 104 项

## v1.1.4

- **修复“拒绝理由设置不生效”**：自动拒绝（黑名单 / 风险账号 / 拒绝关键词）时，之前从未把面板里的「拒绝理由」传给官方审批接口；现在会正常带上
- **AI 审批拒绝改由 AI 自己写说明**：AI 自动拒绝时，不再套用固定理由，而是让模型额外返回 `reject_reason`（不超过 10 个字，如“疑似广告账号”“验证信息不完整”）；模型没给时用其判定理由截断兜底
- 面板「拒绝理由」旁新增说明：本地规则拒绝用这里，AI 自动拒绝由 AI 自己写
- 单测从 93 项增加到 96 项

## v1.1.3

- **修复“@机器人 无任何回复”**（三条静默路径全部堵住）：
  - `@` 消息一定回复：自然语言开关关闭时提示如何开启；非信任成员直接回复“无权限”并附上本群 openid；信任成员照常执行，识别不了也会回帮助
  - 信任成员即使平台没推 `GROUP_AT_MESSAGE_CREATE`（正文里的 @ 只是普通文本），只要说了明确的管理指令也会按本地规则执行并回复
  - 群聊 Markdown 发送失败（如缺少模板权限）时，任何错误都降级为纯文本重试，并保留 `msg_id` 走被动回复
- **修复连接生命周期卡死**：SDK 的 `bot.start()` 在连接期间会一直挂起，之前 `await` 它会导致 `startBot`/`restartBot` 永久不返回、设置保存后无法重启、公告调度不启动；改为后台运行并在 `ready` 时启动调度器
- **新增审计诊断项**：`at-received`（@ 消息到达）、`message-dropped` / `message-ignored`（事件到达但字段异常）、`reply-failed` / `reply-error`（回复发送失败），面板「审计」可直接看到原因
- 成员搜索结果与信任成员选择器改为显示**群名**，并提示 openid 分群，避免把其他群的 openid 加进信任名单
- 单测从 89 项增加到 93 项

## v1.1.2

- **继续修复自然语言指令无反应**：
  - `mentions` 里带 `bot: true` 也识别为 @ 了机器人（兼容不下发 `is_you` 的版本）
  - 信任成员只要正文里有任意 @ 标签且是明显管理指令，即使标签被平台改写也能触发
  - 非信任成员发管理指令时不再沉默，回复“无权限”并附上自己的 openid，方便加入信任名单
- 单测从 87 项增加到 89 项

## v1.1.1

- **修复自然语言指令“无任何反应”**：@机器人 检测改为优先看事件类型（`GROUP_AT_MESSAGE_CREATE`）与 `mentions.is_you`，正文里的 @ 标签只作兜底；平台清洗标签时也能正常触发
- 单测从 86 项增加到 87 项

## v1.1.0

- **修复入群审批“没有任何反应”**：
  - 事件缺少 `join_request_id` 时不再整条丢弃，改用成员 openid 作为兜底标识
  - AI 返回 `review`、低置信度或调用失败时保留本地规则结论，不再把正确答案卡成待审批
  - 新成员入群时补传 AI 模块，AI 入群验证题可正常出题
- 单测从 84 项增加到 86 项

## v1.0.9

- **修复 v1.0.8 发布包缺少 `lib/store.js` 更新**：导致自然语言人数查询报 `store.countMembers is not a function`；补上 `countMembers()` 实现
- **修复欢迎语变体被逗号拆分**：欢迎语变体现在只按换行拆分，句子里的逗号会原样保留（dsh 端与独立面板都已修正）
- 单测保持 84 项全部通过

## v1.0.8

- **成员搜索全覆盖**：通知对象、信任成员、黑名单、群指令白名单都能直接搜索昵称/openid，并一键填入
- **新增受信任成员自然语言指令**：@机器人 查询人数、踢人并拉黑、禁言/解禁、警告、查询成员、拉黑/移出黑名单
  - 优先用 AI 解析意图，失败自动回退本地关键词规则
  - 无论成功失败都会 @ 回复并说明原因；同名成员不猜；所有操作写入审计
- 群内管理员指令新增「允许受信任成员 @机器人 用自然语言下指令」开关
- 单测从 78 项增加到 84 项

## v1.0.7

- **变更通知对象改为昵称优先**：openid 改为可留空；留空时群内该昵称唯一就 @ 他，有同名成员才需要补 openid
- **新增成员列表下拉**：从列表选人会自动填入昵称与 openid，不再需要手动去「群与成员」找 openid
- **明确平台限制**：QQ 官方 Bot API 只提供成员 openid，不提供 QQ 号，无法按 QQ 号查人；验证提示改为可操作的引导
- 面板文案同步更新，避免“必须同时填 QQ 号和 openid”的误导

## v1.0.6

- **修复「群与成员」按昵称搜不到人**：搜索改为全角/大小写归一化；待审批申请里的昵称也会出现在结果里；dsh 端新增“全部群”选项，查不到时可跨群搜索
- **修复「DSH 当前会话模型」测试提示“模型返回为空”**：
  - 按 dsh 宿主协议把 `system` 单独传递，消息内容改用 content blocks
  - 只累加 `text-delta` 分片，避免推理分片干扰
  - 读取宿主 `finish` 失败分片，直接显示真实错误码（如 `MISSING_CREDENTIAL` / `NO_ADAPTER`），不再笼统提示“返回为空”
  - 自动采用模型支持的最低推理强度；默认最大输出从 300 调整为 512
- **AI 设置简化**：选择「DSH 当前会话模型」时隐藏厂商预设、模型名称、接口地址和 API Key，并显示“API Key：你无需进行配置，因为已绑定了 DSH 模型”；新增新手三步操作提示
- 单测从 75 项增加到 78 项

## v1.0.5

- **AI 图片审核**：把群消息里的图片交给视觉模型，识别图片内的辱骂文字、广告二维码与引流信息
  - 默认最多 3 张、单张 ≤ 3MB，可在面板调整（1–5 张 / 1–8MB）
  - DSH 模式使用宿主附件服务；OpenAI 兼容模式用 data URI 直传
  - 图片下载带超时、大小限制与内网地址拦截
- **入群审批改为 AI 全权判断**：AI 的通过 / 拒绝直接生效；AI 不确定或置信度不足转人工；黑名单与风险提示的拒绝保留
- **入群审批启用时段**：全天 24 小时 / 仅白天 / 仅晚上 / 群活跃时（最近 N 分钟有消息），按北京时间
- **AI 入群验证（日常题为主、算术题为辅）**：算术题用本地计算校正答案；日常题连错 2 次自动换成算术题；成员输入“换题 / 太难了 / 不会”会换一道简单题；答错或超时按配置踢出
- 新增对应配置项与审计记录（出题、判卷、图片判定都会留痕）
- 单测从 68 项增加到 75 项

## v1.0.4

- 新增 **AI 辅助审核**（默认关闭）：本地违规词/正则没命中时，再由模型判断辱骂、广告、刷屏
  - 支持复用 **DSH 当前会话模型**，也支持任意 **OpenAI 兼容接口**
  - 内置 DeepSeek / 豆包（火山方舟）/ 通义千问（百炼）/ 智谱 GLM / 小米 MiMo / 本地 Ollama / LM Studio 预设
  - 违规防护可选「识别即处置」或「只记录建议」；入群审批可选「只给建议」或「自动通过/拒绝」
  - 模型输出强制 JSON 校验，失败重试一次后回退本地规则；带超时、熔断、并发上限、每群每分钟限流与结果缓存
  - 新增「测试当前模型」按钮；审计记录模型、置信度与命中缓存情况
- 单测从 61 项增加到 68 项

## v1.0.3

- **修复群聊 @ 失效**：改用官方 markdown 标签 `<qqbot-at-user id="member_openid" />`；旧的 `<@openid>` 已弃用，在群聊里不会渲染。旧模板里的 `<@...>` 会自动转换成新标签
- **修复通知对象匹配**：成员台账没有记录时，用官方昵称接口兜底核对昵称与 openid；新增「验证通知对象」按钮，确认不匹配会阻止保存，并把填成 QQ 号的情况单独提示
- **统一两处管理界面**：dsh 内置设置页补齐为与独立控制台相同的 9 个标签页（总览 / 违规防护 / 入群 / 公告 / 群与成员 / 黑名单 / 审计 / 修改日志 / 设置），字段一致、读写同一份配置；dsh 端也补上首页设备信息卡、变更通知对象、局域网面板、群指令、改密、配置导入/导出
- 入群「拒绝理由」现在会真正保存，并在手动拒绝时作为默认理由
- 单测从 61 项增加到 63 项

## v1.0.2

- 新增独立局域网控制台（默认 `0.0.0.0:8790`），不再依赖 dsh 设置页
- 首次访问由部署方设置两个密码：8–64 位，必须同时包含字母和数字，且两个密码不能相同
- 双密码分权：最高管理员直接生效；普通管理员可改全部设置，但机器人级设置需要三次确认
- 密码以 PBKDF2 哈希保存，会话 Cookie + CSRF 校验 + 登录失败限流
- 普通管理员修改机器人级设置需三次确认，并向所有已加入群发送变更日志；最高管理员直接保存，且**不在群里发任何消息，只在本地记录**。变更通知需同时配置昵称与 QQ 号（openid），且仅普通管理员修改时 @ 该成员；其余情况只发日志
- 新增修改日志：记录设置保存、密码修改、配置导入，含操作者、来源 IP 与变更摘要，支持搜索和 CSV 导出
- 新增首页设备信息卡：机器人账号、插件 / WebUI / NapCat / 系统版本、CPU 型号与占用、内存与进程占用
- 新增信任成员豁免、群内管理员指令
- 新增模糊变体匹配、图片广告/卡片检测
- 新增违规累计黑名单（跨天保留、自动拒绝再次申请）
- 新增新成员观察期（默认 10 分钟，可按群自定义）
- 新增入群答题（答题通过后才欢迎，超时/答错按配置处理）
- 新增按群独立覆盖（动作、禁言时长、词表、观察期、欢迎语）
- 新增配置导出/导入、黑名单管理、审计筛选与 CSV 导出
- 面板 UI 重写：响应式布局、角色分权、状态卡片、表单分组
- 单测从 40 项增加到 58 项

## v1.0.1

- 新增跨平台兼容性自检模块
- 面板新增「兼容性自检」与「网络连通性检测」
- 新增 `npm run doctor`
- `package.json` 增加 `engines.node >= 24.9.0` 与 `os: win32 / linux / darwin`
- 违规警告优先使用被动回复，减少主动消息额度消耗
- Markdown 未授权时自动降级纯文本

## v1.0.0

- 从原版 `dsh-qqbot` 重写为纯群管理插件
- 移除全部 AI 对话、表情包、图片、语音相关模块
- 保留并重写违规防护、入群审批、入群欢迎、公告、群与成员管理
- 新增六页 Web 面板
- 体积从约 15.47 MB 源码降至约 187 KB，发布 zip 约 81 KB

---
