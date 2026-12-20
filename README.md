<h1 align="center">
  <img src="./assets/icon.svg" width="100" height="100" alt="" /><br />
  PrismTeX
</h1>

<p align="center">
  <strong>A VS Code-style LaTeX autocomplete plugin for Obsidian Desktop.</strong><br />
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

> [!IMPORTANT]
> **[Command hotkeys](#command-hotkeys) are unassigned by default.** Search for `PrismTeX` in Obsidian’s **Settings → Hotkeys**. Reassign any keys previously set inside the plugin.
>
> Automatic suggestions, short codes and `Tab` navigation work out of the box.

<p align="center">
  <img src="./assets/prism-tex.gif" width="880" alt="In Obsidian, type \fra and select \dfrac. Three Tab presses insert the fraction, move to the denominator and exit the fraction." />
</p>

## Features

- **[Command completion](#formula-editor-keys)** — Preview LaTeX commands and environments before insertion.
- **[Formula structure](#formula-structure)** — Highlight matching pairs, complete environment names and locate missing or mismatched closing tags.
- **Live preview** — The current inline formula stays visible as you type, move the cursor or select text. Enable floating previews for display math under **Settings → PrismTeX → Live preview**.
- **[Short codes](#quick-input)** — Expand `ff` with `Tab` and nest a square root with `sq`.
- **[Matrix editing](#matrices-and-multiline-equations)** — Choose dimensions, navigate cells and insert rows or columns.
- **[Custom rules](#custom-snippets)** — Preview multiline templates and bind short codes to built-in or custom commands.

## Installation

Open **Settings → Community plugins → Browse**, search for [PrismTeX](https://community.obsidian.md/plugins/prism-tex), then select **Install** and **Enable**.

<details>
<summary>Manual installation and source builds</summary>

Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/QXiaoLingShang/prism-tex/releases/latest) or build from source.

```sh
pnpm install --frozen-lockfile
pnpm run build
```

Copy the three files to `<vault>/.obsidian/plugins/prism-tex/`.
Reload Obsidian and enable **PrismTeX** in **Settings → Community plugins**.

</details>

## Formula editor keys

Inside `$…$` or `$$…$$`, type `\fra` and select `\dfrac` with `↓`. Press `Tab` to insert the fraction, again to reach the denominator and once more to exit.

| Keys | Action |
| --- | --- |
| `\` | Start a command to trigger automatic suggestions |
| `↑` / `↓` | Preview the previous or next suggestion |
| `Tab` or `Enter` | Accept the selected suggestion |
| `Tab` / `Shift+Tab` | Move to the next or previous placeholder |
| `Ctrl+I` (`Cmd+I` on macOS) | Toggle details while suggestions are open. Otherwise, toggle italics. |
| `Esc` | Dismiss suggestions or exit snippet navigation |

Under **Settings → PrismTeX → Suggestions**, configure `Tab` and `Enter` confirmation independently. Enable **Keep the current formula visible** to reduce overlap between suggestions and the preview.

## Formula structure

- **Matching pairs** — Move the caret next to a delimiter such as `\left(` or inside a `\begin{…}` or `\end{…}` tag to highlight both ends.
- **Environment completion** — Inside a `pmatrix` nested in `aligned`, type `\end{p` and press `Tab` to insert `\end{pmatrix}`. PrismTeX skips environments that already have a closing tag.
- **Error hints** — Keep the caret inside a closed formula and pause typing. Hover over the wavy underline to see what needs fixing.

| Formula | Checks |
| --- | --- |
| Inline and display math | Extra `}`, stray `\end`, mismatched or incorrectly nested environments |
| Display math (`$$…$$`) | Also checks for missing `}` and `\end{…}` across lines |

PrismTeX marks one issue at a time. For example, if `\end{aligned}` is missing, the underline appears on `\begin{aligned}`. Type `\end{` where the environment should end and press `Tab`.

To hide underlines while keeping pair highlighting and completion, turn off **Settings → PrismTeX → General → Highlight formula errors**.

## Command hotkeys

Search for `PrismTeX` in the command palette to run commands without assigning keys. Available actions depend on the cursor position. The demos use these **optional Windows bindings**.

| Command | Suggested hotkey |
| --- | --- |
| Toggle suggestions for this formula | `Ctrl+Shift+J` |
| Toggle popups for this formula | `Ctrl+Shift+O` |
| Resume matrix navigation | `Ctrl+Shift+L` |
| Insert matrix row below | `Alt+Shift+↓` |
| Insert matrix column to the right | `Alt+Shift+→` |
| Exit matrix or environment | `Alt+Shift+Enter` |

The command palette also offers **Toggle automatic suggestions** and **Toggle inline math live preview** outside formulas.

> [!WARNING]
> `Ctrl+Space` can switch input methods. If you use it for manual suggestions, choose another combination in **Settings → Hotkeys** to avoid a conflict.

<details>
<summary>Assign Ctrl+Shift+J to manual suggestions in Obsidian</summary>

<p align="center">
  <img src="./assets/keys.gif" width="760" alt="Assign Ctrl+Shift+J to manual suggestions in Obsidian" />
</p>

</details>

<details>
<summary>Hide and restore the preview, then toggle suggestion details</summary>

Hiding popups affects only the current formula. Moving outside it restores the usual behavior.

<p align="center">
  <img src="./assets/popups.gif" width="760" alt="Hide and restore the preview, then toggle suggestion details" />
</p>

</details>

## Quick input

A dotted underline marks text that `Tab` can expand. Type `ff` and press `Tab` to insert a fraction. In the numerator, type `sq` and press `Tab` to nest a square root.

Full names like `sin` and `Gamma` also expand directly. During navigation, `Tab` preserves full names and advances to the next field. Type `\sin` there to use the suggestion list.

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

In `$$…$$`, type `\bmat` to browse common sizes. Complete `\bmat2x3` or press `Tab` after `bmat2x3` to insert two rows and three columns. Use `x` or `*` between dimensions, up to 1,024 cells.

<p align="center">
  <img src="./assets/sizes.gif" width="760" alt="Complete \bmat2x3 and fill six cells with Tab" />
</p>

| Input | Result |
| --- | --- |
| `\bmat2x3`, `\pmat3` | 2×3 bracketed matrix, 3×3 parenthesized matrix |
| `\mat4x1`, `\eye3` | Four-element column vector, 3×3 identity matrix |
| `\cases3`, `\align4` | Three cases, four aligned equations |
| `\array2x3` | 2×3 array with centered columns |

- **Navigate** with `Tab` and `Shift+Tab` after inserting a matrix, row or column. Right-click a cell and choose **Resume matrix navigation** to continue in an existing matrix.
- **Format source** with the suggestion list closed. Press `Esc` to end navigation. `Enter` inserts a line break and `Tab` indents when no expansion matches.
- **Insert a column** in a rectangular matrix or an array with `l`, `c` or `r` columns.

<details>
<summary>Expand a 2 × 2 matrix to 3 × 3 by inserting a row and a column</summary>

<p align="center">
  <img src="./assets/edit.gif" width="760" alt="Expand a 2 × 2 matrix to 3 × 3 by inserting a row and a column" />
</p>

</details>

<details>
<summary>Resume navigation in an existing matrix, fill empty cells and press Esc to finish</summary>

<p align="center">
  <img src="./assets/resume.gif" width="760" alt="Resume navigation in an existing matrix, fill empty cells and press Esc to finish" />
</p>

</details>

<details>
<summary>Jump from a nested fraction to a matrix cell with the mouse</summary>

<p align="center">
  <img src="./assets/pointer.gif" width="760" alt="Jump from a nested fraction to a matrix cell with the mouse" />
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

## Custom snippets

Open **Settings → PrismTeX → Edit rules**. Under **Commands**, write a rule or choose **Add template** to enter the name and body separately. Hover over **?** or focus it with Tab to see examples.

```text
\dv = \frac{d $1}{d $2}$0 | Derivative
```

In **Short codes**, enter `dd = dv`. Check the preview and click **Apply**. In a formula, type `dd` and press `Tab`. Enter `y`, press `Tab`, then enter `x` to write the derivative.

<details>
<summary>Define a derivative template and bind it to dd</summary>

<p align="center">
  <img src="./assets/rules.gif" width="760" alt="Define a derivative template and bind it to dd" />
</p>

</details>

<details>
<summary>Expand dd and fill in the derivative with Tab</summary>

<p align="center">
  <img src="./assets/custom.gif" width="760" alt="Expand dd and fill in the derivative with Tab" />
</p>

</details>

<details>
<summary>Placeholders and short code rules</summary>

`$1` and `$2` mark Tab stops. `${1:\frac{a}{b}}` selects a default value. `$0` sets the exit position.

Under **Short codes**, bind a short code to an existing command, one per line. Select a line to preview the result.

| Rule | Effect |
| --- | --- |
| `qq = frac` | Add `qq` alongside `ff` and `fr` |
| `ff = dfrac` | Rebind only `ff` to a display fraction |
| `导数 = dv` | Expand the custom derivative above with a Chinese short code |
| `dv = -` | Disable direct expansion of `dv` and keep `\dv` in the menu |

Use the target ID on the right. When names overlap, `frac` targets the original definition and `custom:frac` targets a separate personal variant. Single letters expand only when explicitly bound.

Use spaces around ` | ` to separate a description. `x|y` stays in the formula.

</details>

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

## Feedback and support

Found a bug or have an idea for PrismTeX? [Open an issue](https://github.com/QXiaoLingShang/prism-tex/issues). A short LaTeX example is always welcome.

A [star on GitHub](https://github.com/QXiaoLingShang/prism-tex) ⭐ helps other Obsidian users find PrismTeX.

---

[Developer guide](./docs/en/architecture.md) · [MIT](./LICENSE)
