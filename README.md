<h1 align="center">
  <img src="./assets/icon.svg" width="100" height="100" alt="" /><br />
  PrismTeX
</h1>

<p align="center">
  <strong>A VS Code-style LaTeX autocomplete plugin for Obsidian.</strong><br />
  Live MathJax previews and <kbd>Tab</kbd> navigation through snippet placeholders.
</p>

<p align="center">
  <a href="https://github.com/QXiaoLingShang/prism-tex/releases/latest"><img src="https://img.shields.io/github/v/release/QXiaoLingShang/prism-tex?sort=semver&amp;color=6545C8" alt="GitHub Release" /></a>
  <a href="https://github.com/QXiaoLingShang/prism-tex/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/QXiaoLingShang/prism-tex/ci.yml?branch=main&amp;label=CI" alt="CI" /></a>
  <a href="https://obsidian.md/"><img src="https://img.shields.io/badge/Obsidian-1.0.0%2B-7955D9?logo=obsidian&amp;logoColor=white" alt="Obsidian 1.0.0+" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-167D72" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="./README_CN.md">简体中文</a>
</p>

<p align="center">
  <img src="./assets/prism-tex.gif" width="880" alt="In Obsidian, type \fra and select \dfrac. Three Tab presses insert the fraction, move to the denominator and exit the fraction." />
</p>

## Features

- **Autocomplete** for LaTeX commands, aliases and environments.
- **MathJax previews** for selected commands and unfinished inline equations.
- **Tab stops** in built-in and custom snippets.
- **Preview avoidance** keeps suggestions clear of the active formula's preview (off by default).

## Installation

### Community plugins (Recommended)

1. In Obsidian, open **Settings → Community plugins → Browse**, search for **PrismTeX**, then click **Install** and **Enable**.
2. Or visit [PrismTeX on Obsidian Community](https://community.obsidian.md/plugins/prism-tex) directly to browse and install it.

### Manual / Build from source

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/QXiaoLingShang/prism-tex/releases/latest) or build from source.

```sh
pnpm install --frozen-lockfile
pnpm run build
```

Copy the three files to `<vault>/.obsidian/plugins/prism-tex/`.
Reload Obsidian and enable **PrismTeX** in **Settings → Community plugins**.

## Shortcuts

| Keys | Action |
| --- | --- |
| `\` or `Ctrl+Space` | Show suggestions inside math |
| `↑` / `↓` | Preview the previous or next suggestion |
| `Tab` or `Enter` | Accept the selected suggestion |
| `Tab` / `Shift+Tab` | Move to the next or previous placeholder |
| `Ctrl+I` (`Cmd+I` on macOS) | Toggle the detail pane |
| Hold `Ctrl` | Temporarily hide popups without losing the selected suggestion |
| `Esc` | Dismiss suggestions or exit snippet navigation |

## Custom snippets

Add one entry per line in **Settings → PrismTeX → Custom commands & snippets**.

```text
\dv = \frac{d $1}{d $2}$0 | Derivative
```

`$1` and `$2` mark Tab stops. `$0` sets the final cursor position.

## Support

If **PrismTeX** makes writing LaTeX in Obsidian smoother for you, consider giving this repository a ⭐ [Star on GitHub](https://github.com/QXiaoLingShang/prism-tex) — it helps more people discover the plugin and keeps development going! Feedback and suggestions are also welcome in [Issues](https://github.com/QXiaoLingShang/prism-tex/issues).

---

[MIT](./LICENSE)
