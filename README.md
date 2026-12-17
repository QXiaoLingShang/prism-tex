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
  <strong>English</strong> · <a href="./README_CN.md">简体中文</a> · <a href="./CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="./assets/prism-tex.gif" width="880" alt="In Obsidian, type \fra and select \dfrac. Three Tab presses insert the fraction, move to the denominator and exit the fraction." />
</p>

## Features

- **Command completion** with MathJax previews for commands, aliases and environments.
- **Quick input** with short codes and nested Tab stops.
- **Matrix editing** with custom dimensions and configurable row, column and exit keys.
- **Live preview** follows the active formula. Moving the caret or selecting text within it closes only the suggestion list.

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

Enable **Keep the current formula visible** under **Settings → PrismTeX → Suggestions** to keep suggestions clear of the active preview. It is off by default.

| Keys | Action |
| --- | --- |
| `\` or `Ctrl+Space` | Show suggestions inside math |
| `↑` / `↓` | Preview the previous or next suggestion |
| `Tab` or `Enter` | Accept the selected suggestion |
| `Tab` / `Shift+Tab` | Move to the next or previous placeholder |
| `Ctrl+I` (`Cmd+I` on macOS) | Toggle details while suggestions are open. Otherwise, toggle italics. |
| Hold `Ctrl` | Temporarily hide popups without losing the selected suggestion |
| `Esc` | Dismiss suggestions or exit snippet navigation |

## Quick input

Type `ff` and press `Tab` to insert a fraction. In the numerator, type `sq` and press `Tab` to nest a square root.

Full names like `sin` and `Gamma` also expand directly. In a placeholder or matrix cell, `Tab` leaves these names unchanged and moves on. Type `\sin` there to use the suggestion list.

| Shortcut | Command |
| --- | --- |
| `ff` / `fr`, `df`, `tf` | `\frac`, `\dfrac`, `\tfrac` |
| `sq`, `bin`, `oo` | `\sqrt`, `\binom`, `\infty` |
| `bb`, `bf`, `cal`, `rm` | `\mathbb`, `\mathbf`, `\mathcal`, `\mathrm` |
| `@a`, `@b`, `@g`, `@t`, `@p` | `α`, `β`, `γ`, `θ`, `π` |

<p align="center">
  <img src="./assets/quick.gif" width="760" alt="Expand ff and sq with Tab to nest a square root inside a fraction" />
</p>

## Matrices and multiline equations

Type `\bmat` to browse common sizes or type `bmat2x3` and press `Tab` to insert a matrix directly. Dimensions are rows × columns. Both `x` and `*` work as separators. Templates support up to 1,024 cells.

<p align="center">
  <img src="./assets/sizes.gif" width="760" alt="Choose a 2 × 3 matrix and fill six cells with Tab" />
</p>

| Input | Result |
| --- | --- |
| `\bmat2x3`, `\pmat3` | 2×3 bracketed matrix, 3×3 parenthesized matrix |
| `\mat4x1`, `\eye3` | Four-element column vector, 3×3 identity matrix |
| `\cases3`, `\align4` | Three cases, four aligned equations |
| `\array2x3` | 2×3 array with centered columns |

Click a placeholder or use `Tab` and `Shift+Tab` to move between cells. Column insertion supports rectangular matrices and arrays with `l`, `c` or `r` columns.

| Default key | Action |
| --- | --- |
| `Enter` | Insert a row below the current row |
| `Alt+→` | Insert a column on the right |
| `Ctrl+Enter` | Exit the current environment |

<details>
<summary>Jump from a nested fraction to a matrix cell with the mouse</summary>

<p align="center">
  <img src="./assets/pointer.gif" width="760" alt="Jump from a nested fraction to a matrix cell with the mouse" />
</p>

</details>

<details>
<summary>Insert a row and a column into a 2 × 2 matrix</summary>

<p align="center">
  <img src="./assets/edit.gif" width="760" alt="Insert a row and a column into a 2 × 2 matrix" />
</p>

</details>

<details>
<summary>Build a piecewise function with cases3</summary>

<p align="center">
  <img src="./assets/cases.gif" width="760" alt="Build a piecewise function with cases3" />
</p>

</details>

<details>
<summary>Align two equations with align2</summary>

<p align="center">
  <img src="./assets/align.gif" width="760" alt="Align two equations with align2" />
</p>

</details>

## Shortcut settings

Under **Settings → PrismTeX → Matrix shortcuts**, disable matrix editing shortcuts while keeping `Tab` navigation, or click a binding to record new keys. Press `Esc` to cancel, **×** to clear or **↺** to restore the default.

To use `Enter` for line breaks, clear the row binding or change it to `Shift+Enter`.

With the list open, disabling `Tab` confirmation leaves the key to the editor. Disabling quick input only affects direct expansion while the list is closed.

<details>
<summary>Rebind, clear and restore the row shortcut</summary>

<p align="center">
  <img src="./assets/keys.gif" width="760" alt="Rebind, clear and restore the row shortcut" />
</p>

</details>

## Custom snippets

Open **Settings → PrismTeX → Edit rules**. Under **Commands**, write a rule or choose **Add template** to enter the name and body separately. Hover over **?** or focus it with Tab to see examples.

```text
\dv = \frac{d $1}{d $2}$0 | Derivative
```

`$1` and `$2` mark Tab stops. `${1:\frac{a}{b}}` selects a default value. `$0` sets the exit position.

Under **Short codes**, bind a short code to an existing command, one per line. Select a line to preview the result.

| Rule | Effect |
| --- | --- |
| `qq = frac` | Add `qq` alongside `ff` and `fr` |
| `ff = dfrac` | Rebind only `ff` to a display fraction |
| `导数 = dv` | Expand the custom derivative above with a Chinese short code |
| `dv = -` | Disable direct expansion of `dv` and keep `\dv` in the menu |

Use the target ID on the right. When names overlap, `frac` targets the original definition and `custom:frac` targets a separate personal variant. Single letters expand only when explicitly bound.

Use spaces around ` | ` to separate a description. `x|y` stays in the formula. Test a spelling, then select **Apply** to save.

<details>
<summary>Convert templates numbered from $0</summary>

In **Add template**, select **Convert from $0**, paste the template body and check the preview. For example, `\frac{$0}{$1}$2` becomes `\frac{$1}{$2}$0`. Only an empty field at the end with the highest number becomes the exit.

The converter handles numeric fields only. Split repeated numbers, nested fields and choice lists into separate fields first. Native templates still edit repeated numbers independently.

</details>

<details>
<summary>Multiline snippets for display math</summary>

Paste a complete environment, or put `"""` on the opening and closing lines to preserve a custom body verbatim. These rules only expand inside `$$…$$`.

```text
\steps = \begin{aligned}
  $1 &= $2 \\
  $3 &= $4
\end{aligned}$0

\pair = """
P($1 | $2)
= \frac{$3}{$4}$0
"""
```

</details>

<details>
<summary>Expand a custom derivative snippet</summary>

<p align="center">
  <img src="./assets/custom.gif" width="760" alt="Expand a custom derivative snippet" />
</p>

</details>

## Feedback and support

Found a bug or have an idea for PrismTeX? [Open an issue](https://github.com/QXiaoLingShang/prism-tex/issues). A short LaTeX example is always welcome.

A [star on GitHub](https://github.com/QXiaoLingShang/prism-tex) ⭐ helps other Obsidian users find PrismTeX.

---

[Developer guide](./docs/en/architecture.md) · [MIT](./LICENSE)
