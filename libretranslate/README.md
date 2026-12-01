# FreshRSS LibreTranslate

LibreTranslateで記事のタイトルや本文を翻訳するFreshRSSの機能拡張です。

## インストール

FreshRSSサーバーから接続できるLibreTranslateと、FreshRSSのPHPで有効なcURL拡張が必要です。

1. DockerでFreshRSSを動かしている場合は、クローンしたリポジトリのルートから次を実行します。

   ```sh
   cd libretranslate
   make install
   ```

   `make install` は `sudo docker cp` で、拡張を `freshrss` コンテナの `/var/www/FreshRSS/extensions/` にコピーします。別のコンテナやディレクトリに入れる場合は、たとえば `make install DEST=reader:/var/www/FreshRSS/extensions/` のようにコピー先を指定します。

   FreshRSSを直接インストールしている場合は、`libretranslate/xExtension-LibreTranslate` フォルダーをFreshRSSの `extensions/` ディレクトリにコピーします。

2. FreshRSSの **設定 → 機能拡張** で **LibreTranslate** を有効にします。
3. 管理者として拡張機能の設定を開き、「翻訳APIのURL」に接続先のURLを `/translate` まで入力して保存します。既定値は `http://libretranslate:5000/translate` です。この設定は全ユーザーに適用されます。

## 使い方

FreshRSSの記事一覧で日付の横にある「翻訳」を押すと、選んだ記事をLibreTranslateで翻訳できます。初期設定では、記事を閉じたままタイトルを日本語に切り替えられます。「原題に戻す」を押すと元のタイトルに戻り、もう一度「翻訳」を押すと前回の訳が表示されます。閲覧表示では、各記事の見出しにボタンが表示されます。

## 翻訳対象と言語

**設定 → 機能拡張 → LibreTranslate** の設定を開き、次の項目を選んで「翻訳の設定を保存」を押します。設定はユーザーごとに保存されます。

| 項目 | 選択肢 | 初期設定 |
| --- | --- | --- |
| 翻訳対象 | タイトルのみ、本文のみ、タイトルと本文 | タイトルのみ |
| 翻訳元の言語 | 自動判定（auto）、または接続先の対応言語 | 自動判定（auto） |
| 翻訳先の言語 | 接続先の対応言語 | 日本語 |

複数の言語の記事を読む場合は「自動判定（auto）」を選びます。たとえば英語の記事だけを訳す場合は、翻訳元に英語を選ぶと、LibreTranslateは原文を英語として翻訳します。

本文を選ぶと、記事を開いたときに本文の位置に訳文が表示されます。「原文に戻す」を押すと、リンクや画像を含む元の本文が表示されます。

## 翻訳のショートカット

**設定 → ショートカット → 記事のアクション**で「記事を翻訳」に未使用のキー（例：`y`）を入力して保存します。記事一覧で記事を選び、そのキーを押すと、設定した翻訳対象が訳文に切り替わります。もう一度押すと原文に戻ります。初期設定は空欄です。割り当てを解除するには、欄を空にして保存します。

## 動作確認

リポジトリのルートで次を実行します。

```sh
cd libretranslate
node --check xExtension-LibreTranslate/static/translate.js
node --test tests/ui.test.cjs
```

`tests/browser.html` はモック応答を使うブラウザ用の確認ページです。1回に翻訳できるテキストの上限は、タイトルと本文を合わせてUTF-8で48KBです。
