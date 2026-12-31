<div align="center">

<img src="./docs/banner.png" alt="Rich Table" />

<p>
  <b>🔀 合并单元格 &nbsp;·&nbsp; 🏷️ 类型列 &nbsp;·&nbsp; 🎨 样式设置 &nbsp;·&nbsp; 🧊 冻结行列 &nbsp;·&nbsp; 🔽 排序筛选 &nbsp;·&nbsp; Σ 统计行 &nbsp;·&nbsp; 📑 多表工作簿 &nbsp;·&nbsp; 🗂️ 看板 &nbsp;·&nbsp; 📅 日历 &nbsp;·&nbsp; 🔗 双链补全 &nbsp;·&nbsp; 📐 数学公式</b>
</p>

<p>
  <a href="https://github.com/SdKay/obsidian-rich-table/releases/latest">
    <img src="https://img.shields.io/github/v/release/SdKay/obsidian-rich-table?style=flat-square&color=7c3aed" alt="最新版本" />
  </a>
  <a href="https://github.com/SdKay/obsidian-rich-table/releases">
    <img src="https://img.shields.io/github/downloads/SdKay/obsidian-rich-table/total?style=flat-square&color=brightgreen" alt="总下载量" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/SdKay/obsidian-rich-table?style=flat-square" alt="许可证" />
  </a>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <img src="https://img.shields.io/badge/Obsidian-社区插件-7c3aed?style=flat-square&logo=obsidian&logoColor=white" alt="Obsidian 社区插件" />
  </a>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <img src="https://img.shields.io/badge/dynamic/json?logo=obsidian&style=flat-square&color=%237c3aed&label=obsidian%20downloads&query=%24%5B%22rich-table%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json" alt="Obsidian 社区下载量" />
  </a>
  <a href="https://paypal.me/ssdking">
    <img src="https://img.shields.io/badge/赞助-PayPal-003087?style=flat-square&logo=paypal&logoColor=white" alt="通过 PayPal 赞助" />
  </a>
</p>

<p>
  <a href="https://www.sdking.fun/wiki/rich-table/"><b>📖 在线文档</b></a> ·
  <a href="#安装">安装</a> ·
  <a href="#快速上手">快速上手</a> ·
  <a href="#功能演示">演示</a> ·
  <a href="#更多功能">更多功能</a> ·
  <a href="README.md">English</a>
</p>

<table>
  <tr>
    <td align="center" width="260">
      <img src="docs/wechat-qrcode.jpg" alt="微信公众号二维码" width="120" />
      <br/><sub>扫码关注公众号<br/>获取更多 Obsidian 插件与效率工具资讯</sub>
    </td>
    <td align="center" width="260">
      <a href="https://discord.gg/ATCuQFeG">
        <img src="https://img.shields.io/badge/Discord-加入讨论组-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="加入 Discord 讨论组" />
      </a>
      <br/><sub>使用问题、功能建议、经验交流<br/><a href="https://discord.gg/ATCuQFeG">discord.gg/ATCuQFeG</a></sub>
    </td>
  </tr>
</table>

<table>
  <thead>
    <tr><th colspan="3">我开发的其他插件</th></tr>
    <tr><th>插件</th><th>简介</th><th>Obsidian 安装页</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><a href="https://github.com/SdKay/obsidian-rich-view"><b>Rich View</b></a></td>
      <td>在笔记中直接显示 draw.io、Visio、PowerPoint</td>
      <td><a href="obsidian://show-plugin?id=rich-view">在 Obsidian 中打开</a></td>
    </tr>
    <tr>
      <td><a href="https://github.com/SdKay/obsidian-rich-search"><b>Rich Search</b></a></td>
      <td>
        <b>搜索能力：</b>范围、正则、全词、大小写、历史记录<br/>
        <b>跨文件：</b>PPT, Excel, Draw.io, Visio, Excalidraw, pdf
      </td>
      <td><a href="obsidian://show-plugin?id=rich-search">在 Obsidian 中打开</a></td>
    </tr>
  </tbody>
</table>

</div>

---

> `rich-table` 代码块不是标准 Markdown：需要下列某个宿主，编辑器或网站才会把它显示成表格。GitHub 预览中它只是一段代码。

**不止 Obsidian。** 表格格式、渲染和编辑层是独立的 npm 包 [rich-table](https://github.com/SdKay/rich-table)，本插件是它的宿主之一：

| 平台 | 仓库 | 能力 |
|------|------|------|
| Obsidian | 本仓库 | 显示与编辑 |
| VS Code | [rich-table-vscode](https://github.com/SdKay/rich-table-vscode) | 在 Markdown 预览中显示表格，只读（原型） |
| Joplin | [rich-table-joplin](https://github.com/SdKay/rich-table-joplin) | 在笔记阅读区显示表格，只读（原型） |
| Hexo | [rich-table-hexo](https://github.com/SdKay/rich-table-hexo) | 在静态网站上显示表格，只读（原型） |
| 自己的应用或网页 | [rich-table](https://github.com/SdKay/rich-table) | `@sdkxyx/rich-table-core`、`-render`、`-editor`、`-xlsx` |

为 Obsidian 打造的富交互表格插件——支持单元格合并、内联编辑、双链自动补全、类型列、数学公式、列表、图片、拖拽排序等功能。

<div align="center">
<p>
  <img src="docs/zh/index-overview.png" alt="Rich Table" width="700" />
</p>
</div>

---

## 安装

**推荐 — 社区插件浏览器：**

1. 打开 **设置 → 第三方插件 → 浏览**
2. 搜索 **Rich Table** 并安装
3. 启用插件

或直接跳转：[在 Obsidian 中打开](https://obsidian.md/plugins?id=rich-table)

**手动安装：** 将 `main.js`、`manifest.json`、`styles.css` 复制到 `<vault>/.obsidian/plugins/rich-table/`

最低 Obsidian 版本：**1.8.7**

> 📖 装好之后，从在线文档的 [快速开始](https://www.sdking.fun/wiki/rich-table/getting-started/) 读起；遇到问题先看 [常见问题](https://www.sdking.fun/wiki/rich-table/troubleshooting/)。

---

## 快速上手

1. **插入表格**：命令面板运行 **插入 Rich Table**（或点左侧功能栏图标、编辑器右键菜单），在光标处得到一个空块；选一个模板，或点**插入空白表格**选行列数。
2. **转换已有表格**：光标放在 Markdown 表格（或 `+---+` / `┌─┬─┐` 框线文本表格）里，运行 **转为 Rich Table**，就地转换。
3. **开始编辑**：单击单元格输入，双击打开样式面板，点行 / 列选择条打开行列菜单。

<img src="docs/zh/template-picker.gif" alt="快速开始演示" width="700" />

> 📖 完整的分步教程见在线文档：[快速开始](https://www.sdking.fun/wiki/rich-table/getting-started/) · [第一张表格](https://www.sdking.fun/wiki/rich-table/first-table/) · [界面与键盘](https://www.sdking.fun/wiki/rich-table/interface/)

---

## 功能演示

每项功能的详细说明见对应的在线文档章节。

**合并与拆分** — 拖选后点合并；双击单元格可拆分为两行 / 两列。→ [合并与拆分](https://www.sdking.fun/wiki/rich-table/merge-split/)

<img src="docs/zh/merge.gif" alt="合并单元格演示" width="713" />

<img src="docs/zh/split.gif" alt="单元格拆分" width="713" />

**类型列与样式** — 单击切换值，双击设置样式。→ [列类型](https://www.sdking.fun/wiki/rich-table/column-types/) · [外观](https://www.sdking.fun/wiki/rich-table/appearance/)

<img src="docs/zh/set.gif" alt="类型列与样式演示" width="713" />
<img src="docs/zh/style-panel.gif" alt="类型列与样式演示" width="713" />

**行列操作** — 选中后长按已选中的选择条并拖动，整块移动；拖拽边缘调整宽高，双击恢复自适应。→ [行与列](https://www.sdking.fun/wiki/rich-table/rows-columns/)

<img src="docs/zh/reorder.gif" alt="排序与操作演示" width="700" />

<img src="docs/zh/resize.gif" alt="调整宽高演示" width="700" />

**标题、页脚与缩放** — 点击内联编辑，按 Markdown 渲染；状态栏可 25%–400% 缩放。→ [外观](https://www.sdking.fun/wiki/rich-table/appearance/)

<img src="docs/zh/title-footer.gif" alt="标题与备注演示" width="708" />

<img src="docs/demo-zoom.gif" alt="缩放" width="751" />

**排序、筛选、汇总行** — 一次性或自动保持排序；按值筛选；求和 / 平均 / 最小 / 最大 / 计数。→ [排序、筛选与汇总](https://www.sdking.fun/wiki/rich-table/sort-filter-summary/)

<img src="docs/zh/sort.gif" alt="行排序" width="713" />

<img src="docs/zh/filter.gif" alt="表格筛选" width="713" />

<img src="docs/zh/aggregate.gif" alt="汇总行" width="713" />

**折叠、锁定、自适应、主题** — 一键收起表格；锁定后禁用图形化编辑；一键恢复自适应；切换内置主题。→ [收起、锁定与导出图片](https://www.sdking.fun/wiki/rich-table/collapse-lock-export/) · [外观](https://www.sdking.fun/wiki/rich-table/appearance/)

<img src="docs/zh/collapse.gif" alt="表格折叠/展开" width="708" />

<img src="docs/zh/lock.gif" alt="表格锁定" width="713" />

<img src="docs/demo-14-autofit.gif" alt="一键自适应" width="473" />

<img src="docs/zh/themes.gif" alt="主题切换" width="708" />

**状态栏、转置、嵌套表格** — 选区统计；行列互换；单元格内嵌套完整的表格。→ [界面与键盘](https://www.sdking.fun/wiki/rich-table/interface/) · [嵌套表格](https://www.sdking.fun/wiki/rich-table/nested-tables/)

<img src="docs/zh/status-bar.png" alt="状态栏" width="700" />

<img src="docs/demo-transpose.gif" alt="行列转置" width="489" />

<img src="docs/zh/nested-tables-overview.png" alt="嵌套表格" width="567" />

**与 Excel / Markdown 互通** — 从 Excel / Sheets / Markdown 粘贴表格，复制选区为 Excel 或 Markdown，导出 `.xlsx`。→ [Excel 互通](https://www.sdking.fun/wiki/rich-table/excel-interop/)

<img src="docs/demo-copy-from-excel.gif" alt="demo-copy-from-excel" width="696" />

**引用外部 Excel 文件** — 直接显示并编辑库中的 `.xlsx`（含多 sheet、合并），改文件后自动刷新。→ [外部 xlsx 文件](https://www.sdking.fun/wiki/rich-table/external-xlsx/)

<img src="docs/demo-external-xlsx.gif" alt="外部 xlsx" width="800" />

**自动填充** — 选中整行或整列，按数字、带圈数字、罗马数字或日期序列填充。→ [公式与自动填充](https://www.sdking.fun/wiki/rich-table/formulas/)

---

## 更多功能

| 功能 | 一句话 | 文档 |
|------|--------|------|
| 键盘操作 | 方向键、`Tab`、`Enter`、`Esc` 在单元格间移动与编辑 | [界面与键盘](https://www.sdking.fun/wiki/rich-table/interface/) |
| 公式 | 单元格里输入 `=`，支持四则运算与 `SUM`/`AVG`/`MIN`/`MAX`/`COUNT`，引用跟随行列 | [公式与自动填充](https://www.sdking.fun/wiki/rich-table/formulas/) |
| 多 sheet 工作簿 | 一个块里放多张表，以页签切换 | [多 Sheet](https://www.sdking.fun/wiki/rich-table/workbook/) |
| 看板与日历 | 同一份数据按列分组成看板，或按日期排成日历 | [看板与日历](https://www.sdking.fun/wiki/rich-table/views/) |
| 任务表 | 用 Tasks 风格的查询把库里的任务列成表 | [任务表](https://www.sdking.fun/wiki/rich-table/tasks-table/) |
| 内置主题 | `academic`（三线表）与 `grid`（全边框），以及可用 CSS 变量微调 | [外观](https://www.sdking.fun/wiki/rich-table/appearance/) |
| 设置 | 阅读模式编辑、单击编辑、默认主题、笔记编辑器、左侧工具栏按钮、自定义类型等 | [设置](https://www.sdking.fun/wiki/rich-table/settings/) |
| 场景案例 | 项目跟踪、预算表、外部 Excel、复杂报表，附可直接粘贴的块 | [场景案例](https://www.sdking.fun/wiki/rich-table/scenarios/) |
| 格式说明 | `rich-table` 块的 YAML 字段、样式目标、向后兼容规则 | [块字段](https://www.sdking.fun/wiki/rich-table/block-fields/) · [兼容性与格式](https://www.sdking.fun/wiki/rich-table/compatibility/) |
| 常见问题 | 右键菜单、阅读模式、版本提示等 | [常见问题](https://www.sdking.fun/wiki/rich-table/troubleshooting/) |

界面语言跟随 Obsidian 的语言设置：English、简体中文、Deutsch、Français、日本語、한국어（德、法、日、韩为机器翻译，欢迎通过 PR 修正 `src/i18n/` 下的文件）。

### Claude Code Skill 与命令行

仓库附带一个 [skill](skills/obsidian-rich-table/SKILL.md)，让 Claude Code 等 AI 助手直接在库中创建和修改 `rich-table` 块；同时提供不依赖 Obsidian 的命令行工具 `rich-table.cjs`。

```bash
npx skills add SdKay/obsidian-rich-table -g -a claude-code
```

详见 [Agent Skill 与命令行](https://www.sdking.fun/wiki/rich-table/agent-skill/)。

---

## 为什么选择 Rich Table？

与 Obsidian 原生 Markdown 表格、以及其他几款社区表格插件（含维护状态各异的项目）的详细对比。评估基于 2026-09 各仓库的公开 README/文档，具体功能可能随版本更新变化。

图例：🟢 完全支持　🔴 不支持　🟡 部分支持 / 有限制

<table>
<thead>
<tr>
<th colspan="2">维度</th>
<th><a href="https://github.com/SdKay/obsidian-rich-table">Rich Table</a></th>
<th><a href="https://www.markdownguide.org/extended-syntax/#tables">原生 Markdown 表格</a></th>
<th><a href="https://github.com/tgrosinger/advanced-tables-obsidian">Advanced Tables</a></th>
<th><a href="https://github.com/aidenlx/table-extended">Table Extended</a></th>
<th><a href="https://github.com/niconekoru/obsidan-advanced-table-xt">Advanced Table XT</a></th>
<th><a href="https://github.com/pistacchio/obsidian-enhanced-tables">Enhanced Tables</a></th>
<th><a href="https://github.com/moranrs/table-master">Table Master</a></th>
<th><a href="https://github.com/yaye-work/obsidian-better-tables">Better Tables</a></th>
<th><a href="https://github.com/maniarasan-zuper/smart-table">Smart Table</a></th>
</tr>
</thead>
<tbody>

<tr><td rowspan="2"><b>数据格式与存储</b></td><td>数据载体</td><td>YAML 代码块</td><td>MD 原生</td><td>MD 原生</td><td>MD（MMD6）</td><td>MD 原生</td><td>MD + YAML config</td><td>MD 原生</td><td>MD + 隐藏注释</td><td>JSON 代码块</td></tr>
<tr><td>Obsidian外使用？</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🔴</td></tr>

<tr><td rowspan="7"><b>单元格内容能力</b></td><td>单元格内联点击编辑</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>富文本（粗体/链接/图片等）</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🟡</td><td>🔴</td></tr>
<tr><td>cell 内 list</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td>双链自动补全</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td></tr>
<tr><td>LaTeX 数学公式</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>多行内容</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td></tr>
<tr><td><b>类型化列（状态/优先级/日期…）</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>

<tr><td rowspan="6"><b>结构编辑</b></td><td><b>单元格合并 / 拆分</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>拖拽调整列宽/行高</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td></tr>
<tr><td><b>自动调整行高列宽</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>拖拽排序行/列</b></td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>插入/删除/隐藏行列</td><td>🟢</td><td>🟡</td><td>🟢</td><td>🟡</td><td>🟡</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td>整表转置（行列互换）</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="8"><b>数据操作</b></td><td>排序</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>按值筛选行</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>单元格公式</b></td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>汇总 / 统计行</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>从 Excel / 网页粘贴表格</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td></tr>
<tr><td>导出 CSV</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td></tr>
<tr><td><b>导出 / 载入 .xlsx</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>嵌套表格</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="5"><b>样式与外观</b></td><td>单元格 / 行 / 列自定义样式</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>内置主题</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>列对齐方式</b></td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🟢</td></tr>
<tr><td><b>表格标题 / 底部备注</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟡</td><td>🔴</td><td>🔴</td></tr>
<tr><td><b>整表缩放</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="3"><b>交互与可用性</b></td><td>键盘方向键 / Tab / Enter 导航</td><td>🟢</td><td>🔴</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🟢</td><td>🟢</td><td>🔴</td></tr>
<tr><td><b>冻结行/列</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>表格锁定</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

<tr><td rowspan="3"><b>其他特性</b></td><td><b>多 Sheet 工作簿</b></td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>看板（Kanban）/ 日历视图</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>
<tr><td>表格快照导出（PNG/SVG）</td><td>🟢</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td><td>🔴</td></tr>

</tbody>
</table>

---

## 许可证

[AGPL-3.0](LICENSE)——衍生作品须以相同协议开源。

**商业授权**请联系：sdkxyx@gmail.com

---

## 致谢

.xlsx 的解析与写入基于 [@office-kit/xlsx](https://github.com/office-kit/xlsx) 开源库实现。

---

## 赞助支持
Rich Table 是完全免费开源的插件，采用 AGPL-3.0 协议开源。如果这个插件提升了你的笔记效率，欢迎通过自愿捐赠支持后续开发，你的支持是持续修复问题、新增功能、适配 Obsidian 新版本的最大动力。

### 🌍 PayPal
[![通过 PayPal 赞助](https://img.shields.io/badge/赞助-PayPal-003087?style=flat-square&logo=paypal&logoColor=white)](https://paypal.me/ssdking)

### 🧧 微信 / 支付宝
| 微信支付 | 支付宝 |
|:---:|:---:|
| <img src="docs/wechat-donate.jpg" width="120" alt="微信赞助收款码" /> | <img src="docs/alipay-donate.jpg" width="120" alt="支付宝赞助收款码" /> |

感谢支持！🙏

---

## 支持与反馈

问题反馈与功能建议：[GitHub Issues](https://github.com/SdKay/obsidian-rich-table/issues)

---

[![Star History Chart](https://api.star-history.com/svg?repos=SdKay/obsidian-rich-table&type=Date)](https://star-history.com/#SdKay/obsidian-rich-table&Date)


<p>
  <a href="https://obsidian.md/plugins?id=rich-table">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SdKay/obsidian-rich-table/stats/downloads-dark.svg" />
      <img src="https://raw.githubusercontent.com/SdKay/obsidian-rich-table/stats/downloads-light.svg" alt="Obsidian community downloads over time" width="720" />
    </picture>
  </a>
</p>
