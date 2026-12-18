# k8owl learnings

レビューのやり取りから蓄積された、このリポジトリ固有の方針メモ。

- 2026-12-18 (#20): CODEOWNERS は、マージ画面に「検査を決めるファイルに触れている」と出す目印として使う。bypass が日常化しないよう、対象は CI の定義（`.github/`）と検査コマンド（`package.json` の scripts など）に絞る方針。pnpm-workspace.yaml などの設定ファイルを追加するよう求めない。
