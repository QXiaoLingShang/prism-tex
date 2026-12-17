<h1 align="center">
  <img src="./assets/icon.svg" width="100" height="100" alt="" /><br />
  PrismTeX
</h1>

<p align="center">
  <strong>一款适用于 Obsidian 的 VS Code 风格 LaTeX 智能补全插件。</strong><br />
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

<p align="center">
  <img src="./assets/prism-tex-zh-CN.gif" width="880" alt="在 Obsidian 里输入 \fra，选中 \dfrac，三次 Tab 依次插入分式、跳到分母、跳出分式。" />
</p>

## 核心功能

- **命令补全** 支持命令、别名和环境，提供 MathJax 候选预览。
- **短码输入** 支持嵌套片段与占位符跳转。
- **矩阵编辑** 支持自定行列数和独立快捷键。
- **实时预览** 跟随当前公式。在公式内移动光标或选取文本时，仅收起补全列表。

## 安装

### 第三方插件市场（推荐）

1. 在 Obsidian 中打开 **设置 → 第三方插件 → 浏览**，搜索 **PrismTeX** 后点击安装并启用。
2. 也可以直接访问 [Obsidian 插件市场（PrismTeX）](https://community.obsidian.md/plugins/prism-tex) 搜索并安装。

### 手动安装 / 从源码构建

从[最新版本](https://github.com/QXiaoLingShang/prism-tex/releases/latest)下载 `main.js`、`manifest.json` 和 `styles.css`，或执行以下命令从源码构建。

```sh
pnpm install --frozen-lockfile
pnpm run build
```

将这三个文件复制到 `<仓库目录>/.obsidian/plugins/prism-tex/`。
重新加载 Obsidian，在 **设置 → 第三方插件** 中启用 **PrismTeX**。

## 快捷键

在 **设置 → PrismTeX → 命令补全** 中开启「避开当前公式预览」，减少补全浮窗对当前公式的遮挡。默认关闭。

| 按键 | 操作 |
| --- | --- |
| `\` 或 `Ctrl+Space` | 在公式内打开补全列表 |
| `↑` / `↓` | 切换并预览候选项 |
| `Tab` 或 `Enter` | 插入选中项 |
| `Tab` / `Shift+Tab` | 跳至下一个或上一个占位符 |
| `Ctrl+I`（macOS 为 `Cmd+I`） | 补全列表打开时切换详情，其他情况下保留编辑器的斜体快捷键 |
| 按住 `Ctrl` | 临时隐藏浮窗，松开后恢复当前选项 |
| `Esc` | 关闭补全列表或结束占位符导航 |

## 短码输入

输入 `ff` 后按 `Tab` 插入分式。在分子中输入 `sq` 再按 `Tab`，可嵌套根式。

完整命令名如 `sin`、`Gamma` 也可直接展开。在占位符或矩阵单元格中，`Tab` 保留这些名称并跳到下一处。此时输入 `\sin` 可从列表补全。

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

输入 `\bmat` 选择常用尺寸，或输入 `bmat2x3` 后按 `Tab` 直接插入。尺寸按行 × 列指定，也可用 `*` 代替 `x`。每个模板最多包含 1,024 个单元格。

<p align="center">
  <img src="./assets/sizes-zh-CN.gif" width="760" alt="选择 2 × 3 矩阵，用 Tab 逐格填写" />
</p>

| 输入 | 结果 |
| --- | --- |
| `\bmat2x3`、`\pmat3` | 2×3 方括号矩阵、3×3 圆括号矩阵 |
| `\mat4x1`、`\eye3` | 四维列向量、三阶单位矩阵 |
| `\cases3`、`\align4` | 三段分段函数、四行对齐等式 |
| `\array2x3` | 2×3 居中对齐阵列 |

点击占位框或按 `Tab` / `Shift+Tab` 在单元格间移动。增列适用于规则矩阵和使用 `l`、`c`、`r` 列格式的阵列。

| 默认按键 | 操作 |
| --- | --- |
| `Enter` | 在当前行下方插入一行 |
| `Alt+→` | 在当前列右侧插入一列 |
| `Ctrl+Enter` | 退出当前环境 |

<details>
<summary>用鼠标从嵌套分式跳到矩阵单元格</summary>

<p align="center">
  <img src="./assets/pointer-zh-CN.gif" width="760" alt="用鼠标从嵌套分式跳到矩阵单元格" />
</p>

</details>

<details>
<summary>在 2 × 2 矩阵中间插入行和列</summary>

<p align="center">
  <img src="./assets/edit-zh-CN.gif" width="760" alt="在 2 × 2 矩阵中间插入行和列" />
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

## 快捷键设置

在 **设置 → PrismTeX → 矩阵快捷键** 中可统一关闭矩阵编辑快捷键，保留 `Tab` 导航。点击键位可重新录入，按 `Esc` 取消。**×** 清除绑定，**↺** 恢复默认。

要让 `Enter` 用于普通换行，可清除增行键或将其改为 `Shift+Enter`。

列表打开时，关闭 `Tab` 确认会将该键交还编辑器。关闭短码输入只影响列表关闭时的直接展开。

<details>
<summary>修改、清除和恢复增行快捷键</summary>

<p align="center">
  <img src="./assets/keys-zh-CN.gif" width="760" alt="修改、清除和恢复增行快捷键" />
</p>

</details>

## 自定义片段

打开 **设置 → PrismTeX → 编辑规则**。在「命令」中直接写规则，或点「添加模板」分开填写命令名和正文。将鼠标悬停在 **?** 上，或用 Tab 聚焦问号，即可查看示例。

```text
\dv = \frac{d $1}{d $2}$0 | 导数
```

`$1`、`$2` 表示占位符，`${1:\frac{a}{b}}` 指定可替换的默认值，`$0` 指定退出位置。

在「短码」中为已有命令绑定简写，每行一条。点击规则所在行可预览展开结果。

| 规则 | 效果 |
| --- | --- |
| `qq = frac` | 为分式增加 `qq`，保留 `ff` 和 `fr` |
| `ff = dfrac` | 仅将 `ff` 改绑到显示分式 |
| `导数 = dv` | 用中文短码展开上面的自定义片段 |
| `dv = -` | 停用 `dv` 直接展开，保留 `\dv` 菜单补全 |

右侧填写目标 ID。同名时，`frac` 指向原定义，`custom:frac` 指向独立的个人变体。单字母变量仅在显式绑定后展开。

说明用两侧带空格的 ` | ` 分隔，`x|y` 保留为公式正文。试填确认后点击「应用」。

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

<details>
<summary>展开自定义导数片段</summary>

<p align="center">
  <img src="./assets/custom-zh-CN.gif" width="760" alt="展开自定义导数片段" />
</p>

</details>

## 反馈与支持

写公式时遇到了问题，或是有更顺手的输入方式想推荐？欢迎[提个 Issue](https://github.com/QXiaoLingShang/prism-tex/issues)，能贴一小段 LaTeX 举例就更好了。

喜欢 PrismTeX 的话，也可以[点个 Star](https://github.com/QXiaoLingShang/prism-tex) ⭐，让更多 Obsidian 用户发现它。

---

[开发指南](./docs/architecture.md) · [MIT](./LICENSE)
