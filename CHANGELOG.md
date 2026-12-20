# Changelog

[简体中文](./CHANGELOG_CN.md) · [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)

## [Unreleased]

### Changed

- Check source dependency directions and cycles, including type imports, during verification.
- Group editor features by behavior. Plugin registration, shared editor state and Tab dispatch now have separate owners.
- Separate TeX and matrix parsing from catalog entries, templates and ranking.
- Verification now enforces source coverage and test organization, with contributor guidance for editor and host tests.
- Expanded regression tests for custom commands, both settings interfaces, rule previews, suggestion layout, CodeMirror undo and plugin cleanup.
- Split the editor regression suite by behavior. Vitest runs unit, integration, consistency and repository checks separately, with type checks and both ESLint passes covering the tests.

### Fixed

- Restore live math when suggestion details cannot fit or render. Isolate preview caches by plugin and report clipboard failures.
- Reload language overrides per plugin and report unreadable files together. Deleted or invalid files fall back to bundled text and search descriptions.
- Validate saved settings individually, bound suggestion counts and preserve unknown fields on save. Unreadable rule data remains read-only.

## [0.6.0] - 2026-12-19

### Added

- Moving the caret next to a delimiter or inside an environment tag highlights both ends of the pair.
- Typing `\end{` suggests the innermost unclosed environment, including nested environments with the same name. Accepting a suggestion preserves surrounding braces.
- After a pause, a wavy underline marks the first extra `}`, stray `\end` or mismatched environment in the active formula. Hover for details. Turn off **Highlight formula errors** under **General** to hide underlines.

### Changed

- Ordinary typing away from delimiters skips pair indexing. Pair highlights and error underlines stay hidden during IME composition.

### Fixed

- Fenced code blocks in blockquotes no longer trigger formula editing features.

## [0.5.1] - 2026-12-19

### Fixed

- Wide formulas in completion details scroll horizontally while the source stays in place.
- Manual completion opens between the dollar signs of an empty inline formula.
- Suggestions pause during IME composition so clicks and keystrokes cannot accept unfinished input.
- Multiline templates and new matrix rows retain list indentation and blockquote markers, including in callouts.
- Incomplete or unrelated arguments after the cursor no longer suppress template placeholders.
- Manually opened suggestions keep filtering as you type or backspace, even with automatic suggestions disabled.
- Fixed clean installs on pnpm 11 and later by allowing the esbuild installation script.
- Kept dotted short code hints and hidden rule editor controls compatible with older Obsidian styles.

## [0.5.0] - 2026-12-19

> [!IMPORTANT]
> **Upgrading** · Obsidian now manages manual suggestions, popups and matrix commands. These commands have no default hotkeys. Search for `PrismTeX` in **Settings → Hotkeys** to reassign previous in-plugin bindings. With suggestions closed, `Enter` inserts a line break. Use **Insert matrix row below** to add a row.

### Added

- A dotted underline marks text that `Tab` can expand. Disable inline suggestions to hide the cue.
- Multiline custom snippets for display math, including pasted LaTeX environments and quoted blocks.
- A rule editor with live previews, inline errors, help examples and short code bindings.
- 17 commands for named operators, boxed expressions, math fonts, trigonometric and hyperbolic functions, limits and spacing.
- An optional converter for templates numbered from `$0`, with a preview and diagnostics for unsupported fields.

### Changed

- Updated both READMEs with recordings of Obsidian hotkey setup, live previews, matrix navigation and custom rules, plus a link for reporting issues.
- Matrix navigation starts on insertion or when adding rows or columns. To resume it, right-click a cell or use the new command. Outside navigation, unmatched Tab presses return to the editor.
- Moved rule editing to the top of settings, shortened labels in all four languages and hid inactive preview and suggestion options.
- Built-in descriptions now come from locale files. Category keys use English names and still accept existing translation overrides.
- Marked the plugin as desktop-only and updated the manifest description to “A VS Code-style LaTeX autocomplete plugin.”
- Short codes now use fixed targets independent of menu history. Suggestions show the active bindings after custom commands load.
- During navigation, Tab moves past full command names in placeholders and matrix cells. Short codes, custom bindings and sized matrices still expand there.
- Saved and new rules use one format. Separate descriptions with ` | ` to keep `x|y` literal. Rules take effect after saving. Examples are optional.

### Fixed

- Unclosed formulas keep the full inserted template in live preview, including nested fields.
- Suggestion details wrap long source lines and let you scroll through multiline templates.
- Toggles and language preferences revert to the last saved values if a write fails.
- Replacing a full command label now keeps its short codes. Unnamed snippet descriptions follow the interface language.
- Matrix names and their abbreviations use the same default size. Tab no longer expands a partial dimension before the `*` separator.
- Custom snippets preserve paired vertical bars, escaped dollar signs and TeX groups in placeholder defaults. Completion and hints now share one parser.
- Function completion reuses existing arguments. No-op expansions release Tab, and top-level snippets can exit past trailing delimiters without `$0`.
- Tab no longer expands existing, pasted or undone text, link destinations or equation tags.
- Templates containing matrices now follow numbered fields and resume at the next outer field after structural edits.
- Custom commands with Chinese names or numeric suffixes can now be completed by typing their full names with a backslash.

## [0.4.4] - 2026-12-16

### Fixed

- The detail shortcut binding for Obsidian 1.5.7 and later now uses the version guard form recognized by the plugin review scan, so releases pass compatibility checks while older versions keep the existing fallback.

## [0.4.3] - 2026-12-16

### Fixed

- `Ctrl+I` (`Cmd+I` on macOS) toggles details without changing the formula while suggestions are open. Closing the list restores the editor’s italic shortcut.

### Changed

- Reorganized the editor, settings and shared UI modules and enabled TypeScript strict mode for the plugin and tests.
- Moved release scripts to `scripts/` and updated the English and Chinese developer guides in `docs/`.

## [0.4.2] - 2026-12-16

### Added

- [Architecture overview](https://github.com/QXiaoLingShang/prism-tex/blob/main/docs/architecture.md) and [implementation guide](https://github.com/QXiaoLingShang/prism-tex/blob/main/docs/implementation.md) in Chinese.

### Changed

- Typing in long notes is faster. Completion and live preview share an incremental formula index.
- CI and release builds now run the same checks, including Obsidian compatibility and test type checking.

### Fixed

- Command completion and short codes preserve existing arguments, including those separated by spaces.
- Undoing a completion restores the typed prefix.
- Completion no longer triggers in LaTeX comments or expands a matrix while editing its name or dimensions.
- Matrix navigation and column insertion stop before trailing comments. New rows preserve spacing after starred row breaks.
- Placeholder visibility updates immediately, and leaving a snippet clears stale markers.
- `Tab` no longer jumps between placeholders during IME composition.
- Refreshing settings keeps manually opened suggestions visible.
- Live preview shows the formula source if MathJax fails to load and retries on the next request.
- Invalid translation overrides fall back to the bundled language pack.

## [0.4.1] - 2026-12-15

### Fixed

- Matrix shortcut controls now fall back to native tooltips on Obsidian 1.0.x.
- Preview and completion panels clear the previous height limit before measuring their contents.
- Short code parsing no longer requires ES2020. Locale imports retain their types without automatic JSON resolution.

## [0.4.0] - 2026-12-14

### Added

- `Tab` expansion for short codes and command names without a backslash.
- Size presets and custom dimensions for matrices, arrays and multiline equations.
- Clickable placeholders and nested snippet navigation.
- Configurable shortcuts for inserting rows and columns and exiting math environments.
- Independent settings for quick input, placeholder navigation, markers and completion keys.

### Changed

- Exact command matches take precedence over partial matches.
- Moving the caret or selecting text dismisses completion suggestions.

### Fixed

- Live preview disappearing during navigation, paste, undo or redo within a formula.
- Stale placeholders after deleting, replacing or undoing snippets.
- Incorrect row insertion after a matrix row ending in `\\`.
- Clipped matrix previews in the suggestion list.
- Delayed updates to the language selector after switching languages.

## [0.3.1] - 2026-12-14

### Fixed

- The `Ctrl` key listener remained active after the popup was removed.

## [0.3.0] - 2026-12-14

### Added

- Holding `Ctrl` temporarily hides popups without clearing the selected suggestion.

### Changed

- Preview avoidance is disabled by default and applies only to the active formula.
- Popups can move higher to leave more room for the preview.

## [0.2.2] - 2026-12-14

### Changed

- The live preview stays horizontally centered on the caret as it moves.

## [0.2.1] - 2026-12-14

### Added

- Build provenance attestations for release assets.

### Fixed

- Obsidian API compatibility issues in the editor and settings.

## [0.2.0] - 2026-12-14

### Added

- LaTeX command completion and live MathJax previews.
- Custom snippets with `Tab` and `Shift+Tab` navigation.

[Unreleased]: https://github.com/QXiaoLingShang/prism-tex/compare/0.6.0...HEAD
[0.6.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.5.1...0.6.0
[0.5.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.5.0...0.5.1
[0.5.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.4...0.5.0
[0.4.4]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.3...0.4.4
[0.4.3]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.2...0.4.3
[0.4.2]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.1...0.4.2
[0.4.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.4.0...0.4.1
[0.4.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.3.1...0.4.0
[0.3.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.3.0...0.3.1
[0.3.0]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.2...0.3.0
[0.2.2]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/QXiaoLingShang/prism-tex/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/QXiaoLingShang/prism-tex/releases/tag/0.2.0
