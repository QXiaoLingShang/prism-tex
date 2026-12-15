# PrismTeX 提交约定

## 每次提交

- 对照暂存区改动，在同一提交中同步更新 [CHANGELOG.md](./CHANGELOG.md) 的 `## [Unreleased]` 和 [CHANGELOG_CN.md](./CHANGELOG_CN.md) 的 `## [未发布]`。日常提交不预填版本号或日期。
- 按 Keep a Changelog 分类，保持双语条目含义、分类和顺序一致。简述实际影响，同一事项更新原条目，避免重复罗列提交记录。
- 提交前用 `git diff --cached` 核对两份日志与本次改动。分批提交时只记录当前批次，不提前写入后续改动。

## 发布

- 在两个未发布标题下方插入 `## [X.Y.Z] - YYYY-MM-DD`，将本次条目归入新版本，保留空的未发布区。
- 同步更新文末的比较链接。未发布区比较最新标签与 `HEAD`，新版本比较上一标签与新标签。
- 版本号同步后运行 `node release-notes.mjs X.Y.Z`，确认生成的双语正文只包含本次发布的内容。
