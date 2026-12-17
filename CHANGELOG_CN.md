# 更新日志

[English](./CHANGELOG.md) · [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)

## [未发布]

### 新增

- 块公式支持多行自定义片段，可直接粘贴完整的 LaTeX 环境或使用三引号块。

### 变更

- 将插件标记为仅桌面端可用，并把清单描述改为“A VS Code-style LaTeX autocomplete plugin.”
- 在中英文 README 中突出 GitHub Issues 入口，并建议反馈时附上简短的 LaTeX 示例。
- 短码展开不再受菜单使用历史影响。候选详情按自定义命令生效后的实际绑定显示短码。

### 修复

- 使用完整标签覆盖命令时保留原短码。未填写说明的自定义片段使用当前界面语言。
- 矩阵全名与缩写使用相同的默认尺寸。光标位于尺寸分隔符 `*` 前时，Tab 不再只展开左侧内容。
- 自定义片段保留成对竖线、转义美元符号和默认值内的 TeX 分组。补全与提示共用同一套解析规则。
- 函数补全复用已有参数。无效果的展开不再占用 Tab，省略 `$0` 的顶层片段也能跳过末尾定界符。

## [0.4.4] - 2026-12-16

### 修复

- 适用于 Obsidian 1.5.7 及以上版本的详情快捷键绑定改用审核扫描可识别的版本保护写法，使发布通过兼容性检查，同时保留旧版本的原有回退行为。

## [0.4.3] - 2026-12-16

### 修复

- 补全列表打开时，`Ctrl+I`（macOS 为 `Cmd+I`）切换详情面板，不再改写公式。列表关闭后恢复编辑器的斜体快捷键。

### 变更

- 重组编辑器、设置和共享界面模块，插件与测试启用 TypeScript 严格模式。
- 发布脚本移至 `scripts/`，在 `docs/` 中同步更新中英文开发指南。

## [0.4.2] - 2026-12-16

### 新增

- [架构概览](https://github.com/QXiaoLingShang/prism-tex/blob/main/docs/architecture.md)与[实现指南](https://github.com/QXiaoLingShang/prism-tex/blob/main/docs/implementation.md)。

### 变更

- 补全与实时预览共用增量公式索引，减少长笔记中的输入延迟。
- CI 与发布构建统一校验流程，覆盖 Obsidian 兼容性和测试代码类型检查。

### 修复

- 命令补全和短码展开时保留已有参数，包括与命令之间留有空格的参数。
- 撤销补全时保留原先输入的命令前缀。
- LaTeX 注释中不再触发补全，编辑矩阵名称或尺寸时不再误展开模板。
- 矩阵跳转和增列时避开行尾注释，在带星号的换行符后插行时保留行距。
- 占位标记的显隐设置立即生效，移出片段后清除残留标记。
- 输入法组词期间按 `Tab` 不再跳转占位符。
- 刷新设置时保留手动打开的补全列表。
- MathJax 加载失败时，实时预览显示公式源码，并在下次请求时重试。
- 外部翻译内容无效时回退到内置语言包。

## [0.4.1] - 2026-12-15

### 修复

- 矩阵快捷键的清除和重置按钮在 Obsidian 1.0.x 上改用原生提示。
- 实时预览与补全详情面板在测量内容前清除上次的高度限制。
- 短码解析兼容 ES2019，未启用 JSON 模块解析时仍可识别语言包类型。

## [0.4.0] - 2026-12-14

### 新增

- 支持用 `Tab` 展开短码和省略反斜杠的命令名。
- 支持为矩阵、阵列和多行公式选择预设尺寸或自定义行列数。
- 支持点击占位符定位，以及在嵌套片段间跳转。
- 支持自定义增行、增列和退出公式环境的快捷键。
- 支持独立设置短码输入、占位符跳转、占位框显示和补全确认键。

### 变更

- 补全列表优先显示精确匹配的命令。
- 移动光标或选取文本时自动收起补全列表。

### 修复

- 在公式内移动光标、粘贴、撤销或重做时实时预览消失。
- 删除、替换或撤销片段后占位符残留。
- 在矩阵行尾的 `\\` 后插入新行时位置错误。
- 补全列表中的矩阵预览显示不全。
- 切换语言后，语言选择器未及时更新。

## [0.3.1] - 2026-12-14

### 修复

- 浮窗卸载后仍监听 `Ctrl` 键。

## [0.3.0] - 2026-12-14

### 新增

- 按住 `Ctrl` 可临时隐藏浮窗并保留当前选中的候选项。

### 变更

- 预览避让默认关闭，启用后仅避让当前公式的预览。
- 放宽浮窗上移范围，为公式预览留出更多空间。

## [0.2.2] - 2026-12-14

### 变更

- 实时预览随光标移动，并与光标水平居中对齐。

## [0.2.1] - 2026-12-14

### 新增

- 为发布文件提供构建来源证明。

### 修复

- 编辑器和设置页中的 Obsidian API 兼容性问题。

## [0.2.0] - 2026-12-14

### 新增

- LaTeX 命令补全与 MathJax 实时预览。
- 自定义片段与 `Tab`、`Shift+Tab` 占位符跳转。

[未发布]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.4...HEAD
[0.4.4]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.3...0.4.4
[0.4.3]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.2...0.4.3
[0.4.2]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.1...0.4.2
[0.4.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.0...0.4.1
[0.4.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.3.1...0.4.0
[0.3.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.3.0...0.3.1
[0.3.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.2...0.3.0
[0.2.2]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/QXiaoLingShang/prism-tex/releases/tag/0.2.0
