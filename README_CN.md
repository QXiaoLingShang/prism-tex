<h1 align="center">
  <img src="./assets/icon.svg" width="100" height="100" alt="" /><br />
  PrismTeX
</h1>

<p align="center">
  <strong>一款适用于 Obsidian 桌面端的 VS Code 风格 LaTeX 智能补全插件。</strong><br />
  支持 MathJax 实时预览和 <kbd>Tab</kbd> 占位符跳转。
</p>

<p align="center">
  <a href="https://github.com/QXiaoLingShang/prism-tex/releases/latest"><img src="https://img.shields.io/github/v/release/QXiaoLingShang/prism-tex?sort=semver&amp;color=6545C8" alt="GitHub Release" /></a>
  <a href="https://github.com/QXiaoLingShang/prism-tex/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/QXiaoLingShang/prism-tex/ci.yml?branch=main&amp;label=CI" alt="CI" /></a>
  <a href="https://obsidian.md/"><img src="https://img.shields.io/badge/Obsidian-1.0.0%2B-7955D9?logo=obsidian&amp;logoColor=white" alt="Obsidian 1.0.0+" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-167D72" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong> · <a href="./CHANGELOG_CN.md">更新日志</a>
</p>

> [!IMPORTANT]
> **[命令快捷键](#命令快捷键)默认留空。** 在 Obsidian **设置 → 快捷键** 中搜索 `PrismTeX` 即可绑定。旧版插件内的键位需重新设置。
>
> 自动补全、短码展开和 `Tab` 跳转无需配置。

<p align="center">
  <img src="./assets/prism-tex-zh-CN.gif" width="880" alt="在 Obsidian 里输入 \fra，选中 \dfrac，三次 Tab 依次插入分式、跳到分母、跳出分式。" />
</p>

## 核心功能

- **[命令补全](#公式内按键)** · 插入前预览 LaTeX 命令和环境的渲染结果。
- **[公式结构](#公式结构)** · 高亮配对符号、补全环境名，定位缺失或不匹配的结束标签。
- **实时预览** · 输入、移动光标或选取文本时，持续显示当前行内公式。在 **设置 → PrismTeX → 实时预览** 中可开启块公式浮动预览。
- **[短码输入](#短码输入)** · 按 `Tab` 将 `ff` 展开为分式，再用 `sq` 嵌套根式。
- **[矩阵编辑](#矩阵与多行公式)** · 指定矩阵尺寸、逐格跳转、插入行列。
- **[自定义规则](#自定义片段)** · 预览多行模板，为内置或自定义命令绑定短码。

## 安装

打开 **设置 → 第三方插件 → 浏览**，搜索 [PrismTeX](https://community.obsidian.md/plugins/prism-tex)，安装并启用。

<details>
<summary>手动安装与源码构建</summary>

从[最新版本](https://github.com/QXiaoLingShang/prism-tex/releases/latest)下载 `main.js`、`manifest.json` 和 `styles.css`，或执行以下命令从源码构建。

```sh
pnpm install --frozen-lockfile
pnpm run build
```

将这三个文件复制到 `<仓库目录>/.obsidian/plugins/prism-tex/`。
重新加载 Obsidian，在 **设置 → 第三方插件** 中启用 **PrismTeX**。

</details>

## 公式内按键

在 `$…$` 或 `$$…$$` 中输入 `\fra`，按 `↓` 选中 `\dfrac`。按 `Tab` 插入分式，填写分子后按 `Tab` 跳到分母，再按 `Tab` 跳出分式。

| 按键 | 操作 |
| --- | --- |
| `\` | 输入命令前缀，触发自动补全 |
| `↑` / `↓` | 切换并预览候选项 |
| `Tab` 或 `Enter` | 插入选中项 |
| `Tab` / `Shift+Tab` | 跳至下一个或上一个占位符 |
| `Ctrl+I`（macOS 为 `Cmd+I`） | 补全列表打开时切换详情，其他情况下保留编辑器的斜体快捷键 |
| `Esc` | 关闭补全列表或结束占位符导航 |

在 **设置 → PrismTeX → 命令补全** 中，可分别开关 `Tab` 和 `Enter` 确认。开启「避开当前公式预览」可减少候选列表对预览的遮挡。

## 公式结构

- **配对高亮** · 将光标移至 `\left(` 等定界符旁，或移入 `\begin{…}`、`\end{…}` 标签，两端会同时高亮。
- **环境补全** · 在 `aligned` 内嵌套的 `pmatrix` 中，输入 `\end{p` 并按 `Tab`，即可补全为 `\end{pmatrix}`。已有结束标签的环境会被跳过。
- **错误定位** · 将光标留在外层定界符已闭合的公式内，暂停输入后，悬停在波浪线上可查看原因。

| 公式类型 | 检查范围 |
| --- | --- |
| 行内公式与块公式 | 多余的 `}`、孤立的 `\end`、环境名不匹配或嵌套顺序错误 |
| 块公式（`$$…$$`） | 额外跨行检查缺失的 `}` 和 `\end{…}` |

每次标出一处错误。例如，缺少 `\end{aligned}` 时，波浪线会标在 `\begin{aligned}` 下方。在环境结束处输入 `\end{` 并按 `Tab` 即可补全。

在 **设置 → PrismTeX → 常规** 中关闭「公式结构错误提示」即可隐藏波浪线，配对高亮和环境补全仍然可用。

## 命令快捷键

在命令面板中搜索 `PrismTeX`，即可直接执行当前可用的命令。动图采用下列 **Windows 示例键位**，需手动绑定。

| 命令 | 建议键位 |
| --- | --- |
| 开关当前公式的补全列表 | `Ctrl+Shift+J` |
| 切换当前公式浮窗 | `Ctrl+Shift+O` |
| 恢复矩阵导航 | `Ctrl+Shift+L` |
| 在下方插入矩阵行 | `Alt+Shift+↓` |
| 在右侧插入矩阵列 | `Alt+Shift+→` |
| 退出矩阵或当前环境 | `Alt+Shift+Enter` |

可随时通过命令面板执行「切换自动补全」和「切换行内公式实时预览」。

> [!WARNING]
> `Ctrl+Space` 可能与输入法切换冲突。若已将它绑定到手动补全，建议在 **设置 → 快捷键** 中改用其他组合键。

<details>
<summary>在 Obsidian 中为手动补全绑定 Ctrl+Shift+J</summary>

<p align="center">
  <img src="./assets/keys-zh-CN.gif" width="760" alt="在 Obsidian 中为手动补全绑定 Ctrl+Shift+J" />
</p>

</details>

<details>
<summary>隐藏和恢复预览，再切换候选详情</summary>

浮窗开关只作用于当前公式，移出公式后自动恢复。

<p align="center">
  <img src="./assets/popups-zh-CN.gif" width="760" alt="隐藏和恢复预览，再切换候选详情" />
</p>

</details>

## 短码输入

点状下划线表示当前输入可用 `Tab` 展开。输入 `ff` 后按 `Tab` 插入分式。在分子中输入 `sq` 再按 `Tab`，可嵌套根式。

完整命令名如 `sin`、`Gamma` 也可直接展开。在占位符或单元格导航期间，`Tab` 保留这些名称并跳到下一处。此时输入 `\sin` 可从列表补全。

| 短码 | 命令 |
| --- | --- |
| `ff` / `fr`、`df`、`tf` | `\frac`、`\dfrac`、`\tfrac` |
| `sq`、`bin`、`oo` | `\sqrt`、`\binom`、`\infty` |
| `bb`、`bf`、`cal`、`rm` | `\mathbb`、`\mathbf`、`\mathcal`、`\mathrm` |
| `@a`、`@b`、`@g`、`@t`、`@p` | `α`、`β`、`γ`、`θ`、`π` |

<p align="center">
  <img src="./assets/quick-zh-CN.gif" width="760" alt="用 Tab 展开 ff 和 sq，在分子中嵌套根式" />
</p>

## 矩阵与多行公式

在 `$$…$$` 中输入 `\bmat` 查看常用尺寸。补全 `\bmat2x3`，或输入 `bmat2x3` 后按 `Tab`，即可插入 2 行 3 列的矩阵。行列数之间可用 `x` 或 `*`，上限为 1,024 个单元格。

<p align="center">
  <img src="./assets/sizes-zh-CN.gif" width="760" alt="补全 \bmat2x3，用 Tab 逐格填写 2 × 3 矩阵" />
</p>

| 输入 | 结果 |
| --- | --- |
| `\bmat2x3`、`\pmat3` | 2×3 方括号矩阵、3×3 圆括号矩阵 |
| `\mat4x1`、`\eye3` | 四维列向量、三阶单位矩阵 |
| `\cases3`、`\align4` | 三段分段函数、四行对齐等式 |
| `\array2x3` | 2×3 居中对齐阵列 |

- **逐格跳转** · 插入矩阵、行或列后，按 `Tab` 前进，`Shift+Tab` 后退。编辑已有矩阵时，右键单元格，选择「恢复矩阵导航」。
- **源码排版** · 关闭补全列表后，按 `Esc` 结束导航。`Enter` 正常换行，`Tab` 在没有可展开内容时缩进。
- **插入列** · 支持规则矩阵及使用 `l`、`c`、`r` 列格式的阵列。

<details>
<summary>在 2 × 2 矩阵中插入一行一列，扩展为 3 × 3 矩阵</summary>

<p align="center">
  <img src="./assets/edit-zh-CN.gif" width="760" alt="在 2 × 2 矩阵中插入一行一列，扩展为 3 × 3 矩阵" />
</p>

</details>

<details>
<summary>恢复已有矩阵的导航，填入空白单元格后按 Esc 结束</summary>

<p align="center">
  <img src="./assets/resume-zh-CN.gif" width="760" alt="恢复已有矩阵的导航，填入空白单元格后按 Esc 结束" />
</p>

</details>

<details>
<summary>用鼠标从嵌套分式跳到矩阵单元格</summary>

<p align="center">
  <img src="./assets/pointer-zh-CN.gif" width="760" alt="用鼠标从嵌套分式跳到矩阵单元格" />
</p>

</details>

<details>
<summary>用 cases3 输入分段函数</summary>

<p align="center">
  <img src="./assets/cases-zh-CN.gif" width="760" alt="用 cases3 输入分段函数" />
</p>

</details>

<details>
<summary>用 align2 输入对齐等式</summary>

<p align="center">
  <img src="./assets/align-zh-CN.gif" width="760" alt="用 align2 输入对齐等式" />
</p>

</details>

## 自定义片段

打开 **设置 → PrismTeX → 编辑规则**。在「命令」中直接写规则，或点「添加模板」分开填写命令名和正文。将鼠标悬停在 **?** 上，或用 Tab 聚焦问号，即可查看示例。

```text
\dv = \frac{d $1}{d $2}$0 | 导数
```

在「短码」中输入 `dd = dv`，核对预览后点击「应用」。在公式内输入 `dd` 并按 `Tab` 展开，输入 `y`，按 `Tab` 跳到分母，再输入 `x`。

<details>
<summary>定义导数模板并绑定短码 dd</summary>

<p align="center">
  <img src="./assets/rules-zh-CN.gif" width="760" alt="定义导数模板并绑定短码 dd" />
</p>

</details>

<details>
<summary>展开 dd 并用 Tab 填写导数</summary>

<p align="center">
  <img src="./assets/custom-zh-CN.gif" width="760" alt="展开 dd 并用 Tab 填写导数" />
</p>

</details>

<details>
<summary>占位符与短码规则</summary>

`$1`、`$2` 表示占位符，`${1:\frac{a}{b}}` 指定可替换的默认值，`$0` 指定退出位置。

在「短码」中为已有命令绑定简写，每行一条。点击规则所在行可预览展开结果。

| 规则 | 效果 |
| --- | --- |
| `qq = frac` | 为分式增加 `qq`，保留 `ff` 和 `fr` |
| `ff = dfrac` | 仅将 `ff` 改绑到显示分式 |
| `导数 = dv` | 用中文短码展开上面的自定义片段 |
| `dv = -` | 停用 `dv` 直接展开，保留 `\dv` 菜单补全 |

右侧填写目标 ID。同名时，`frac` 指向原定义，`custom:frac` 指向独立的个人变体。单字母变量仅在显式绑定后展开。

说明用两侧带空格的 ` | ` 分隔，`x|y` 保留为公式正文。

</details>

<details>
<summary>转换从 $0 开始编号的模板</summary>

在「添加模板」中选择「转换从 $0 开始的编号」，粘贴模板正文并核对预览。例如，`\frac{$0}{$1}$2` 会转换为 `\frac{$1}{$2}$0`。只有末尾空字段的编号最大时，它才是终点。

转换器只处理数字占位符。重复编号、嵌套占位符和选项列表需要先拆成独立字段。原生模板的同编号字段仍可分别编辑。

</details>

<details>
<summary>块公式中的多行片段</summary>

完整的 LaTeX 环境可直接粘贴。其他多行内容用 `"""` 包围，保留空格和竖线。这两种多行规则仅在 `$$…$$` 中展开。

```text
\steps = \begin{aligned}
  $1 &= $2 \\
  $3 &= $4
\end{aligned}$0

\pair = """
P($1 | $2)
= \frac{$3}{$4}$0
"""
```

</details>

## 反馈与支持

写公式时遇到了问题，或是有更顺手的输入方式想推荐？欢迎[提个 Issue](https://github.com/QXiaoLingShang/prism-tex/issues)，能贴一小段 LaTeX 举例就更好了。

喜欢 PrismTeX 的话，也可以[点个 Star](https://github.com/QXiaoLingShang/prism-tex) ⭐，让更多 Obsidian 用户发现它。

---

[开发指南](./docs/architecture.md) · [MIT](./LICENSE)
