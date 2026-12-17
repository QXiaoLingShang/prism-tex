# PrismTeX 实现指南

[English](en/implementation.md) · [架构概览](architecture.md) · [术语表](glossary.md)

## 插件与设置

[插件入口](../src/main.ts) 加载设置、翻译和词库，再调用 [createEditorExtensions](../src/editor/extensions.ts)。插件和编辑器状态测试共用相同的扩展顺序，确保快捷键优先级一致。

| 作用范围 | 维护的状态 | 更新与清理 |
| --- | --- | --- |
| 插件实例 | 设置、词库、矩阵快捷键 | 切换活动视图时解除旧视图的快捷键绑定 |
| CodeMirror 编辑器状态 | 行索引、当前公式、补全和占位符会话 | 事务产生新状态，旧状态仍可读取 |
| 编辑器视图 | 浮窗、布局帧、事件监听器 | 每个窗口独立维护，视图销毁时释放 |
| 共享模块 | 语言包、MathJax 加载任务、候选预览缓存 | 插件卸载时清空预览缓存 |

新增设置时，先修改[默认值和读取逻辑](../src/settings/settings.ts)，再添加[控件定义](../src/settings/settingGroups.ts)和[四份翻译](../locales/)。[语言包加载器](../src/i18n/messages.ts) 还会读取插件目录下的 `locales/<locale>.json`，允许用户覆盖内置翻译。

[设置页](../src/settings/settingsTab.ts)和命令面板共用 `updateSetting`。[矩阵按键](../src/settings/matrixKeyControl.ts)变化时重绑活动视图。普通设置即时刷新，[设置写入队列](../src/settings/settingsWriter.ts)串行保存快照。自定义输入在写入成功后一次切换词库，并刷新各 Markdown 编辑器。

## 公式识别

[行索引](../src/editor/mathIndex.ts) 与[全文解析器](../src/math/mathParser.ts) 共用 `scanMathLine`，记录每行结束时的块公式和代码围栏状态。

- **更新**从最早修改的行开始。处理完最后一处修改后，行末状态与原文一致即可停止。增删行时按行数差对齐新旧索引。
- **查询**先检查当前行。块公式向两侧查找边界，再解析局部文本。`mathAt` 在同一编辑器状态中复用最近一次位置查询，包括正文中的空结果。
- **未闭合公式**只预览到光标。补全和矩阵编辑需要右侧文本时使用 `formulaText`。

文首围栏变化或很长的未闭合块仍可能触发大范围扫描。

### 位置换算

偏移以 UTF-16 代码单元计，范围采用左闭右开区间。

| 数据 | 位置起点 | 转换为文档位置 |
| --- | --- | --- |
| 当前公式、选区、补全会话 | 文档开头 | 直接使用 |
| 命令匹配结果、矩阵单元格 | 公式正文开头 | 加上 `contentFrom` |
| 片段占位符 | 展开后的片段开头 | 加上插入位置，后续编辑通过 CodeMirror 映射更新 |

## 补全与插入

1. [编辑事件](../src/editor/editing.ts) 区分键入、选区移动、粘贴和撤销。[触发规则](../src/math/completionRules.ts) 识别命令、环境和短码，排除注释及环境名称或尺寸中间的误触发。
2. [词库](../src/catalog/latexCatalog.ts) 匹配并排序候选。[补全会话](../src/editor/completion/suggestState.ts) 保存触发范围、候选列表和选中项。刷新设置时保留手动触发来源。
3. [确认操作](../src/editor/completion/completionActions.ts) 为菜单和短码选择插入模板。命令签名复用已有参数，含固定内容的个人模板按原文展开。无效果的短码把 Tab 交还给导航或宿主。
4. [模板解析](../src/math/snippetParser.ts) 生成文本和占位符。[片段插入](../src/editor/navigation/tabStops.ts) 用一次 `input.complete` 事务提交文本、选区和占位符，撤销一次即可恢复原输入。

### 词库与短码

[内置命令](../src/catalog/builtinStructures.ts)和[符号](../src/catalog/builtinSymbols.ts)使用稳定 ID。命令默认以 ID 作为完整名称直接展开，`quickName` 可以指定其他名称或设为 `false`。同名用法只选一个默认项，其他用法仍可搜索。检索别名不参与直接展开。

[绑定表](../src/catalog/bindings.ts)在加载时建立短码与目标 ID 的映射，详情面板反查同一张表。菜单可按使用历史排序，裸词 `Tab` 只查询精确目标或[矩阵尺寸](../src/math/environments.ts)。添加短码只需更新 `DEFAULT_SHORTCUTS` 和对应测试。

[旧配置读取](../src/catalog/customCommands.ts)保留单行格式。完整标签如 `\frac{}{}` 替换对应项并继承短码。只写 `\frac` 则保留内置分式，裸词 `frac` 使用个人定义，`ff` 和 `fr` 仍指向内置项。自定义 `ff` 时分式只提示 `fr`。同名重复定义沿用最后一条有效规则，`catalog.issues` 记录行号与冲突，不改写设置原文。

### 配置迁移与短码

[规则编辑器](../src/settings/inputModal.ts)用草稿词库试填，按行展示重复、保留字和未知目标。旧设置缺少 `inputFormat` 时按物理行和第一个竖线读取。应用前显示新旧差异。首次迁移保留 `originalCommands`，恢复时切回旧读取方式并清空 `customShortcuts`。示例按需插入空列表。读取失败时使用内置词库，禁止覆盖原文件。

`customShortcuts` 按定义 ID 绑定，允许别名改绑、多个入口和用 `-` 停用直接展开。目标不能是另一个短码。重复、命令名冲突和矩阵保留语法阻止应用。块级目标在行内不可用。单字母、中文或数字后缀的个人命令可通过反斜杠调用，直接展开需显式绑定。

### 模板与插入计划

[规则读取](../src/catalog/customRules.ts)先分离命令名、正文和说明。单行规则用顶层的 ` | ` 分隔说明。完整的跨行环境按起止标签分组，`"""` 块保留原始正文。读取时统一使用 LF，不修改存储的配置。仅在存在块级规则时才单独生成行内词库，避免块级定义遮蔽行内命令。

[模板解析](../src/math/snippetParser.ts)同时生成插入正文、占位符范围、显示文本和默认预览。默认值内支持成对的 TeX 花括号，`\$10` 保留为字面量。单个模板最多包含 1,024 个字段和一个终点。嵌套占位符、选择列表、重复终点和重合空字段会产生诊断，该条规则不生效。同编号字段独立编辑。

[模板编辑器](../src/settings/templateBuilder.ts)只有在显式选择从零编号时才[转换字段](../src/math/zeroBasedTemplate.ts)。转换保留转义美元符号和默认值，将编号加一，末尾无默认值且编号最大的字段改为 `$0`。转换后交由原生解析器校验，预览和草稿使用同一份结果。加载旧配置不会触发转换。

[插入计划](../src/math/completionPlan.ts)按词条复用解析结果。详情标题、行内提示和确认操作使用同一上下文。专门编写的数学示例独立保留。省略 `$0` 时，顶层片段可跳过末尾定界符，子片段直接返回父级。配置重载后不能确认旧候选。

## 导航与矩阵

[按键分派](../src/editor/navigation/navigationKeys.ts)统一处理菜单确认、直接展开和跳转。[连续输入范围](../src/editor/editing.ts)从键入事务中计算。自动裸词候选和直接展开要求整个词都在范围内。移动光标、粘贴、撤销、失焦或插入片段会中断记录。手动补全和实时预览独立运行。

[占位符会话](../src/editor/navigation/tabStopState.ts)按层记录跳转方式。模板按字段编号跳转，动态生成和手写的矩阵按格跳转。子片段结束后恢复父级。[矩阵操作](../src/editor/navigation/gridNavigation.ts)增行或增列后重新解析单元格，外层模板将矩阵视为一个已填字段。隐藏标记保留导航，关闭导航清除会话。

| 默认按键 | 处理顺序 |
| --- | --- |
| `Tab` | 列表打开时仅按设置确认。导航中只有短码、自定义绑定和完整矩阵尺寸可优先展开。其他位置也允许完整命令名 |
| `Shift+Tab` | 在当前片段或矩阵内反向导航。输入法组词期间暂停双向跳转 |
| `Enter` | 按设置确认补全，或在符合条件的矩阵中插行 |
| `Ctrl+I`（macOS 为 `Cmd+I`） | 列表打开时切换详情，其他情况交给编辑器处理斜体 |
| `Esc` | 先关闭列表。没有列表时清除占位符会话，宿主仍可继续处理 |

**快捷键的生命周期**由[宿主绑定](../src/editor/obsidianBindings.ts)和[菜单视图](../src/editor/completion/suggestView.ts)共同管理。Obsidian 可能先于 CodeMirror 处理组合键。自 1.5.7 起，插件在活动视图提供按键作用域时临时绑定详情键。列表关闭或视图销毁时立即解绑，避免拦截正文斜体。CodeMirror 也注册了相同的切换操作。关闭矩阵快捷键不会禁用详情键。

[矩阵解析](../src/math/gridEditing.ts) 在光标所在的最内层环境中识别单元格。跳转、占位标记和加列共用可写末端。例如 `3 & 4 % note` 的第二格止于 `4` 之后。插行保留分隔符、行距和注释。结构修改先在局部文本中验证，行宽或列定义检查失败时取消提交。

## 预览与布局

[菜单视图](../src/editor/completion/suggestView.ts) 协调[行内提示](../src/editor/completion/ghostText.ts)、[候选列表](../src/editor/completion/suggestList.ts)、[详情面板](../src/editor/completion/suggestDetail.ts)和[菜单布局](../src/editor/completion/suggestLayout.ts)。

[预览状态](../src/editor/preview/previewState.ts) 根据公式和选区计算内容，[预览视图](../src/editor/preview/inlineMathPreview.ts) 负责渲染。详情面板已覆盖整条公式时，`detailCoversFormula` 抑制重复卡片。关闭列表后可恢复实时预览。

两个浮窗共用[布局计算](../src/ui/floatingLayout.ts)，按视图记录[浮窗位置](../src/ui/floatingRegistry.ts)。[MathJax 渲染器](../src/ui/mathRenderer.ts) 共享加载任务，按内容和显示模式缓存最多 300 条候选预览。加载失败时预览回退为源码，下一次请求可重试。异步回写前需检查视图和公式是否仍然有效。

## 开发与验证

在插件根目录使用 pnpm 10 运行 `pnpm install --frozen-lockfile`。`pnpm run dev` 监听构建，重新加载 Obsidian 插件后检查实际行为。

| 修改范围 | 自动化测试 | 隔离库检查 |
| --- | --- | --- |
| 公式识别 | [全文解析](../tests/mathContext.test.ts)、[增量对照](../tests/mathIndex.test.ts) | 跨行粘贴、未闭合公式、修改文首围栏 |
| 补全与片段 | [编辑事务](../tests/editing.test.ts)、[短码](../tests/quickInput.test.ts)、[占位符](../tests/tabStops.test.ts) | 确认、撤销、嵌套跳转、输入法组词 |
| 矩阵 | [结构编辑](../tests/gridEditing.test.ts)、[快捷键](../tests/matrixShortcuts.test.ts) | 行尾注释、嵌套环境、按键冲突 |
| 预览与设置 | [渲染恢复](../tests/mathRenderer.test.ts)、[浮窗位置](../tests/floatingRegistry.test.ts)、[设置分组](../tests/settingGroups.test.ts)、[语言包](../tests/i18n.test.ts) | 双窗口、渲染失败、重载插件和语言切换 |

验证详情键时，在公式中输入 `\fra`，连续两次切换详情，确认源码和选区不变。按 `Esc` 收起列表，再选中正文按同一快捷键，确认能应用斜体。

比较性能时固定 Obsidian 版本、笔记和界面状态，分别记录正文、行内公式、块公式与菜单可见时的输入耗时。报告预热次数、样本数、中位数和 P95，区分同步事务耗时和最终绘制时间。

## 发布

1. 同步 [package.json](../package.json) 和 [manifest.json](../manifest.json) 的版本。最低 Obsidian 版本变化时，核对 [versions.json](../versions.json) 的回退映射。
2. 归档[英文日志](../CHANGELOG.md)和[中文日志](../CHANGELOG_CN.md)，保留空的未发布区。将 `X.Y.Z` 换成目标版本，运行 `node scripts/release-notes.mjs X.Y.Z` 预览双语发布说明。
3. 运行 `pnpm run verify`，检查两套 ESLint、兼容性、测试类型、自动化测试和生产构建。合并后确认 [main 分支 CI](../.github/workflows/ci.yml) 通过。
4. 正式发布时，在已验证的主分支提交上推送与清单一致的标签，省略 `v` 前缀。[发布工作流](../.github/workflows/release.yml) 生成构建证明并上传 `main.js`、`manifest.json` 和 `styles.css`。
