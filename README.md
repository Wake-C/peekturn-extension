<div align="center">
  <img src="icons/icon128.png" width="76" height="76" alt="Peekturn 图标">
  <h1>Peekturn for YouTube</h1>
  <p>在 YouTube 上阅读完整的英文句子，点击即可查词与理解语境。</p>
  <p><strong>简体中文</strong> · <a href="README.en.md">English</a> · <a href="https://wake-c.github.io/zh/projects/peekturn-extension/">项目主页</a></p>
  <p><code>v0.3.3</code> · Chrome / Brave Manifest V3 · 零构建纯 ES Modules · Apache-2.0</p>
</div>

<p align="center">
  <img src="docs/images/zh-youtube-lookup.png" width="880" alt="Peekturn for YouTube 展示整句英文字幕、右侧逐字稿与中文语境释义弹窗">
</p>

## 解决什么问题

YouTube 原生英文字幕常被切分成零碎短句，遇到习语或生词时切换标签页查词会打断观看节奏。

**Peekturn for YouTube** 是 **Peekturn** 产品系列的桌面浏览器伴侣（与 Android 版 [Peekturn](https://github.com/Wake-C/peekturn) 同源）。它将零散的字幕片段整理为完整句子，在播放器与逐字稿中提供贴近点击词的单次渲染、无内部滚动条查词卡片，并兼顾零配置开箱即用与可选 BYOK AI 深度解析。

界面采用 Crystal Liquid Glass（浅色）与 Focus Dark（纯黑）视觉体系，统一使用 `#0066DC` 钴蓝强调色、Cat 2 奶白折纸猫图标与 Phosphor Icons（Regular + Fill），在亮暗视频画面上都保持高可读性。

## 界面预览

<table>
  <tr>
    <th align="center">工具栏弹窗（Toolbar Popup）</th>
    <th align="center">设置页面（Settings Page）</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/zh-popup.png" width="280" alt="Peekturn 工具栏弹窗，已选择简体中文解释语言并显示免费词典状态"></td>
    <td align="center"><img src="docs/images/zh-options.png" width="460" alt="Peekturn 设置页面，已配置 DeepSeek BYOK AI 与简体中文解释语言"></td>
  </tr>
</table>

<sub>以上截图均基于 v0.3.3 真实 HTML / CSS / JS 渲染。扩展控制项使用简洁的英文标签，释义语言可在弹窗与设置页切换 <code>English</code> 或 <code>简体中文</code>。</sub>

## 核心特性

- **零配置免费词典（开箱即用）**：无需注册账号或填写 API Key，安装即可查词。英文释义来自 [Free Dictionary API](https://dictionaryapi.dev/)（基于 Wiktionary，本地缓存最多 500 条）；简体中文释义 **100% 离线** 运行，内置精简版 [ECDICT](https://github.com/skywind3000/ECDICT)（约 3.2 万高频词，MIT 许可），支持词形还原回退。
- **可选 BYOK AI 语境释义与整句合并**：支持 OpenAI 兼容接口，内置 **OpenAI**、**Gemini**、**DeepSeek**、**OpenRouter** 与 **Custom** 预设。
  - **整句合并**：保留原始字幕文本不改写，仅按语义边界合并，严控间隔 `≤ 1s`、时长 `≤ 12s`、词数 `≤ 30`。合并结果按内容指纹本地缓存，重开视频直接复用；加载或不可用时自动显示原始字幕。
  - **语境释义**：点击固定表达中的任意词可识别完整短语/习语，呈现通用核心释义、左侧色条语境说明（Context Strip）、双例句及近反义词。
  - **单次渲染无滚动**：查词卡片贴近所点词语自动避让边缘，按内容动态计算高度，避免内部滚动条。
  - **低延迟默认**：默认关闭推理/思考模式（`disableThinking: true`），遇到不支持相关参数的端点自动触发一次 HTTP 400 回退重试。
- **分层发音与播放联动**：单词优先播放 Wiktionary 真人音频，失败后平滑回退至优选的 `chrome.tts` 语音（自动过滤新奇/搞怪声音）；例句与多词短语直接使用 `chrome.tts`。支持美音（`US`）/ 英音（`UK`）与自动朗读。查词时视频自动暂停，点击弹窗外恢复查词前的播放状态；关闭按钮保持暂停，也可一键 **Replay** 或 **Resume**。
- **跟读逐字稿与专注模式**：
  - 逐字稿支持 **Right**（右侧）、**Below**（下方）或 **Hidden**（收起）。当前句固定在第 3 行，上方留出两句回看；点击时间戳跳转，手动滚动时暂缓跟随，顶部支持一键复制全文（不含时间戳）。
  - 点击播放器右下角的 Peekturn 专注按钮或工具栏弹窗中的 **Focus mode** 开关即可进入专注模式。支持浅色 / 深色背景与可选评论区（评论区保留 YouTube 原生配色）。
- **尊重原生 CC 状态**：不强行打开用户原本关闭的 YouTube 字幕。

## 安装

### 方式一：Release 压缩包（推荐）

1. 从 [GitHub Releases](https://github.com/Wake-C/peekturn-extension/releases/latest) 下载 `peekturn-extension-0.3.3.zip` 并解压。
2. 在 Chrome 或 Brave 打开 `chrome://extensions`，开启右上角**开发者模式**。
3. 点击**加载已解压的扩展程序**，选择包含 `manifest.json` 的文件夹。

### 方式二：从源码加载

克隆本仓库后直接在 `chrome://extensions` 中加载仓库根目录即可。项目为纯 ES Modules，**零运行时依赖，无需 npm install 或构建**。

## 配置可选 AI（BYOK）

不配置 AI 时，Peekturn 默认使用**免费词典模式**。需要整句合并和语境释义时：

1. 点击浏览器工具栏中的 **Peekturn** 图标，点击右上角 **Settings**（或模式条上的 **Set up AI**）。
2. 在 **AI Provider** 中选择预设（**OpenAI**、**Gemini**、**DeepSeek**、**OpenRouter** 或 **Custom**），填入 **Model** 与 **API key**。如需自定义接口或调整推理开关，展开 **Endpoint & reasoning**。
3. 点击 **Save settings**；当浏览器请求该服务商域名权限时，选择允许。
4. 点击 **Test connection**，确认返回有效的结构化结果。打开带英文字幕的 YouTube 视频即可开始使用。

API 费用与服务商数据处理政策取决于你选择的服务。

## 隐私与权限

- **本地凭据隔离**：`chrome.storage.local` 锁定为 `TRUSTED_CONTEXTS`，API 密钥不会暴露给网页或内容脚本；签名字幕地址仅保留在页面 `MAIN` 世界内存中，不落盘。
- **最小权限原则**：固定主机权限仅包含 `https://www.youtube.com/*` 与 `https://api.dictionaryapi.dev/*`；BYOK 服务商域名通过 `optional_host_permissions` 按需申请。
- **仅哈希缓存，零遥测**：合并缓存仅保存内容指纹、分组边界与时间信息（30 天 / 256 条 / 1 MiB LRU 淘汰），不含字幕原文或密钥。扩展不发送任何应用遥测。
- **数据流向**：使用免费英文词典时仅查询所选词；使用离线 ECDICT 时不产生网络请求；启用 BYOK AI 后，查词会向你配置的服务商发送所选词、附近字幕、视频标题与时间戳，启用整句合并时也会发送字幕片段。完整说明见 [docs/privacy.html](docs/privacy.html)。

扩展依赖视频提供的英文字幕及 YouTube 内部字幕接口（可能随 YouTube 变更），不绕过任何访问限制。

## 开发与文档

加载扩展无需构建。运行检查与打包建议使用 Node.js 22+：

```sh
npm run check     # 对核心 ESM 模块执行 node --check 语法检查
npm test          # 运行 node --test test/*.test.js 单元与集成测试
npm run package   # 校验版本号并生成 dist/peekturn-extension-0.3.3.zip
```

设计与架构文档：[CONTEXT.md](CONTEXT.md)（领域术语） · [DESIGN.md](DESIGN.md)（视觉与交互规范） · [docs/adr/](docs/adr/)（架构决策记录）。

## 许可证与致谢

- 本项目代码采用 [Apache License 2.0](LICENSE)。
- 界面图标使用 [Phosphor Icons](https://phosphoricons.com/)（MIT 许可），见 [licenses/LICENSE-Phosphor.txt](licenses/LICENSE-Phosphor.txt)。
- 离线中文词典数据来自 [ECDICT](https://github.com/skywind3000/ECDICT)（MIT 许可），见 [licenses/LICENSE-ECDICT.txt](licenses/LICENSE-ECDICT.txt)。
- 在线英文词典与部分发音音频来自 [Free Dictionary API](https://dictionaryapi.dev/)（源自 Wiktionary，CC BY-SA 3.0 / 4.0）。

完整来源与商标声明见 [NOTICE](NOTICE)。
