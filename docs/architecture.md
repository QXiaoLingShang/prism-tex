# PrismTeX 架构概览

[English](en/architecture.md) · [术语表](glossary.md) · [使用说明](../README_CN.md)

PrismTeX 在 Obsidian 的 Markdown 编辑器中提供 LaTeX 补全、片段导航和实时预览。CodeMirror 6 管理文档与选区，MathJax 负责公式排版。

## 整体框架

```mermaid
flowchart TD
    Host["Obsidian · 插件入口与设置"] --> Editor["CodeMirror 6 · 文档与选区"]
    Editor --> Math["识别当前公式"]
    Math --> Input["补全与导航"]
    Math --> Preview["实时预览"]
    Input -->|提交编辑| Editor
```

补全和预览共用当前公式，各自决定何时显示。选中公式中的一段文字时，补全列表收起，实时预览仍可展示完整公式。

[插件装配](../src/plugin/)把宿主命令和编辑器扩展连接起来。[功能目录](../src/features/)按用户行为划分，依赖编辑器的公式索引、输入法状态和设置读取接口。Tab 由[按键分派](../src/features/keyDispatch.ts)统一决定归属。语法层只处理文本与位置，词库负责绑定、插入计划与排序。

## 一次编辑如何完成

按默认设置，在行内公式中输入一个分式。

1. 输入 `\fra`，插件识别命令前缀，从词库中查找候选项。
2. 选中 `\frac` 后按 `Tab`，编辑器插入 `\frac{}{}`，光标进入分子。
3. 输入 `x`，按 `Tab` 跳到分母，输入 `2`。预览随输入更新。
4. 再按一次 `Tab`，光标移至 `\frac{x}{2}` 之后。

## 从哪里开始修改

| 任务 | 代码入口 | 实现细节 |
| --- | --- | --- |
| 注册命令或新增设置 | [插件入口](../src/main.ts)、[设置](../src/settings/)、[语言包](../src/i18n/) | [插件与设置](implementation.md#插件与设置) |
| 调整公式识别范围 | [语法规则](../src/math/)、[行索引](../src/editor/mathIndex.ts) | [公式识别](implementation.md#公式识别) |
| 添加命令或修改补全 | [词库](../src/catalog/)、[补全](../src/features/completion/) | [补全与插入](implementation.md#补全与插入) |
| 修改跳转或矩阵命令 | [插件入口](../src/main.ts)、[导航](../src/features/navigation/) | [导航与矩阵](implementation.md#导航与矩阵) |
| 调整公式预览或浮窗位置 | [预览](../src/features/preview/)、[共享界面](../src/ui/) | [预览与布局](implementation.md#预览与布局) |
| 验证改动或准备版本 | [测试](../tests/)、[发布脚本](../scripts/) | [开发与验证](implementation.md#开发与验证) · [发布](implementation.md#发布) |
