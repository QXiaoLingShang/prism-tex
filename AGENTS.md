# PrismTeX 开发约定

PrismTeX 是面向桌面端和移动端的 Obsidian LaTeX 插件。先读 [架构概览](./docs/architecture.md)，按任务查阅 [实现细节](./docs/implementation.md)。

## 工具与检查

- 从插件仓库根目录运行命令。使用 pnpm 10.26 或更高版本，CI 覆盖 Node.js 20 和 22。
- `pnpm install --frozen-lockfile` 安装依赖，`pnpm run dev` 监听构建。重新加载 Obsidian 插件后检查实际行为。
- `pnpm test` 检查测试类型并运行测试。完整验证用 `pnpm run verify`，包含两组 ESLint、兼容性检查、测试类型、源码覆盖率、仓库检查和生产构建。

## 修改代码

- 使用 TypeScript 严格模式，保留数组和索引访问检查。
- `src/main.ts` 负责插件生命周期和注册。`src/plugin/editorExtensions.ts` 统一组合编辑器扩展，生产代码和测试共用同一入口。
- `src/math/` 只依赖内部纯 TypeScript 模块，负责 TeX 识别、模板和矩阵语法。词条生成、绑定、插入计划与排序由 `src/catalog/` 维护。检索所需的翻译由装配入口传入。
- `src/editor/` 维护共享索引、输入法状态、设置读取与事务基础设施。`src/features/` 按行为组织。跨功能只调用单向的查询或动作，不遍历其他功能的会话树，不直接修改其状态。Tab 冲突统一在 `features/keyDispatch.ts` 解决。宿主命令与扩展装配归 `src/plugin/`。
- 类型放在概念所属模块。依赖方向也约束类型导入。按职责和变化原因拆分文件，避免仅为行数、目录对称或转发导出增加中间层。
- 设置、词库和翻译按插件实例持有。可撤销的编辑状态使用 CodeMirror 事务和 StateField，视图资源跟随 ViewPlugin 销毁。缓存须有明确的键、生命周期和失效条件。
- 补全、预览和导航复用 `mathAt`。区分文档、公式和片段的相对位置，避免在每次键入时重复扫描全文。
- 设置集中在 `src/settings/`，语言包加载在 `src/i18n/`。默认值、范围和恢复逻辑统一在 `schema.ts`。设置变更经过 `updateSetting` 或 `updateInput`，成功写入后再发布。新增界面文案同步四份 `locales/*.json`，变更英文键后运行 `node scripts/locale-types.mjs`。保留用户语言覆盖路径和已发布的设置键。
- 保持插件 ID 和命令 ID 稳定。对照 `manifest.json` 的最低版本检查新增 Obsidian 功能，必要时提供兼容路径。运行时代码保持移动端可用。
- 默认离线处理笔记。仅响应明确的用户操作写入剪贴板。视图销毁或插件卸载时释放监听器、布局任务和按键绑定。
- 浮窗由 `features/popupLayout.ts` 在每个视图内协调。只有详情实际可见、渲染成功且范围完整时才去掉实时预览。纯几何和 DOM 测量分别放在 `ui/floating/` 的 geometry 和 measurement。调整避让时覆盖窄窗、恢复宽窗、渲染失败及多编辑器隔离。
- ESLint 检查关键层的反向导入，`tests/meta/architecture.test.ts` 检查文件和功能目录的循环依赖。出现循环先确认状态和类型应由谁持有，不能靠改为类型导入或增加转发文件绕过。

## 测试约束

- 按验证对象选目录。单模块行为放 `tests/unit/<对应 src 路径>/`，跨模块流程、编辑器事务和宿主交互放 `tests/integration/<主模块路径>/`。语言包、词库和设置清单等跨文件约束放 `tests/contracts/`。依赖 Git、仓库文件清单、临时目录或子进程的检查放 `tests/meta/`，缺少前置条件时明确失败。
- 文件名用 `<模块或行为>.test.ts`，用 Vitest 的 `describe` 按行为分组。同一文件只负责一个主题，新增独立场景时按职责拆分。禁止提交跳过、独跑或无行为断言的占位用例。共享语料放 `tests/fixtures/`，测试文件之间禁止相互导入。
- 共用辅助函数与宿主替身分别放 `tests/support/*.helper.ts`、`*.mock.ts`。状态测试复用 `editor.helper.ts` 的真实 EditorState、按键与扩展入口。DOM 测试显式启用 jsdom，复用 `dom.helper.ts`、`view.helper.ts` 和 `obsidian.mock.ts`。只在辅助层桥接宿主类型并说明范围，禁止另建假编辑器或复制生产算法计算预期结果。
- 新增或修改 UI、命令、设置和生命周期行为时，验证可观察结果、失败或取消路径，涉及资源时验证销毁和解绑。异步测试等待实际结果，延时行为使用可控时钟。每例清理视图、定时器、全局替身、缓存和临时文件，保证独跑与乱序结果一致。
- 定向运行 `pnpm run test:unit`、`test:integration`、`test:contracts`、`test:meta` 或 `pnpm exec vitest run <文件>`。提交前运行 `pnpm run verify`。保持测试和辅助代码受严格类型检查及两组 ESLint 约束，禁止用排除文件、降低门槛或关闭检查掩盖失败。
- `pnpm run test:coverage` 统计所有 `src/**/*.ts`（声明文件除外，包括未导入文件）。行、语句、函数和分支覆盖率各至少 90%，单文件行覆盖率至少 70%。覆盖率不能替代回归断言。移动测试或调整命令时同步中英文实现指南并确认测试发现数量。

## 验收与文档

- 修复缺陷时补充对应的回归测试。编辑行为核对源码、选区和撤销。涉及输入法、浮窗、焦点或快捷键时，在隔离库复测并说明未验证的场景。
- 更新公开文档时同步中英文。架构概览保留主流程，具体实现写入实现指南。
- 审核稿、实验日志和临时测试库保留在仓库外。禁止提交审核稿或在仓库内引用。禁止提交本地 `data.json`、`node_modules/` 和构建产物 `main.js`。

## 每次提交

- 对照暂存区改动，在同一提交中同步更新 [CHANGELOG.md](./CHANGELOG.md) 的 `## [Unreleased]` 和 [CHANGELOG_CN.md](./CHANGELOG_CN.md) 的 `## [未发布]`。日常提交不预填版本号或日期。
- 按 Keep a Changelog 分类，保持双语条目含义、分类和顺序一致。简述实际影响，同一事项更新原条目，避免重复罗列提交记录。
- 提交前用 `git diff --cached` 核对两份日志与本次改动。分批提交时只记录当前批次，不提前写入后续改动。

## 发布

- 在两个未发布标题下方插入 `## [X.Y.Z] - YYYY-MM-DD`，将本次条目归入新版本，保留空的未发布区。
- 同步更新文末的比较链接。未发布区比较最新标签与 `HEAD`，新版本比较上一标签与新标签。
- 版本号同步后运行 `node scripts/release-notes.mjs X.Y.Z`，确认生成的双语正文只包含本次发布的内容。
- 核对插件清单和包版本。发布标签与清单版本一致，不加 `v`。检查 GitHub Release 的 `main.js`、`manifest.json` 和 `styles.css`。最低版本变更时检查 `versions.json` 的回退版本。
