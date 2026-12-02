# CLAUDE.md

このファイルは Claude Code がこのリポジトリで作業するときのガイドです。

## プロジェクト概要

**HabitFlow** — 習慣トラッカーの Web アプリ（日本語 UI、iPhone のホーム画面での利用を想定）。

- 構成は `index.html` 1 ファイルのみ（HTML / CSS / JavaScript をすべて内包）
- ビルド工程・パッケージ管理なし。ブラウザで `index.html` を開けば動く
- グラフ描画に Chart.js（CDN: `cdn.jsdelivr.net/npm/chart.js`）を使用
- データはブラウザの `localStorage` に保存
  - `hf_v30`: 習慣データの配列
  - `hf_reminder`: リマインダー設定 `{ enabled, time }`
  - キー名や保存形式を変えると既存ユーザーのデータが読めなくなるため、変更する場合は移行処理を入れること

## 開発のしかた

- 動作確認: `python3 -m http.server 8000` を実行して http://localhost:8000 を開く
- スマホ幅（例: 390px）での表示崩れがないか必ず確認する
- 既存のデザイン（白黒基調、CSS 変数 `--primary` など）に合わせる

## Git / GitHub の運用

- デフォルトブランチは `main`
- 変更は作業ブランチで行い、Pull Request 経由で `main` に取り込む
- コミットメッセージは変更内容がわかるように書く（日本語可）

## 文章を書くとき

- 日本語の文章（説明文、README、ユーザーへの返事など）を書くときは、スキル `.claude/skills/stop-ai-slop-jp` に従い、AIっぽい表現を避ける
- 出典: https://github.com/iKora128/stop-ai-slop-jp （MIT License, commit e09d327）
