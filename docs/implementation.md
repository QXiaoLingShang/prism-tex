# PrismTeX 实现细节

[返回架构概览](architecture.md)

## 插件与设置

[插件入口](../src/main.ts) 加载设置、语言包和词库，通过 [createEditorExtensions](../src/editor/extensions.ts) 为每个编辑器注册预览、补全和导航扩展。生产环境和编辑器状态测试使用同一组扩展，按键优先级保持一致。

[设置页](../src/settings/settingsTab.ts) 复用[控件定义](../src/settings/settingGroups.ts)和[快捷键录制控件](../src/settings/matrixKeyControl.ts)。设置页和命令面板都调用 `updateSetting`。修改自定义命令时先重载词库。矩阵快捷键变化时重新绑定活动视图，其他设置变化则向各 Markdown 编辑器发送一次刷新事务，最后保存配置。

| 状态归属 | 管理的数据 | 生命周期 |
| --- | --- | --- |
| 插件实例 | [设置](../src/settings/settings.ts)、词库、快捷键 | 活动视图切换时解除旧按键绑定 |
| 编辑器状态 | 行索引、当前公式、补全和占位符会话 | 事务生成新状态，旧状态仍可读取 |
| 编辑器视图 | 浮窗、布局帧、事件监听器 | 销毁视图时释放，多个窗口各自维护 |
| 共享模块 | [语言包](../src/i18n/messages.ts)、MathJax 加载任务、候选预览缓存 | 插件卸载时清空预览缓存 |

## 公式识别

[行索引](../src/editor/mathIndex.ts) 记录每行结束时是否处于块公式或代码围栏中。索引与全文识别共用 [scanMathLine](../src/math/mathParser.ts)。

- **更新**从最早修改的行开始。越过最后一处改动且行末状态与原文一致时停止。增删行时按行数差对齐新旧索引。
- **查询**先检查当前行。跨行公式向两侧找到块边界，再解析局部文本。`mathAt` 为同一编辑器状态复用最近一次位置查询，包括正文中的空结果。
- **未闭合公式**只预览到光标。矩阵编辑或补全需要检查光标右侧内容时，使用 `formulaText`。

文首围栏变化或很长的未闭合块仍可能触发大范围扫描。

### 位置换算

所有偏移都以 UTF-16 代码单元计，范围采用左闭右开区间。

| 数据 | 位置起点 | 转换为文档位置 |
| --- | --- | --- |
| 当前公式、选区、补全会话 | 文档开头 | 直接使用 |
| 命令匹配结果、矩阵单元格 | 公式正文开头 | 加上 `contentFrom` |
| 片段占位符 | 展开后的片段开头 | 加上插入位置，后续编辑通过 CodeMirror 映射更新 |

## 补全与插入

[编辑事件](../src/editor/editing.ts) 区分键入、选区移动、粘贴和撤销。[补全会话](../src/editor/completion/suggestState.ts) 保存触发范围、候选列表和选中项。[菜单视图](../src/editor/completion/suggestView.ts) 协调[行内提示](../src/editor/completion/ghostText.ts)、[候选列表](../src/editor/completion/suggestList.ts)、[候选详情](../src/editor/completion/suggestDetail.ts)和[浮窗布局](../src/editor/completion/suggestLayout.ts)。设置刷新时，手动打开的菜单保留手动触发来源。

1. [触发规则](../src/math/completionRules.ts) 识别命令、环境和短码。注释内不触发，环境名称或尺寸数字中间不展开模板。
2. [词库](../src/catalog/latexCatalog.ts) 匹配并排序候选。关闭菜单后按 Tab 可以直接展开完整匹配的短码。
3. [确认操作](../src/editor/completion/completionActions.ts) 为菜单和短码选择插入模板。已有参数前允许水平空白。自定义模板保留作者定义。
4. [模板解析](../src/math/snippetParser.ts) 生成文本和占位符。[片段插入](../src/editor/navigation/tabStops.ts) 用一次 `input.complete` 事务更新文本、选区和占位符。撤销一次即可恢复原输入。

如果替换前后的文本相同，确认操作只移动光标并关闭菜单。

## 导航与矩阵

[导航按键](../src/editor/navigation/navigationKeys.ts) 在[矩阵操作](../src/editor/navigation/gridNavigation.ts)与[片段跳转](../src/editor/navigation/tabStops.ts)之间分派。两者共用[占位符会话](../src/editor/navigation/tabStopState.ts)，文档变化时统一映射位置。隐藏占位标记后仍可跳转，关闭占位符导航才会清除会话。

| 默认按键 | 处理顺序 |
| --- | --- |
| Tab | 菜单打开时按配置确认。菜单关闭时依次尝试精确短码、矩阵或片段导航。嵌套片段优先于外层矩阵 |
| Shift+Tab | 反向导航。输入法组合期间暂停 Tab 和 Shift+Tab 跳转 |
| Enter | 按配置确认菜单，或在符合条件的矩阵中插行 |
| Ctrl+I（macOS 为 Cmd+I） | 仅在补全列表打开时切换详情。列表关闭或编辑器销毁时解除绑定，保留宿主的斜体命令 |
| Esc | 先关闭菜单。没有菜单时清除占位符会话，宿主仍可继续处理 |

带修饰键的[矩阵快捷键](../src/settings/matrixShortcuts.ts) 可能先到达 [Obsidian 活动视图](../src/editor/obsidianBindings.ts)。宿主和 CodeMirror 共用 `gridKey`。

[矩阵解析](../src/math/gridEditing.ts) 在光标所在的最内层环境中识别单元格。导航、占位标记和加列共用单元格的可写末端。例如在 `3 & 4 % note` 中，第二格的可写末端紧跟 `4`。插行保留已有分隔符、行距和注释。结构变更先在局部文本中验证，行宽或列定义检查失败时取消提交。

## 预览与布局

[预览状态](../src/editor/preview/previewState.ts) 根据当前公式和选区计算内容，[预览视图](../src/editor/preview/inlineMathPreview.ts) 负责渲染。当候选详情已经覆盖整条公式时，`detailCoversFormula` 隐藏重复卡片。菜单关闭后，卡片可以直接恢复。

两个浮窗共用[布局计算](../src/ui/floatingLayout.ts)，按视图分别记录[浮窗位置](../src/ui/floatingRegistry.ts)。异步结果写入前需确认视图仍存在且内容仍然匹配。

[MathJax 渲染器](../src/ui/mathRenderer.ts) 共享加载任务，按公式内容和显示模式缓存最多 300 条候选预览。加载失败时实时预览显示源码和错误提示，候选详情回退为文本。下一次加载请求可重试。

## 开发与验证

在插件根目录运行 `pnpm install --frozen-lockfile` 安装依赖。`pnpm run dev` 监听构建，重新加载 Obsidian 中的插件即可使用新产物。

| 修改范围 | 自动化测试 | 桌面检查 |
| --- | --- | --- |
| 公式识别 | [全文识别](../tests/mathContext.test.ts)、[增量对照](../tests/mathIndex.test.ts) | 跨行粘贴、未闭合公式、文首围栏变化 |
| 补全与片段 | [编辑事务](../tests/editing.test.ts)、[短码](../tests/quickInput.test.ts)、[占位符](../tests/tabStops.test.ts) | 确认、撤销、再次输入、输入法组合 |
| 矩阵 | [结构编辑](../tests/gridEditing.test.ts)、[快捷键](../tests/matrixShortcuts.test.ts) | 行尾注释、嵌套环境、按键冲突 |
| 预览与设置 | [渲染恢复](../tests/mathRenderer.test.ts)、[浮窗位置](../tests/floatingRegistry.test.ts)、[语言包](../tests/i18n.test.ts) | 双窗口、渲染失败、视图销毁和语言切换 |

`pnpm test` 检查测试类型并运行测试。`pnpm run verify` 还会执行两套 ESLint、兼容性检查和生产构建。

比较输入性能时，固定 Obsidian 版本和笔记内容，分别测量正文、行内公式、块公式与菜单可见时的编辑耗时。记录预热次数、样本数、中位数和 P95，区分同步事务耗时和最终绘制时间。
