# PrismTeX 术语表

[English](en/glossary.md) · [架构概览](architecture.md)

| 术语 | 含义 |
| --- | --- |
| 当前公式（active formula） | 包含光标或完整选区的公式。输入中的公式可以尚未闭合 |
| 实时预览（live preview） | 当前公式随编辑更新的排版结果 |
| 候选项（suggestion） | 补全列表中可选的命令、环境或片段 |
| 详情面板（detail pane） | 展示选中候选项的用法、预览及适用的短码或别名 |
| 候选预览（suggestion preview） | 详情面板中的排版示例，可能只展示当前公式中的一条命令 |
| 行内提示（ghost text） | 光标后显示的补全后缀，确认后才写入笔记 |
| 短码（short code） | 可按 `Tab` 展开的简写，例如 `ff` 展开为分式 |
| 片段模板（snippet template） | 含占位符和可选终点的插入规则，例如 `\frac{$1}{$2}$0` |
| 片段（snippet） | 模板展开后的可编辑内容。分子中还能嵌套根式等片段 |
| 占位符（placeholder） | 待填或可替换的位置，例如分子和分母 |
| 占位标记（placeholder marker） | 空占位符的可见提示，隐藏后仍可跳转 |
| 占位符导航（placeholder navigation） | 按模板规定的顺序移动光标。嵌套片段有各自的跳转顺序 |
| 终点（final cursor position） | 完成片段填写后的光标位置，模板中以 `$0` 表示 |
| 单元格（cell） | 矩阵、阵列或对齐环境中由行列确定的区域，可以已有内容 |
