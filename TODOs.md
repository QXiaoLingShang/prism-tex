# Unclosed math · 未闭合公式

- [ ] Evaluate balanced groups and matching environments for handwritten input. In `$\frac{a¦}{b}` followed by prose, preview both arguments and stop before the prose. Keep replacement ranges unchanged.
- [ ] 评估用配对括号和环境边界识别手写公式。对于 `$\frac{a¦}{b}` 后接正文的情况，预览应包含分母并排除正文，补全替换范围保持不变。
- [ ] Check whether paste, redo and re-entering an open formula can safely restore a known boundary. Fall back to the caret when uncertain.
- [ ] 评估粘贴、重做和重新进入未闭合公式时能否安全恢复已知边界。无法确认时仍以光标为界。
