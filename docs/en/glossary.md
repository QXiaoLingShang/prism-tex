# PrismTeX glossary

[简体中文](../glossary.md) · [Architecture](architecture.md)

| Term | Meaning |
| --- | --- |
| Active formula | The formula containing the caret or the entire selection. It may still be open while typing. |
| Live preview | The typeset result of the active formula as it changes. |
| Suggestion | A command, environment or snippet in the completion list. |
| Detail pane | Shows the selected suggestion’s syntax, preview and any applicable short codes or aliases. |
| Suggestion preview | A typeset example in the detail pane. It may show just one command in the active formula. |
| Ghost text | The suggested suffix after the caret. It becomes part of the note on acceptance. |
| Short code | An abbreviation expanded with `Tab`, such as `ff` for a fraction. |
| Snippet template | An insertion rule with placeholders and an optional final position, such as `\frac{$1}{$2}$0`. |
| Snippet | Editable text inserted from a template. A numerator can contain another snippet, such as a square root. |
| Placeholder | A position to fill or replace, such as the numerator or denominator. |
| Placeholder marker | A visual cue for an empty placeholder. Hiding markers preserves navigation. |
| Placeholder navigation | Movement through placeholders in template order. Nested snippets have their own order. |
| Final cursor position | The caret position after completing a snippet, written as `$0` in the template. |
| Cell | A position within a matrix, array or alignment environment. A cell may already contain text. |
