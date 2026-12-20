# PrismTeX implementation guide

[简体中文](../implementation.md) · [Architecture](architecture.md) · [Glossary](glossary.md)

## Plugin and settings

The [plugin entry point](../../src/main.ts) loads settings, translations and the catalog, then calls [createEditorExtensions](../../src/plugin/editorExtensions.ts). The plugin and editor state tests use the same extension order to preserve key precedence.

| Owner | State | Lifetime |
| --- | --- | --- |
| Plugin instance | Settings, translations, catalog and commands | Obsidian unregisters commands on unload. |
| CodeMirror state | Line index, active formula, completion and placeholder sessions | Transactions produce new states. Previous states remain readable. |
| Editor view | Popups, layout frames and listeners | Each window manages its own views. Destroying a view releases its resources. |
| Plugin instance | MathJax loading and suggestion previews | Unloading the plugin clears the preview cache. |

For a new setting, update [defaults and loading](../../src/settings/schema.ts), [control definitions](../../src/settings/settingGroups.ts) and [all four translations](../../locales/). The [locale loader](../../src/i18n/overrides.ts) also reads overrides from `locales/<locale>.json` in the installed plugin directory.

Each load starts with bundled text. Missing files are optional. A single notice lists unreadable or invalid paths. Run `node scripts/locale-types.mjs` after changing English UI keys to refresh compatibility declarations.

The [settings tab](../../src/settings/settingsTab.ts) and command palette call `updateSetting`. The [settings writer](../../src/settings/settingsWriter.ts) merges each change into the last saved snapshot. Settings and catalog entries take effect only after a successful write. On failure, controls revert and the rule editor keeps its draft.

Settings fall back independently. Boolean and integer strings are accepted on load, with suggestion counts bounded to 5–50. Startup never writes settings. Explicit saves retain unknown keys. Unreadable data or non-string rules disable writes.

## Formula detection

The [line index](../../src/editor/mathIndex.ts) and [full parser](../../src/math/mathParser.ts) share `scanMathLine`, which tracks display math and fenced code at the end of each line.

- **Updates** start at the earliest edit. After the final edit, scanning stops when the outgoing state matches the original. Line counts align the old and new indexes after insertions or deletions.
- **Queries** inspect the current line first. For display math, the parser finds the surrounding block and reads that slice. `mathAt` reuses the last query for a given editor state, including misses in prose.
- **Unclosed formulas** preview up to the caret by default. After completion, the preview tracks the end marked by `insertionEndEffect`. Nested insertions keep the furthest end. Moving past it restores the caret boundary. Completion and matrix edits use `formulaText` when they need the suffix.

Changing a fence near the start of a note or editing a long unclosed block can still require a large scan.

### Formula structure

`structureAt` caches [scan results](../../src/math/mathStructure.ts) by document and formula range. Pair highlighting, environment completion and [diagnostics](../../src/features/diagnostics/structureDiagnostics.ts) share one scan. Diagnostics track brace depth and environment nesting separately so intervals such as `(a,b]` remain valid.

Pair highlighting skips the scan when the caret is away from delimiters. After 600 ms of inactivity, diagnostics check the active formula if its math delimiters are closed. The first conflicting closer takes priority. The scanner skips further diagnostics after a macro definition because it cannot expand macros.

Display math also checks for unclosed groups and environments. The scanner caches the innermost unmatched opener across lines. Missing-closer hints stay hidden when only whitespace follows the opener, while suggestions are open or while a placeholder is active.

Moving the caret within the formula preserves the mark. Selections, IME composition and edits or completions involving the affected tags or placeholders suppress it. Turning off **Highlight formula errors** leaves pair highlighting and completion enabled.

### Offsets

Offsets count UTF-16 code units. Ranges exclude the end position.

| Data | Origin | Conversion to document offsets |
| --- | --- | --- |
| Active formula, selection and completion session | Document start | Use directly. |
| Token matches and cells | Formula content start | Add `contentFrom`. |
| Snippet placeholders | Expanded snippet start | Add the insertion position, then map subsequent edits through CodeMirror. |

## Completion and insertion

1. [Editor events](../../src/editor/editing.ts) distinguish typing, selection changes, paste and undo. [Trigger rules](../../src/math/completionRules.ts) recognize commands, environments and short codes while protecting comments, partial environment names and dimensions.
2. The [catalog](../../src/catalog/latexCatalog.ts) ranks candidates. The [completion session](../../src/features/completion/completionState.ts) tracks the replacement range, results and selection. Refreshing settings preserves a manual trigger.
3. [Completion actions](../../src/features/completion/completionActions.ts) select templates for suggestions and short codes. Command signatures reuse existing arguments. Custom expressions keep their literal terms. If expansion has no effect, navigation or the host can handle Tab.
4. The [snippet parser](../../src/math/snippetParser.ts) returns text and placeholder positions. [Insertion](../../src/features/navigation/tabStops.ts) applies text, selection and placeholders in one `input.complete` transaction. A single undo restores the original input.

### Catalog and short codes

Matrix syntax handles dimensions and TeX bodies. [Grid entries](../../src/catalog/gridEntries.ts) generate candidates. [Ranking](../../src/catalog/ranking.ts) caches names, aliases and translated descriptions per entry on first search. Usage and selection are evaluated for each query.

[Built-in commands](../../src/catalog/builtin/structures.ts) and [symbols](../../src/catalog/builtin/symbols.ts) have stable IDs. Commands expand by ID unless `quickName` specifies another spelling or `false`. Only one variant is the default for a given spelling. Other variants and search aliases remain available in the menu.

[Bindings](../../src/catalog/bindings.ts) map short codes to definition IDs at load time. The detail pane reads the reverse mapping. Usage history can reorder suggestions, while bare `Tab` uses exact bindings or [grid dimensions](../../src/math/environments.ts). To add a short code, update `DEFAULT_SHORTCUTS` and its tests.

[Custom commands](../../src/catalog/custom/commands.ts) override built-ins by full label. For example, `\frac{}{}` inherits the fraction short codes. A name-only `\frac` adds a variant and leaves `ff` and `fr` bound to the built-in fraction. Entries in `customShortcuts` target definition IDs. Use `-` to disable direct expansion.

The [rule editor](../../src/settings/rules/inputModal.ts) and startup loader use the same parser. The preview resolves exact commands and short codes against the draft. The editor shows the line and cause of the first error and blocks saving until the draft is valid. Invalid saved rules remain editable while the plugin uses its built-in catalog.

### Templates and insertion plans

The [rule reader](../../src/catalog/custom/rules.ts) separates names, bodies and descriptions. Use a top-level ` | ` before a description. Multiline environments are grouped by their tags. A `"""` block preserves the body verbatim. Parsing normalizes line endings to LF without rewriting settings. A separate inline index is built only when display-only rules exist, so they cannot shadow inline commands.

The [snippet parser](../../src/math/snippetParser.ts) produces the insertion text, ranges, display text and default preview together. Defaults support balanced TeX groups. `\$10` remains literal. A template supports up to 1,024 fields and one exit. Variables, nested fields, choices, multiple exits and overlapping empty fields produce diagnostics and skip the rule. Repeated numbers are independent fields.

The [template editor](../../src/settings/rules/templateBuilder.ts) calls the [converter](../../src/math/zeroBasedTemplate.ts) only when zero-based numbering is selected. It preserves escapes and defaults, increments field numbers and maps a trailing empty highest-numbered field to `$0`. The native parser validates the result used by the preview and draft. Loading saved rules never triggers conversion.

The [insertion plan](../../src/catalog/completionPlan.ts) reuses parsed results per entry. The detail header, ghost text and acceptance use the same context. Curated math examples remain separate. Without `$0`, a top-level snippet can exit past trailing delimiters. A nested snippet resumes its parent. Reloading the catalog invalidates old menu targets.

## Navigation and matrices

[Navigation keys](../../src/features/keyDispatch.ts) handle menu acceptance, direct expansion and navigation. The [typed range](../../src/editor/editing.ts) tracks continuous typing. Automatic bare suggestions and direct expansion require the whole word to fall within that range. Cursor movement, paste, undo, blur and snippet insertion reset it. Manual completion and live preview work independently.

Each [session](../../src/features/navigation/tabStopState.ts) follows numbered template fields or matrix cells. Cell navigation starts when inserting a matrix, adding a row or column, or running **Resume matrix navigation**. Moving into an existing matrix leaves unmatched Tab presses to the host. Finishing a nested snippet resumes its parent. [Matrix actions](../../src/features/navigation/gridNavigation.ts) rebuild the cells after row or column insertion. The enclosing template treats the matrix as one filled field. Hiding markers preserves navigation. Disabling navigation clears the session.

| Default key | Behavior |
| --- | --- |
| `Tab` | With the list open, accept only if enabled. During navigation, only short codes, custom bindings and complete grid sizes expand first. Elsewhere, full names also expand. |
| `Shift+Tab` | Move backward in the current snippet or matrix. Both directions pause during IME composition. |
| `Enter` | Accept a visible suggestion when enabled. Otherwise the editor handles the key. |
| `Ctrl+I` (`Cmd+I` on macOS) | Toggle details while the list is open. Otherwise the editor handles italics. |
| `Esc` | Dismiss the list first. With the list closed, clear the placeholder session and let the host continue. |

The [command module](../../src/plugin/commands.ts) registers eight commands with no default hotkeys. Obsidian stores their bindings. Manual suggestions, popup visibility and four matrix commands use `editorCheckCallback` to check context without dispatching edits. The [detail binding](../../src/plugin/obsidianBindings.ts) is active only while the list is open, so italics remain available in prose.

The [matrix parser](../../src/math/gridEditing.ts) finds cells in the innermost environment at the caret. Navigation, markers and column insertion use the same editable end. In `3 & 4 % note`, the second cell ends immediately after `4`. Row insertion preserves separators, spacing and comments. Structural edits must pass local row width and column specification checks before dispatch.

## Preview and layout

The [popup toggle](../../src/editor/popups.ts) tracks the opening delimiter per editor. A hidden menu keeps its selection and releases its keys. Leaving the formula restores popups. The dotted underline and Tab use the same `quickInputAt` lookup. The detail pane preserves line breaks and scrolls beyond four lines.

The [suggestion view](../../src/features/completion/suggestion/suggestView.ts) coordinates [ghost text](../../src/features/completion/ghostText.ts), the [list](../../src/features/completion/suggestion/suggestList.ts), the [detail pane](../../src/features/completion/suggestion/suggestDetail.ts) and [menu layout](../../src/features/completion/suggestion/suggestLayout.ts).

[Preview state](../../src/features/preview/previewState.ts) derives content from the formula and selection. The [preview view](../../src/features/preview/previewView.ts) renders it. Hide the live card only if details fit, the example rendered successfully and no other math surrounds the command.

Both popups share [layout calculations](../../src/ui/floating/geometry.ts) and use [one layout frame per view](../../src/features/popupLayout.ts). A standalone command places the menu first. Otherwise the avoidance setting determines priority. The [MathJax renderer](../../src/ui/mathRenderer.ts) shares loading and caches up to 300 suggestion previews by source and display mode. A failed load falls back to source text and allows retry on the next request. Check that the view and formula are still current before applying asynchronous results.

## Development and verification

From the plugin root, install dependencies with pnpm 10.26 or later using `pnpm install --frozen-lockfile`. Run `pnpm run dev` for watch builds. Reload the plugin in Obsidian to test the result.

Run `pnpm test` to check types, then run code and repository checks separately. Use `pnpm run test:unit`, `test:integration` or `test:contracts` for unit, cross-module or consistency checks. `pnpm run test:coverage` measures source coverage. `pnpm run test:meta` requires a Git checkout, writable temporary storage and permission to spawn Node processes.

`pnpm run verify` requires at least 90% coverage of lines, statements, functions and branches, and at least 70% line coverage per file. The V8 report includes unimported source files and excludes declarations. See `coverage/coverage-summary.json` for the summary. UI tests use CodeMirror in jsdom with simulated Obsidian APIs. Check actual layout, IME behavior and window focus in an isolated vault.

[Dependency checks](../../tests/meta/architecture.test.ts) include type and runtime imports and reject cycles across files, modules and feature folders. ESLint also restricts imports of host and feature code in shared modules.

From another directory, use `pnpm -C <plugin-directory> exec vitest run tests/unit/math/mathParser.test.ts`. Filter titles with `-t` or stop after the first failure with `--bail=1`.

| Area | Automated tests | Checks in an isolated vault |
| --- | --- | --- |
| Detection | [Full scan](../../tests/unit/math/mathParser.test.ts), [incremental comparison](../../tests/integration/editor/mathIndex.test.ts) | Multiline paste, unclosed formulas and edits to early fences |
| Completion and snippets | [Editing](../../tests/integration/features/completion/acceptance.test.ts), [short codes](../../tests/integration/math/quickInput.test.ts), [placeholders](../../tests/integration/features/navigation/tabStops.test.ts) | Acceptance, undo, nested navigation and IME composition |
| Matrices | [Structural edits](../../tests/integration/features/navigation/gridEditing.test.ts), [command checks](../../tests/integration/features/navigation/gridCommands.test.ts) | Trailing comments, nested environments and key conflicts |
| Preview and settings | [Rendering](../../tests/unit/ui/mathRenderer.test.ts), [placement](../../tests/integration/features/popupLayout.test.ts), [controls](../../tests/contracts/settingGroups.test.ts), [locales](../../tests/contracts/i18n.test.ts) | Multiple windows, rendering failures, plugin reload and language switching |

In a narrow split pane, open completion details for a wide formula. Scroll the preview horizontally to the end and back. The source and header should stay in place. Switch to a short formula and check that it fits and stays centered.

To check the detail shortcut, type `\fra` inside math and toggle details twice. Verify that the source and selection stay intact. Press `Esc`, select some prose and use the same shortcut to apply italics.

For performance comparisons, keep the Obsidian version, note and visible UI consistent. Measure prose, inline math, display math and an open suggestion list separately. Report warmups, sample count, median and P95. Measure synchronous dispatch and final paint separately.

## Releases

1. Match the versions in [package.json](../../package.json) and [manifest.json](../../manifest.json). If the minimum Obsidian version changes, check the fallback mapping in [versions.json](../../versions.json).
2. Archive the [English](../../CHANGELOG.md) and [Chinese](../../CHANGELOG_CN.md) entries and leave the unreleased sections empty. Preview the bilingual notes with `node scripts/release-notes.mjs X.Y.Z`, substituting the target version.
3. Run `pnpm run verify` for both ESLint passes, compatibility, test types, tests, coverage and the production build. After merging, check [CI on main](../../.github/workflows/ci.yml).
4. When publishing, push a tag on the verified main commit matching the manifest version without a leading `v`. The [release workflow](../../.github/workflows/release.yml) attests and uploads `main.js`, `manifest.json` and `styles.css`.
