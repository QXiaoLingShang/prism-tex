# LaTeX Input Enhancer

一个面向 Obsidian 的 LaTeX 公式输入增强插件，聚焦三个核心体验痛点：

1. **行内公式实时预览**：光标位于 `$...$`（以及可选的 `$$...$$`）内部时，在公式上方/下方弹出无闪烁的 MathJax 实时渲染卡片；支持刚输入 `$` 尚未闭合时的实时预览、错误语法提示以及一键复制源码。
2. **公式内自动补全与 Tab 导航**：在数学环境内输入 `\\`（反斜杠）或 `\begin{`（可选支持无反斜杠联想）弹出高优先级命令与环境列表，支持前缀/模糊/中英文别名匹配、使用频次加权以及自定义片段。
3. **带实时效果预览与鼠标选中的候选框**：每个候选项右侧直接展示 MathJax 渲染后的视觉效果，支持鼠标悬停与点击直接插入、`Tab` / `Enter` 确认，并在插入带参数模板（如 `\frac{}{}`、`\begin{cases}...\end{cases}`）后通过 `Tab` / `Shift+Tab` 在占位符间跳转。

## 开发与构建

```bash
pnpm install
pnpm test
pnpm run build
pnpm run lint
```

## 目录结构

```text
src/
  main.ts                  # 插件生命周期、命令注册与设置加载
  settings.ts              # 配置项类型与默认值
  settingsTab.ts           # Obsidian 设置面板
  data/
    types.ts               # 词条数据结构
    builtinStructures.ts   # 结构模板与 LaTeX 环境词库
    builtinSymbols.ts      # 希腊字母、运算符、箭头等符号词库
    latexCatalog.ts        # 搜索排序、频次记忆与自定义片段解析
  math/
    mathContext.ts         # 行内/块级/未闭合数学上下文与补全触发器识别
    mathRenderer.ts        # Obsidian MathJax 懒加载与候选预览 DOM 缓存
    snippetParser.ts       # $1/$2/${1:default}/$0 占位符解析器
  editor/
    inlineMathPreview.ts   # CM6 StateField + Tooltip 行内公式实时预览浮窗
    latexSuggest.ts        # EditorSuggest 弹窗（右侧 MathJax 预览 + Tab/鼠标选中）
    tabStops.ts            # CM6 占位符跳转与视觉高亮装饰器
tests/
  run.mjs                  # esbuild + node:test 测试运行器
  *.test.ts                # 单元测试
```
