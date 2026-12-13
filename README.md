# PrismTeX

> VS Code-style LaTeX IntelliSense, flicker-free inline math live preview, anti-occlusion layout around block math, multi-language UI, and Tab placeholder navigation for Obsidian.

- **Author**: 小铃殇 ([QXiaoLingShang](https://github.com/QXiaoLingShang))
- **Plugin ID**: `latex-enhancer`

## 核心特性

1. **多语言自适应 (`auto` / 简体中文 / 繁體中文 / English / 日本語)**
   - 默认自动跟随 Obsidian 界面语言（也可在设置中手动指定），支持中/英/日双语词条描述检索。
2. **VS Code 风格双栏智能补全 (IntelliSense + Ghost Text)**
   - **紧凑指令列表 + 类型徽标**（`⌘` 结构、`α` 希腊字母、`∑` 运算符、`≈` 关系、`ƒ` 函数、`{}` 环境、`★` 自定义）。
   - **侧边大窗实时 MathJax 预览面板**：跟随高亮项与鼠标悬停实时渲染最终数学效果，支持展开模板结构与别名查看、`Ctrl+I` 折叠/展开。
   - **行内幽灵提示 (Ghost Text)**：光标后以浅色提示首选项补全后缀，按 `Tab` 直接采纳。
   - **完整鼠标与键盘交互**：鼠标悬停预览、点击直接插入，`↑↓ / PageUp / PageDown / Tab / Enter / Esc / Ctrl+Space`。
3. **块级公式防遮挡几何引擎**
   - 实时采集编辑器内 `.cm-embed-block.cm-math`、`.math-block` 等块级公式原生预览区域与相邻弹窗边界，自动翻转或侧向避让。
   - 在 Live Preview 下编辑闭合 `$$...$$` 时可自动抑制重复预览卡片，彻底避免与 Obsidian 原生块级公式预览重叠。
4. **行内公式实时悬浮预览 & Tab 占位符跳转**
   - 支持已闭合与未闭合（刚输入 `$` 尚未闭合）公式的实时渲染、语法提示与一键复制源码。
   - 插入 `\frac{}{}`、`\begin{cases}...\end{cases}` 等模板后支持 `Tab` / `Shift+Tab` 在占位符间跳转。

## 开发与验证

```bash
pnpm install
pnpm test
pnpm run build
pnpm run lint
```
