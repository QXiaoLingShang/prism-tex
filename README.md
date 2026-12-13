# PrismTeX

VS Code-style LaTeX IntelliSense, flicker-free inline math live preview, anti-occlusion layout around block math, externalized multi-language localization, and Tab placeholder navigation for [Obsidian](https://obsidian.md).

## Features

- **Flicker-Free Inline Math Live Preview**
  - Renders `$...$` formulas in real time using Obsidian's built-in MathJax engine — including **unclosed math** while you are still typing (e.g. `$x + \fr`).
  - Displays status badges (`Typing` / `Incomplete`), ignores `$50` currency literals, escaped `\$`, and code blocks, and includes a one-click copy button.
- **VS Code-Style Two-Pane IntelliSense & Ghost Text**
  - Compact command list with kind badges (`Struct`, `Greek`, `Operator`, `Relation`, `Function`, `Accent`, `Arrow`, `Env`, `Custom`), substring match highlighting, and frequency-aware ranking.
  - Side-by-side **Live MathJax Preview Pane** showing rendered math output, expanded snippet template, and aliases as you navigate with keyboard or mouse hover.
  - Inline **Ghost Text** after the cursor for the top match, accepted cleanly with `Tab`.
  - Full mouse & keyboard ergonomics: hover to preview, click to insert, `Tab` / `Enter` to accept, `Ctrl+Space` to trigger manually, and `Ctrl+I` (`Cmd+I` on macOS) to toggle the detail pane.
- **Anti-Occlusion Geometry Around Block Math (`$$...$$`)**
  - Measures visible `.cm-embed-block.cm-math` / `.math-block` elements and sibling popups so the IntelliSense popup and live preview card automatically flip or dodge obstacles instead of covering your formulas.
  - Automatically suppresses duplicate floating cards for closed `$$...$$` blocks when Obsidian Live Preview already renders its native block preview underneath.
- **Tab-Stop Snippet Navigation**
  - Supports `$1`, `$2`, `${1:default}`, and `$0` placeholders in templates such as `\frac{$1}{$2}$0` and `\begin{cases}...\end{cases}` with `Tab` / `Shift+Tab` jumping and subtle visual markers.
- **Externalized Multi-Language Support (`locales/*.json`)**
  - Ships with external JSON localization files for `en`, `zh-CN`, `zh-TW`, and `ja`, defaulting to Obsidian's active language (`auto`) with runtime override support from `<plugin-dir>/locales/<lang>.json`.

## Keyboard Shortcuts

| Context | Key | Action |
| :--- | :--- | :--- |
| Inside math (`$...$` / `$$...$$`) | `\` or `\begin{` | Open IntelliSense automatically |
| Inside math | `Ctrl+Space` | Manually trigger IntelliSense |
| IntelliSense open | `↑` / `↓` / `PageUp` / `PageDown` | Navigate suggestions |
| IntelliSense open | `Tab` / `Enter` / Mouse Click | Insert highlighted suggestion |
| IntelliSense open | `Ctrl+I` (`Cmd+I`) | Toggle side MathJax preview pane |
| IntelliSense open | `Esc` | Dismiss popup |
| After inserting snippet | `Tab` / `Shift+Tab` | Jump to next / previous placeholder |

## Custom Snippets

Configure custom commands in **Settings → PrismTeX → Custom commands & snippets** (one entry per line):

```text
\R = \mathbb{R}$0 | Real numbers
\E = \mathbb{E}[$1]$0 | Expectation
\pd = \frac{\partial $1}{\partial $2}$0 | Partial derivative
```

Use `$1`, `$2`, ... for Tab stops and `$0` for the final cursor exit position.

## Localization (`locales/*.json`)

All UI strings, category labels, and built-in entry descriptions live in external JSON files under [`locales/`](./locales):

- [`locales/en.json`](./locales/en.json) (canonical schema & fallback)
- [`locales/zh-CN.json`](./locales/zh-CN.json)
- [`locales/zh-TW.json`](./locales/zh-TW.json)
- [`locales/ja.json`](./locales/ja.json)

You can customize wording at runtime by placing or editing `<vault>/.obsidian/plugins/prism-tex/locales/<locale>.json` without rebuilding. Automated tests enforce key parity across all bundled locale files.

## Installation

### Manual / Local Development

1. Clone or build this repository into `<vault>/.obsidian/plugins/prism-tex/`.
2. Install dependencies and build:
   ```bash
   pnpm install
   pnpm run build
   ```
3. Ensure `manifest.json`, `main.js`, and `styles.css` are at `<vault>/.obsidian/plugins/prism-tex/`.
4. Reload Obsidian and enable **PrismTeX** in **Settings → Community plugins**.

## Development & CI

```bash
pnpm test        # Run unit & locale-parity tests (esbuild + node:test)
pnpm run build   # Type-check with tsc and bundle production main.js
pnpm run lint    # Run ESLint with eslint-plugin-obsidianmd
```

GitHub Actions CI (`.github/workflows/ci.yml`) runs tests, production build, and ESLint across Node.js `20.x` and `22.x`.

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI pipeline
├── locales/                   # Externalized i18n JSON configs (en, zh-CN, zh-TW, ja)
├── src/
│   ├── main.ts                # Plugin lifecycle, commands & locale override loader
│   ├── i18n.ts                # Locale resolver, JSON bundle loader & fallback merger
│   ├── settings.ts            # Settings schema & defaults
│   ├── settingsTab.ts         # Obsidian settings tab UI
│   ├── data/                  # Built-in LaTeX catalog & search/ranking engine
│   ├── math/                  # Math context parser, MathJax cache, snippet parser
│   └── editor/                # CM6 IntelliSense, live preview, anti-occlusion & tab-stops
├── tests/                     # Unit & i18n schema parity tests
├── LICENSE                    # MIT License
└── manifest.json              # Obsidian plugin manifest (id: prism-tex)
```

## Author & License

- **Author**: 小铃殇 ([QXiaoLingShang](https://github.com/QXiaoLingShang))
- **License**: [MIT](./LICENSE)
