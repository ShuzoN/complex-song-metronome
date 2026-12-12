# 変拍子メトロノーム — Android アプリ

リポジトリ直下の `index.html`（と `fonts/`）を、アプリ内の WebView でそのまま表示するアプリです。
ページの写しはコミットせず、ビルドのたびに `app/build/generated/webassets/www/` へコピーします。

## Web 版（main）との違い

| | Web 版（main） | Android 版（android-main） |
| --- | --- | --- |
| YouTube 同時再生・全体レック・動画位置（cue） | あり | **なし**（YAML の `video` / `cue` / `repCues` は保持して書き戻すだけ） |
| ◁◁ 5秒戻す／▷▷ 5秒送る（動画用） | あり | **なし** |
| ドラム入力・ドラムの再生 | あり | **なし**（YAML の `drums` / `swing` は保持して書き戻すだけ） |
| フォント | Google Fonts から読み込み | `fonts/` に同梱（OFL / Apache 2.0。ライセンスは `fonts/licenses/`） |
| 外部への通信 | フォント・YouTube・ドラム音源 | **一切なし**（INTERNET 権限なし。同梱していないものへの読み込みは 403 で遮断） |
| 保存・読み込み | ブラウザのダウンロード／ファイル選択 | Android 標準のファイル選択画面（ストレージ アクセス フレームワーク） |
| 練習モード | 全画面 API | アプリが全画面（システムバーを隠す）＋横向きに切り替える |
| 再生中 | — | 画面を消さない。アプリが裏に回ったら再生を止め、下書きを退避する |
| 戻るボタン | — | ダイアログ → 練習モードの順に閉じ、何も無ければアプリを閉じる |

イヤホン遅延（earphone delay）は、動画が無いため「拍の表示（ドット）を、聞こえる音に合わせる」ためだけに効きます。

### ページとアプリのやり取り

ページの `AndroidBridge`（index.html）と `MainActivity` が、WebMessageListener（`window.AndroidApp`）で JSON メッセージをやり取りします。
受け付けるのは `https://appassets.androidplatform.net` のメインフレームからのメッセージだけです。

| 向き | type | 内容 |
| --- | --- | --- |
| ページ → アプリ | `ready` | 起動時。アプリはこの返事の口で back / pause を送る |
| ページ → アプリ | `saveFile` | `{id, name, text}`。保存ダイアログを開いて書き込む |
| ページ → アプリ | `practice` | `{open}`。全画面・横向きの切り替え |
| ページ → アプリ | `keepScreenOn` | `{on}`。再生中は画面を消さない |
| ページ → アプリ | `backDone` | `{id, handled}`。戻るをページが処理したか |
| アプリ → ページ | `result` | `{id, ok, cancelled, name}`。保存の結果 |
| アプリ → ページ | `back` | `{id}`。戻るボタン |
| アプリ → ページ | `pause` | アプリが裏に回った |

この連携のページ側は `e2e/android-bridge.spec.js` で、`window.AndroidApp` を模したものを置いて確かめています。

## ビルド

必要なもの：JDK 17 以上、Android SDK（platform 36・build-tools 36）。Android Studio で `android/` を開いてもビルドできます。

```sh
cd android
echo "sdk.dir=$HOME/Android/Sdk" > local.properties   # Android Studio を使わないとき
./gradlew assembleDebug        # → app/build/outputs/apk/debug/app-debug.apk（実機に入れて確認する用）
./gradlew lintDebug            # lint
./gradlew bundleRelease        # → app/build/outputs/bundle/release/app-release.aab（Play に出す形式）
```

- `applicationId` は `io.github.shuzon.complexmetronome`。**Play に一度でも出すと変えられない**ので、変えるなら最初のアップロード前に `app/build.gradle.kts` の `namespace` / `applicationId` とパッケージ名をそろえて変更する。
- `minSdk 26`（Android 8.0）／`targetSdk 36`（Android 16）。Play の要件（新規アプリは API 36 以上、2026年8月31日〜）を満たす。翌年の要件（例年8月末に1つ上がる）に合わせて更新する。
- バージョンを上げるときは `versionCode`（毎回 +1）と `versionName` を変える。
- CI（`.github/workflows/test.yml` の `android` ジョブ）が push / PR ごとに lint・デバッグ APK・署名なしの AAB を作り、デバッグ APK を成果物として残す。

### リリース署名

署名鍵はリポジトリに入れません。アップロード鍵を作り、`android/keystore.properties`（.gitignore 済み）に置くと `bundleRelease` が署名します。

```sh
keytool -genkeypair -v -keystore ~/keys/upload-keystore.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

```properties
# android/keystore.properties
storeFile=/home/you/keys/upload-keystore.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Play App Signing（Play Console の既定）を使えば、アプリの署名鍵は Google が保管し、上の鍵はアップロード用になります。鍵とパスワードはなくさないよう別に保管してください。

## 公開前の確認（実機）

このブランチの作業環境では Android エミュレータを動かせなかったため、**実機での確認はまだ行っていません**。最初に次を確かめてください。

1. 起動してページが表示される（フォントが同梱のものになっている）。
   - 真っ白／`ERR_CACHE_MISS` などで表示されない場合は、INTERNET 権限なしでは同梱ページの配信が止められている可能性があります。
     そのときは `AndroidManifest.xml` に `<uses-permission android:name="android.permission.INTERNET" />` を足してください
     （`setBlockNetworkLoads(true)` と 403 の遮断があるので、足しても外部とは通信しません。データセーフティの回答も変わりません）。
2. 全体再生・グループ再生・区間再生でクリックが鳴る。再生中に画面が消えない。
3. 「保存」で保存ダイアログが開き、`○○.metronome.yml` の名前で保存できる。「読込」でそのファイルを開ける。
4. 練習モードで全画面・横向きになり、✕ または戻るボタンで元に戻る。
5. 戻るボタン：ダイアログ（speed / earphone delay）→ 練習モード → アプリ終了の順に閉じる。
6. 再生中にホームへ戻ると再生が止まり、アプリを開き直すと曲・編集内容が残っている。
7. Web 版で保存した YAML（動画・ドラムつき）を読み込んで保存し直しても、`video` / `drums` などが消えない。

## Google Play Console に入れる内容

### ストアの掲載情報（案）

- アプリ名：変拍子メトロノーム
- 簡単な説明（80文字以内）：変拍子・複合拍子・連符を、曲の構成ごと組んで通しで練習できるメトロノーム
- 詳しい説明（案）：
  > 7/8 と 8/8 を交互に4回、サビ前は 4/4 を1回…といった曲の構成を、そのままの形で組んで通し再生できるメトロノームです。
  > ・複数の拍子を並べて「リズムグループ」にし、くり返し回数を指定
  > ・区間（Aメロ・Bメロなど）ごとに並べ替え・区間再生・無限再生
  > ・拍ごとのアクセント／ミュート、1拍の分割（2〜9連符）と連符内のアクセント位置
  > ・グループごとのBPM、だんだん速く／遅く（到達BPM）
  > ・曲の先頭のカウント、練習用の再生速度（50〜150％）
  > ・横画面の練習モード
  > ・曲をファイル（YAML）に保存・読み込み
  > 広告なし・アカウント不要・インターネット接続なしで動きます。
- アプリのアイコン（512×512）：`store/icon-512.png`
  （元画像は `store/icon-source.jpg`。ランチャー用は `app/src/main/res/mipmap-*/ic_launcher_foreground.png` で、元画像のクリーム色のパネルを角丸の内側で切り出し、円形マスクでも拍子記号が欠けない大きさに縮めたもの。テーマアイコン（モノクロ）は `drawable/ic_launcher_monochrome.xml` のメトロノーム線画）
- フィーチャー グラフィック（1024×500）：`store/feature-graphic-1024x500.png`
- スクリーンショット：実機で撮る（スマホ 2 枚以上。メイン画面・グループを開いた画面・練習モード など）
- カテゴリ：音楽＆オーディオ
- プライバシーポリシーの URL：`https://github.com/ShuzoN/complex-song-metronome/blob/android-main/PRIVACY.md`
  （GitHub Pages などに置いた URL でもよい）

### アプリのコンテンツ

- **データセーフティ**：「データを収集しない」「データを共有しない」。
  （通信をしないため、収集・共有の対象がない。端末内だけの保存は「収集」に当たらない）
- **広告**：含まない
- **アプリのアクセス権**：制限なし（ログイン不要）
- **コンテンツのレーティング**：カテゴリ「ユーティリティ、生産性、コミュニケーション、その他」で、暴力・性的表現・ユーザー間のやり取り・位置情報の共有・購入などはすべて「いいえ」
- **ターゲット ユーザー**：13歳以上（子ども向けにすると「ファミリー」ポリシーの追加要件がかかるため、子どもを対象にしない）
- **ニュースアプリ／健康アプリ／金融機能など**：該当しない

### 有料にする場合

- 有料アプリにするなら、Play Console の「お支払いプロファイル」（販売者アカウント）の設定が必要。アプリ内課金を使わなければ、コードの変更は不要。
- 一度「無料」で公開したアプリは、あとから有料に変えられない。有料で出すなら最初から有料にする。

### 新しい個人デベロッパー アカウントの場合

- 本番公開の前に、クローズド テスト（12 人以上のテスターが 14 日以上参加）が必要。
- 本人確認（身分証明書）と、連絡先の確認が必要。

## Web 版の変更を取り込むとき

`index.html` は Android 版で YouTube・ドラムの部分を大きく削っているため、`main` をそのままマージすると削った箇所で衝突します。
取り込むときは `main` の変更ごとに、Android 版に関係する部分（拍子・区間・再生・練習モード・保存など）だけを移してください。
取り込んだあとは `pnpm test` と `./gradlew lintDebug assembleDebug` を通します。`tests/android-scope.test.cjs` が、
YouTube・ドラム・外部への読み込みが紛れ込んでいないかを確かめます。
