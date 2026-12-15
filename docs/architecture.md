# PrismTeX 架构概览

PrismTeX 将 LaTeX 编辑能力接入 Obsidian 的 Markdown 编辑器。CodeMirror 6 管理文档和选区，PrismTeX 根据当前公式提供补全、导航和实时预览。

## 整体框架

```mermaid
flowchart TD
    Host["Obsidian · 插件入口与设置"] --> Editor["CodeMirror 6 · 文档与选区"]
    Editor --> Math["识别当前公式"]
    Math --> Input["补全与导航"]
    Math --> Preview["实时预览"]
    Input -->|提交编辑| Editor
```

补全与预览共享公式识别结果，各自决定何时显示。选中公式中的一段文字时，补全菜单收起，预览仍可展示整条公式。

## 一次编辑如何完成

以输入分式为例，假设已启用命令补全和占位符导航。

1. 在公式中输入 `\fra`，插件识别命令前缀并从词库中查找候选项。
2. 按 Tab 确认 `\frac`，编辑器插入 `\frac{}{}`，光标进入分子。
3. 输入分子后按 Tab 跳到分母。每次修改都会更新当前公式的预览。

## 按需深入

| 想了解的问题 | 实现细节 |
| --- | --- |
| 修改设置后，哪些编辑器会更新？ | [插件与设置](implementation.md#插件与设置) |
| 如何避免每次输入都扫描整篇笔记？ | [公式识别](implementation.md#公式识别) |
| 命令和短码如何生成片段？ | [补全与插入](implementation.md#补全与插入) |
| Tab 和 Enter 由谁处理？ | [导航与矩阵](implementation.md#导航与矩阵) |
| 候选预览和实时预览如何配合？ | [预览与布局](implementation.md#预览与布局) |
| 修改后如何检查？ | [开发与验证](implementation.md#开发与验证) |

[术语表](../GLOSSARY.md) · [使用说明](../README_CN.md)
