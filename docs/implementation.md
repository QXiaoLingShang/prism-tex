# PrismTeX 实现指南

[English](en/implementation.md) · [架构概览](architecture.md) · [术语表](glossary.md)

## 插件与设置

[插件入口](../src/main.ts) 加载设置、翻译和词库，再调用 [createEditorExtensions](../src/plugin/editorExtensions.ts)。插件和编辑器状态测试共用相同的扩展顺序，确保快捷键优先级一致。

| 作用范围 | 维护的状态 | 更新与清理 |
| --- | --- | --- |
| 插件实例 | 设置、翻译、词库、命令 | 卸载时由 Obsidian 注销命令 |
| CodeMirror 编辑器状态 | 行索引、当前公式、补全和占位符会话 | 事务产生新状态，旧状态仍可读取 |
| 编辑器视图 | 浮窗、布局帧、事件监听器 | 每个窗口独立维护，视图销毁时释放 |
| 插件实例 | MathJax 加载任务、候选预览缓存 | 插件卸载时清空预览缓存 |

新增设置时，先修改[默认值和读取逻辑](../src/settings/schema.ts)，再添加[控件定义](../src/settings/settingGroups.ts)和[四份翻译](../locales/)。[语言包加载器](../src/i18n/overrides.ts) 还会读取插件目录下的 `locales/<locale>.json`，允许用户覆盖内置翻译。

每次加载都从内置翻译开始。缺失文件可以忽略，无法读取或内容无效时合并提示路径。修改英文界面键后运行 `node scripts/locale-types.mjs` 生成兼容声明。

[设置页](../src/settings/settingsTab.ts)和命令面板共用 `updateSetting`。[设置写入队列](../src/settings/settingsWriter.ts)从上次保存成功的快照合并变更。写入成功后才更新内存或切换词库。写入失败时，普通控件恢复原值，规则草稿留在编辑器中。

读取时逐项恢复默认值，兼容布尔字符串和整数字符串，候选数限制为 5 到 50。启动不写回文件，显式保存时保留未知字段。规则字段类型错误或数据不可读时禁止写入。

## 公式识别

[行索引](../src/editor/mathIndex.ts) 与[全文解析器](../src/math/mathParser.ts) 共用 `scanMathLine`，记录每行结束时的块公式和代码围栏状态。

- **更新**从最早修改的行开始。处理完最后一处修改后，行末状态与原文一致即可停止。增删行时按行数差对齐新旧索引。
- **查询**先检查当前行。块公式向两侧查找边界，再解析局部文本。`mathAt` 在同一编辑器状态中复用最近一次位置查询，包括正文中的空结果。
- **未闭合公式**默认预览到光标。插入模板后，预览单独跟踪 `insertionEndEffect` 标记的末尾。嵌套时取较远的末尾，离开范围后回到光标。补全和矩阵编辑需要右侧文本时使用 `formulaText`。

文首围栏变化或很长的未闭合块仍可能触发大范围扫描。

### 公式结构

`structureAt` 按文档和公式范围缓存[扫描结果](../src/math/mathStructure.ts)。配对高亮、环境名补全和[错误提示](../src/features/diagnostics/structureDiagnostics.ts)共用一次扫描。诊断单独记录花括号深度和环境嵌套，允许 `(a,b]` 等非对称区间。

光标远离定界符时，高亮逻辑跳过结构扫描。暂停输入 600 毫秒后，诊断检查外层已闭合的当前公式，优先标出首处冲突的结束符。扫描器不展开宏，遇到宏定义后会跳过后续诊断。

块公式还会检查未闭合的花括号和环境。扫描器保留最内层未配对的起始位置，诊断沿用缓存，无需逐行重扫。刚输入起始符且后面只有空白、候选列表打开或仍在填写占位符时，暂不提示缺失的结束符。

在同一公式内移动光标可保留标记。选区、输入法组词、编辑或补全相关标签及占位符时暂时隐藏提示。关闭「公式结构错误提示」不影响高亮和补全。

### 位置换算

偏移以 UTF-16 代码单元计，范围采用左闭右开区间。

| 数据 | 位置起点 | 转换为文档位置 |
| --- | --- | --- |
| 当前公式、选区、补全会话 | 文档开头 | 直接使用 |
| 命令匹配结果、矩阵单元格 | 公式正文开头 | 加上 `contentFrom` |
| 片段占位符 | 展开后的片段开头 | 加上插入位置，后续编辑通过 CodeMirror 映射更新 |

## 补全与插入

1. [编辑事件](../src/editor/editing.ts) 区分键入、选区移动、粘贴和撤销。[触发规则](../src/math/completionRules.ts) 识别命令、环境和短码，排除注释及环境名称或尺寸中间的误触发。
2. [词库](../src/catalog/latexCatalog.ts) 匹配并排序候选。[补全会话](../src/features/completion/completionState.ts) 保存触发范围、候选列表和选中项。刷新设置时保留手动触发来源。
3. [确认操作](../src/features/completion/completionActions.ts) 为菜单和短码选择插入模板。命令签名复用已有参数，含固定内容的个人模板按原文展开。无效果的短码把 Tab 交还给导航或宿主。
4. [模板解析](../src/math/snippetParser.ts) 生成文本和占位符。[片段插入](../src/features/navigation/tabStops.ts) 用一次 `input.complete` 事务提交文本、选区和占位符，撤销一次即可恢复原输入。

### 词库与短码

矩阵语法只处理尺寸与 TeX 正文。[矩阵词条](../src/catalog/gridEntries.ts)生成候选，[排序](../src/catalog/ranking.ts)在首次检索时按词条缓存名称、别名和多语言说明。使用次数和选中项始终按本次查询计算。

[内置命令](../src/catalog/builtin/structures.ts)和[符号](../src/catalog/builtin/symbols.ts)使用稳定 ID。命令默认以 ID 作为完整名称直接展开，`quickName` 可以指定其他名称或设为 `false`。同名用法只选一个默认项，其他用法仍可搜索。检索别名不参与直接展开。

[绑定表](../src/catalog/bindings.ts)在加载时建立短码与目标 ID 的映射，详情面板反查同一张表。菜单可按使用历史排序，裸词 `Tab` 只查询精确目标或[矩阵尺寸](../src/math/environments.ts)。添加短码只需更新 `DEFAULT_SHORTCUTS` 和对应测试。

[自定义命令](../src/catalog/custom/commands.ts)按完整标签覆盖内置项。写 `\frac{}{}` 会继承分式短码，写 `\frac` 则新增变体，`ff` 和 `fr` 仍指向内置项。`customShortcuts` 直接绑定定义 ID，`-` 停用直接展开。

[规则编辑器](../src/settings/rules/inputModal.ts)和启动时读取的配置共用同一套解析规则。预览按完整命令或短码查找草稿中的目标，避免模糊匹配到无关的候选。编辑器只显示第一处错误的行号和原因，修正后才能保存。已保存的规则无效时，插件保留原文供编辑，暂用内置词库。

### 模板与插入计划

[规则读取](../src/catalog/custom/rules.ts)先分离命令名、正文和说明。单行规则用顶层的 ` | ` 分隔说明。完整的跨行环境按起止标签分组，`"""` 块保留原始正文。读取时统一使用 LF，不修改存储的配置。仅在存在块级规则时才单独生成行内词库，避免块级定义遮蔽行内命令。

[模板解析](../src/math/snippetParser.ts)同时生成插入正文、占位符范围、显示文本和默认预览。默认值内支持成对的 TeX 花括号，`\$10` 保留为字面量。单个模板最多包含 1,024 个字段和一个终点。变量、嵌套占位符、选择列表、重复终点和重合空字段会产生诊断，该条规则不生效。同编号字段独立编辑。

[模板编辑器](../src/settings/rules/templateBuilder.ts)只有在显式选择从零编号时才[转换字段](../src/math/zeroBasedTemplate.ts)。转换保留转义美元符号和默认值，将编号加一，末尾无默认值且编号最大的字段改为 `$0`。转换后交由原生解析器校验，预览和草稿使用同一份结果。加载旧配置不会触发转换。

[插入计划](../src/catalog/completionPlan.ts)按词条复用解析结果。详情标题、行内提示和确认操作使用同一上下文。专门编写的数学示例独立保留。省略 `$0` 时，顶层片段可跳过末尾定界符，子片段直接返回父级。配置重载后不能确认旧候选。

## 导航与矩阵

[按键分派](../src/features/keyDispatch.ts)统一处理菜单确认、直接展开和跳转。[连续输入范围](../src/editor/editing.ts)从键入事务中计算。自动裸词候选和直接展开要求整个词都在范围内。移动光标、粘贴、撤销、失焦或插入片段会中断记录。手动补全和实时预览独立运行。

[占位符会话](../src/features/navigation/tabStopState.ts)按层记录跳转方式。模板按字段编号跳转。插入矩阵、增行、增列或执行「恢复矩阵导航」后才按格跳转。手动进入矩阵时，未匹配短码的 Tab 交给宿主。子片段结束后恢复父级。[矩阵操作](../src/features/navigation/gridNavigation.ts)增行或增列后重新解析单元格，外层模板将矩阵视为一个已填字段。隐藏标记保留导航，关闭导航清除会话。

| 默认按键 | 处理顺序 |
| --- | --- |
| `Tab` | 列表打开时仅按设置确认。导航中只有短码、自定义绑定和完整矩阵尺寸可优先展开。其他位置也允许完整命令名 |
| `Shift+Tab` | 在当前片段或矩阵内反向导航。输入法组词期间暂停双向跳转 |
| `Enter` | 列表打开且允许确认时插入候选，其他情况交给编辑器 |
| `Ctrl+I`（macOS 为 `Cmd+I`） | 列表打开时切换详情，其他情况交给编辑器处理斜体 |
| `Esc` | 先关闭列表。没有列表时清除占位符会话，宿主仍可继续处理 |

[命令注册](../src/plugin/commands.ts)提供八条 Obsidian 命令，不指定默认快捷键。快捷键由 Obsidian 保存。手动补全、浮窗开关及四条矩阵命令通过 `editorCheckCallback` 检查上下文。检查阶段不提交编辑事务。列表打开时，[详情键](../src/plugin/obsidianBindings.ts)临时绑定到活动视图，关闭列表即释放，保留正文斜体。

[矩阵解析](../src/math/gridEditing.ts) 在光标所在的最内层环境中识别单元格。跳转、占位标记和加列共用可写末端。例如 `3 & 4 % note` 的第二格止于 `4` 之后。插行保留分隔符、行距和注释。结构修改先在局部文本中验证，行宽或列定义检查失败时取消提交。

## 预览与布局

[浮窗开关](../src/editor/popups.ts)按编辑器跟踪公式起点。隐藏时保留候选选中项，释放菜单按键。离开公式后自动恢复。短码下划线与 Tab 共用 `quickInputAt`。详情面板保留模板换行，超过四行时滚动查看。

[菜单视图](../src/features/completion/suggestion/suggestView.ts) 协调[行内提示](../src/features/completion/ghostText.ts)、[候选列表](../src/features/completion/suggestion/suggestList.ts)、[详情面板](../src/features/completion/suggestion/suggestDetail.ts)和[菜单布局](../src/features/completion/suggestion/suggestLayout.ts)。

[预览状态](../src/features/preview/previewState.ts) 根据公式和选区计算内容，[预览视图](../src/features/preview/previewView.ts) 负责渲染。仅当详情面板实际放得下、示例成功渲染、命令前后都没有其他公式内容时才隐藏实时卡片。

两个浮窗共用[布局计算](../src/ui/floating/geometry.ts)，每个编辑器由[浮窗协调逻辑](../src/features/popupLayout.ts) 在同一帧内依次放置。单独命令先放菜单，其余情况按避让设置决定顺序。[MathJax 渲染器](../src/ui/mathRenderer.ts) 共享加载任务，按内容和显示模式缓存最多 300 条候选预览。加载失败时预览回退为源码，下一次请求可重试。异步回写前需检查视图和公式是否仍然有效。

## 开发与验证

在插件根目录使用 pnpm 10.26 或更高版本运行 `pnpm install --frozen-lockfile`。`pnpm run dev` 监听构建，重新加载 Obsidian 插件后检查实际行为。

运行 `pnpm test` 会先检查类型，再分别运行代码测试和仓库检查。`pnpm run test:unit`、`test:integration` 和 `test:contracts` 分别检查单元、跨模块行为和数据一致性。`pnpm run test:coverage` 统计源码覆盖率。`pnpm run test:meta` 需要 Git 工作树、可写临时目录和启动 Node 子进程的权限。

`pnpm run verify` 要求源码行、语句、函数和分支覆盖率各达到 90%，单文件行覆盖率达到 70%。V8 报告包含未导入的源码，排除类型声明，摘要写入 `coverage/coverage-summary.json`。界面测试在 jsdom 中使用真实 CodeMirror 和模拟的 Obsidian API。仍需在隔离库核对实际排版、输入法和窗口焦点。

[依赖检查](../tests/meta/architecture.test.ts)同时检查类型与运行时导入，在文件、模块和功能目录三个层次拒绝循环。ESLint 另行限制基础模块对宿主和上层功能的依赖。

从其他目录运行单个文件可用 `pnpm -C <插件目录> exec vitest run tests/unit/math/mathParser.test.ts`，用 `-t` 筛选标题，`--bail=1` 遇到首次失败停止。

| 修改范围 | 自动化测试 | 隔离库检查 |
| --- | --- | --- |
| 公式识别 | [全文解析](../tests/unit/math/mathParser.test.ts)、[增量对照](../tests/integration/editor/mathIndex.test.ts) | 跨行粘贴、未闭合公式、修改文首围栏 |
| 补全与片段 | [编辑事务](../tests/integration/features/completion/acceptance.test.ts)、[短码](../tests/integration/math/quickInput.test.ts)、[占位符](../tests/integration/features/navigation/tabStops.test.ts) | 确认、撤销、嵌套跳转、输入法组词 |
| 矩阵 | [结构编辑](../tests/integration/features/navigation/gridEditing.test.ts)、[命令检查](../tests/integration/features/navigation/gridCommands.test.ts) | 行尾注释、嵌套环境、按键冲突 |
| 预览与设置 | [渲染恢复](../tests/unit/ui/mathRenderer.test.ts)、[浮窗位置](../tests/integration/features/popupLayout.test.ts)、[设置分组](../tests/contracts/settingGroups.test.ts)、[语言包](../tests/contracts/i18n.test.ts) | 双窗口、渲染失败、重载插件和语言切换 |

在窄分屏中打开长公式的补全详情。横向滚动预览至公式末尾再滚回，确认源码和标题保持原位。切换到短公式后应完整居中显示。

验证详情键时，在公式中输入 `\fra`，连续两次切换详情，确认源码和选区不变。按 `Esc` 收起列表，再选中正文按同一快捷键，确认能应用斜体。

比较性能时固定 Obsidian 版本、笔记和界面状态，分别记录正文、行内公式、块公式与菜单可见时的输入耗时。报告预热次数、样本数、中位数和 P95，区分同步事务耗时和最终绘制时间。

## 发布

1. 同步 [package.json](../package.json) 和 [manifest.json](../manifest.json) 的版本。最低 Obsidian 版本变化时，核对 [versions.json](../versions.json) 的回退映射。
2. 归档[英文日志](../CHANGELOG.md)和[中文日志](../CHANGELOG_CN.md)，保留空的未发布区。将 `X.Y.Z` 换成目标版本，运行 `node scripts/release-notes.mjs X.Y.Z` 预览双语发布说明。
3. 运行 `pnpm run verify`，检查两套 ESLint、兼容性、测试类型、自动化测试、覆盖率和生产构建。合并后确认 [main 分支 CI](../.github/workflows/ci.yml) 通过。
4. 正式发布时，在已验证的主分支提交上推送与清单一致的标签，省略 `v` 前缀。[发布工作流](../.github/workflows/release.yml) 生成构建证明并上传 `main.js`、`manifest.json` 和 `styles.css`。
