# Changelog

## 0.4.0

### Highlights

- **Quick input** — Type `ff` or `sq` and press `Tab` to insert a fraction or square root. Nested snippets return to the next outer placeholder.
- **Matrices and multiline equations** — Choose a size from the suggestion list or expand `bmat2x3`, `cases3` or `align2`. Click an empty placeholder or use `Tab` and `Shift+Tab` to move between cells.
- **Matrix shortcuts** — Press `Enter` to insert a row, `Alt+→` to insert a column or `Ctrl+Enter` to exit. To keep `Enter` for line breaks, clear or reassign it under **Settings → PrismTeX → Matrix shortcuts**.
- **Input settings** — Toggle quick input, placeholder navigation, markers and confirmation with `Tab` or `Enter` independently.

### Fixes

- Moving the caret or selecting part of a formula dismisses the popup. Deleting or undoing a snippet clears stale placeholders.
- Inserting a row after a trailing `\\` now places it directly below the current row.
- The language selector updates immediately when switching languages.

### 中文

- **短码输入** — 输入 `ff` 或 `sq` 后按 `Tab` 插入分式或根式。完成嵌套片段后，继续跳转至外层占位符。
- **矩阵与多行公式** — 从补全列表选择尺寸，或用 `bmat2x3`、`cases3`、`align2` 直接展开。支持点击占位框和 `Tab` / `Shift+Tab` 跳转。
- **矩阵快捷键** — `Enter` 增行，`Alt+→` 增列，`Ctrl+Enter` 退出。需保留普通换行时，可在 **设置 → PrismTeX → 矩阵快捷键** 中清除或修改增行键。
- **输入设置** — 短码、占位符跳转、占位框显示、`Tab` 确认和 `Enter` 确认可独立开关。
- **修复** — 移动光标或选取公式时收起浮窗。修复删除或撤销后占位符残留、行尾 `\\` 后插行错位、设置页语言切换滞后。

## 0.3.1 - 2026-12-14

- Fixed a lingering `Ctrl` key listener after the popup was removed.
- 修复浮窗卸载后仍监听 `Ctrl` 键的问题。

## 0.3.0 - 2026-12-14

- Hold `Ctrl` to hide popups temporarily without losing the selected suggestion.
- Preview avoidance is off by default. When enabled, popups can move higher to avoid the active formula’s preview.
- 按住 `Ctrl` 可暂时隐藏浮窗，松开后恢复当前选项。
- 预览避让默认关闭。启用后仅避让当前公式的预览，并允许浮窗进一步上移。

## 0.2.2 - 2026-12-14

- The live preview follows the caret and stays horizontally centered on it.
- 实时预览随光标移动，并在水平方向上与光标居中对齐。

## 0.2.1 - 2026-12-14

- Updated editor and settings code for Obsidian API compatibility. Added build provenance attestations to release assets.
- 改进编辑器与设置页的 Obsidian API 兼容性，为发布文件添加构建来源证明。

## 0.2.0 - 2026-12-14

- Initial release with LaTeX completion, live MathJax previews, custom snippets and `Tab` navigation.
- 首次发布，支持 LaTeX 补全、MathJax 实时预览、自定义片段和 `Tab` 跳转。
