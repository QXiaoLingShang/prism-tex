# PrismTeX architecture

[简体中文](../architecture.md) · [Glossary](glossary.md) · [User guide](../../README.md)

PrismTeX adds LaTeX completion, snippet navigation and live preview to Obsidian’s Markdown editor. CodeMirror 6 manages the document and selection. MathJax typesets formulas.

## Overview

```mermaid
flowchart TD
    Host["Obsidian · Plugin and settings"] --> Editor["CodeMirror 6 · Document and selection"]
    Editor --> Math["Identify the active formula"]
    Math --> Input["Completion and navigation"]
    Math --> Preview["Live preview"]
    Input -->|Apply edit| Editor
```

Completion and live preview share the active formula but control their own visibility. Selecting part of a formula closes the suggestion list while the preview can still show the whole formula.

[Plugin assembly](../../src/plugin/) connects host commands to editor extensions. [Features](../../src/features/) share the editor’s formula index, composition state and settings access. [Key dispatch](../../src/features/keyDispatch.ts) decides who handles Tab. Syntax operates on text and offsets. The catalog owns bindings, insertion plans and ranking.

## An edit from start to finish

With the default settings, enter a fraction inside inline math.

1. Type `\fra`. PrismTeX recognizes the prefix and looks up matching commands in the catalog.
2. Select `\frac` and press `Tab`. The editor inserts `\frac{}{}` and places the caret in the numerator.
3. Type `x`, press `Tab` to reach the denominator, then type `2`. The preview follows the edits.
4. Press `Tab` again to move past `\frac{x}{2}`.

## Where to start

| Task | Code | Guide |
| --- | --- | --- |
| Register a command or add a setting | [Plugin](../../src/main.ts), [settings](../../src/settings/), [translations](../../src/i18n/) | [Plugin and settings](implementation.md#plugin-and-settings) |
| Change how formulas are detected | [Syntax](../../src/math/), [line index](../../src/editor/mathIndex.ts) | [Formula detection](implementation.md#formula-detection) |
| Add a command or change completion | [Catalog](../../src/catalog/), [completion](../../src/features/completion/) | [Completion and insertion](implementation.md#completion-and-insertion) |
| Change navigation or matrix commands | [Plugin](../../src/main.ts), [navigation](../../src/features/navigation/) | [Navigation and matrices](implementation.md#navigation-and-matrices) |
| Adjust previews or popup placement | [Preview](../../src/features/preview/), [shared UI](../../src/ui/) | [Preview and layout](implementation.md#preview-and-layout) |
| Verify changes or prepare a release | [Tests](../../tests/), [scripts](../../scripts/) | [Development and verification](implementation.md#development-and-verification) · [Releases](implementation.md#releases) |
