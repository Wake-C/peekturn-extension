<div align="center">
  <img src="icons/icon128.png" width="84" height="84" alt="Peekturn">
  <h1>Peekturn for YouTube</h1>
  <p><strong>YouTube 英文字幕整句合并、同步逐字稿与点词查义 Chrome / Brave 扩展</strong></p>
  <p>中文 · <a href="README.en.md">English</a> · <a href="https://wake-c.github.io/zh/projects/peekturn-extension/">项目主页</a></p>
  <p>
    <img src="https://img.shields.io/badge/version-0.3.3-0066DC?style=flat-square" alt="version 0.3.3">
    <img src="https://img.shields.io/badge/platform-Chrome%20%7C%20Brave-1F2937?style=flat-square" alt="Chrome and Brave">
    <img src="https://img.shields.io/badge/Manifest-V3-334155?style=flat-square" alt="Manifest V3">
    <img src="https://img.shields.io/badge/license-Apache--2.0-2E7D32?style=flat-square" alt="Apache-2.0">
  </p>
</div>

<p align="center">
  <img src="docs/images/zh-youtube-lookup.png" width="880" alt="Peekturn for YouTube 整句字幕、右侧逐字稿与中文语境查词卡片">
</p>

## 功能

- **免费词典**：装好就能查词，英文查 Free Dictionary，中文离线查 ECDICT。
- **整句合并**：配置 AI 后按句合并字幕，保留原文并缓存分组边界。
- **点词查义**：点击字幕或逐字稿里的词，弹窗给出核心释义、语境说明和例句。
- **分层发音**：单词优先放 Wiktionary 音频，短语和例句回退到优选 TTS。
- **同步逐字稿**：支持右侧、下方或收起，当前句停在第 3 行，支持一键复制全文。
- **专注模式**：隐藏多余元素，支持浅色/深色背景、可选评论和暂停联动。

## 快速开始

1. 从 [GitHub Releases](https://github.com/Wake-C/peekturn-extension/releases/latest) 下载 `peekturn-extension-0.3.3.zip` 并解压。
2. 在 Chrome 或 Brave 打开 `chrome://extensions`，打开右上角**开发者模式**。
3. 点击**加载已解压的扩展程序**，选择包含 `manifest.json` 的目录。

直接克隆仓库加载也可以，无运行时依赖，不需要构建。需要视频自带英文字幕；扩展不会强制打开原本关闭的 YouTube 字幕。

## 界面

<table>
  <tr>
    <th align="center">工具栏弹窗</th>
    <th align="center">设置页面</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/zh-popup.png" width="260" alt="Peekturn 工具栏弹窗，已选择简体中文解释语言"></td>
    <td align="center"><img src="docs/images/zh-options.png" width="440" alt="Peekturn 设置页面，已配置 DeepSeek 与简体中文解释语言"></td>
  </tr>
</table>

<sub>截图基于 v0.3.3 实际代码渲染。界面标签使用英文，释义语言可在弹窗与设置页切换 <code>English</code> 或 <code>简体中文</code>。</sub>

<details>
<summary><strong>配置可选 AI（BYOK）</strong></summary>

不配 Key 时默认走免费词典。需要整句合并和语境解释时：

1. 点击工具栏上的 Peekturn 图标，进入 **Settings**（或点 **Set up AI**）。
2. 在 **AI Provider** 里选 **OpenAI**、**Gemini**、**DeepSeek**、**OpenRouter** 或 **Custom**，填好 **Model** 和 **API key**。需要改地址或开关思考模式时展开 **Endpoint & reasoning**。
3. 点 **Save settings**，按提示允许该服务商域名权限。
4. 点 **Test connection** 确认返回结构化结果。

默认关闭思考模式（`disableThinking: true`）以降低延迟，遇到 HTTP 400 会自动去掉可选参数重试一次。API 费用和数据政策以所选服务商为准。

</details>

<details>
<summary><strong>更多细节与限制</strong></summary>

- **查词弹窗**：点击短语或习语中的任意词会尝试识别整个表达；卡片按内容动态计算高度，无内部滚动条，靠近边缘自动避让。
- **播放联动**：查词时自动暂停视频；点卡片外仅在原本正在播放时恢复，点关闭按钮保持暂停。卡片底部提供 **Replay** 和 **Resume**。
- **合并限制**：保留原文不改写，单组间隔 ≤ 1s、时长 ≤ 12s、词数 ≤ 30。加载中或不可用时直接显示原始字幕。
- **发音细节**：支持 `US` / `UK` 口音与自动朗读；优选 `chrome.tts` 会过滤搞怪系统声音。
- **依赖限制**：依赖 YouTube 内部字幕接口（可能随网站变更），不绕过访问限制。

</details>

<details>
<summary><strong>隐私与权限</strong></summary>

- `chrome.storage.local` 锁定为 `TRUSTED_CONTEXTS`，API Key 不暴露给网页或内容脚本。
- 签名字幕 URL 仅留在页面 `MAIN` 世界内存中，不写入磁盘。
- 固定主机权限仅包含 `https://www.youtube.com/*` 和 `https://api.dictionaryapi.dev/*`；BYOK 域名通过 `optional_host_permissions` 按需申请。
- 合并缓存只保存内容指纹、边界和时间（30 天 / 256 条 / 1 MiB LRU），不存字幕原文和密钥。
- 无应用遥测。完整说明见 [docs/privacy.html](docs/privacy.html)。

</details>

<details>
<summary><strong>开发、文档与许可证</strong></summary>

运行检查建议使用 Node.js 22+：

```sh
npm run check     # node --check 语法检查
npm test          # node --test test/*.test.js
npm run package   # 生成 dist/peekturn-extension-0.3.3.zip
```

相关文档：[CONTEXT.md](CONTEXT.md) · [DESIGN.md](DESIGN.md) · [docs/adr/](docs/adr/) · Android 版 [Peekturn](https://github.com/Wake-C/peekturn)。

许可证与致谢：

- 代码：[Apache-2.0](LICENSE)
- 图标：[Phosphor Icons](https://phosphoricons.com/)（MIT，见 [licenses/LICENSE-Phosphor.txt](licenses/LICENSE-Phosphor.txt)）
- 中文离线词典：[ECDICT](https://github.com/skywind3000/ECDICT)（MIT，见 [licenses/LICENSE-ECDICT.txt](licenses/LICENSE-ECDICT.txt)）
- 英文词典与部分发音：[Free Dictionary API](https://dictionaryapi.dev/)（源自 Wiktionary，CC BY-SA 3.0 / 4.0）
- 完整声明：[NOTICE](NOTICE)

</details>
