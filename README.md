# fluida

えのぐをのせて、へらでのばして、ひっかいて描くウェブアプリ。

ひと筆ごとの操作を記録し、その記録から WebGPU で絵を描き起こす。
取り消しは記録から描き直すので、何回でも戻せる。

## 使い方

- **のせる** — なぞった場所にえのぐがのる
- **へら** — えのぐの上からなぞると、へらで運んでのばせる
- **ひっかき** — 細い線をひっかける。線の色は、えのぐばこのいちばん暗い色と明るい色のうち、下の色から目立つほう

どの道具も、おおきさを小・中・大から選べる。

えのぐばこはアクリルポーリングの定番配色からキュレーションした 8 種
（うみ・もり・つきよ・ゆうやけ・そら・さくら・すみれ・つち）+ 自由に色を決められる「じぶんいろ」。
どの色を選んでも調和するので、配色に迷わない。

仕上がりは 2048×2048 の PNG として保存できる。

## 開発

```sh
pnpm install
pnpm dev        # 開発サーバー
pnpm test       # ユニットテスト (vitest)
pnpm typecheck  # 型チェック
pnpm check      # lint + format (vp check) + CSS Modules の検査 (better-css-modules)
pnpm build      # プロダクションビルド
```

ツールチェーンは [vite-plus](https://voidzero.dev) (`vp`) + pnpm。
UI は [@k8ordo/ui](https://ordo.k8o.me) を使い、スタイルは CSS Modules で @k8ordo/ui のトークンを読む。
WebGPU が必要（iOS 26 以降の Safari、Chrome など）。
