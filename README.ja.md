# アドリア海の翼

[中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

![アドリア海の翼](public/images/adriatic-launcher-poster.jpg)

[Intel Mac 版をダウンロード · 0.45.3](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Surf-Preview-0.45.3-macOS-x86_64.dmg) · [映像をダウンロード · 1080p / 1:44](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Adriatic-On-Golden-Wings-1080p.mp4) · [更新内容とチェックサム](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/tag/v0.45.3)

水上機で、陽光あふれるアドリア海風の島々を巡るシングルプレイヤーゲーム。

[オンライン体験](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site) · [紹介ページ](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site/about.html?lang=ja)

公開デモ：登録・ログイン不要です。


## フライトギャラリー

![夜明けのレッドウィング](docs/screenshots/v0453/dawn.jpg) | ![サンゴ諸島](docs/screenshots/v0453/coral.jpg)
:---: | :---:
![風車の町](docs/screenshots/v0453/windmills.jpg) | ![ガーデンホテルでの横転](docs/screenshots/v0453/hotel.jpg)
![浅瀬を飛ぶ M.5](docs/screenshots/v0453/m5.jpg) | ![灯台島で離水する MC.72](docs/screenshots/v0453/lighthouse.jpg)

![夕日に向かって](docs/screenshots/v0453/sunset.jpg)

## ゲーム内容

- 灯台島、庭園ホテル、旧軍港を含む7つの目的地。
- 空中画報では4つの航路で2枚ずつ撮影します。Pで撮影モードに入り、Cで構図を整え、Enterで保存します。1枚目の保存後は2か所目から再開できます。
- 自由飛行中はMで航図を開き、最大5つの経由地を設定できます。
- レッドウィング1号、M5、Macchi MC.72。異なる操縦感を楽しめます。
- 全島を巡るリング飛行チャレンジ、島の依頼、曲技飛行、写真撮影。
- Supermarine S.6、Gloster VI、Macchi MC.72 の3機で競走。レース格納庫で練習・標準・エキスパートを選び、5つのメインゲートを通過して区間タイムを確認できます。
- 35分の昼夜サイクル、4つの天候、立体的な雲、動く波。

## ローカルで起動

Node.js 22.12 以降が必要です。ハードウェアアクセラレーションを有効にした Chrome を推奨します。

```sh
npm ci
npm run dev
```

表示されたアドレスを開いてください。検証とビルド：

```sh
npm test
npm run build
npm run preview
```

静的ファイルの出力先は `dist/`。紹介ページは `about.html` です。

## 操作

W / S ピッチ、A / D 旋回、Q / E ヨー、Shift / Ctrl スロットル。
C 視点、M 海図、F 係留、J 手冊、P 撮影、L 着水ガイド、Esc 一時停止、H 全操作ガイド。
レッドウィング1号と MC.72：スペース + A / D でロール。MC.72：X ループ、Z インメルマン。I でピッチ操作を反転。

進行状況はブラウザーに保存されます。性能はゲーム向けの調整で、記念レースは実際の歴史的大会の再現ではありません。

Three.js · TypeScript · Vite · Blender

[アセット出典](docs/ASSET_MANIFEST.md) · [参考資料](docs/RACE_REFERENCES.md)
