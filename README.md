# FreshRSS LibreTranslate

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

## 配布ファイルの作成

リポジトリのルートで次を実行すると、`dist/xExtension-LibreTranslate.tar.gz` ができます。

```sh
mkdir -p dist
COPYFILE_DISABLE=1 tar --exclude='.DS_Store' --exclude='._*' -czf dist/xExtension-LibreTranslate.tar.gz xExtension-LibreTranslate
```

## ラズパイへの導入（既存の2コンテナを使用）

この手順は、公式DockerイメージのFreshRSS（コンテナ名 `freshrss`）と、英日モデルで翻訳できるLibreTranslate（コンテナ名 `libretranslate`）が稼働済みの場合を想定します。Tailscale Serve・nginxの設定は変更しません。

旧版の **LibreTranslate Japanese** を使っている場合は、更新前に翻訳APIのURLと言語・翻訳対象の設定を控え、旧版を無効にしてください。新版の **LibreTranslate** を有効にしたら、控えた設定を入力します。

1. `dist/xExtension-LibreTranslate.tar.gz` をラズパイに転送し、転送先のディレクトリで展開します。

   ```sh
   tar -xzf xExtension-LibreTranslate.tar.gz
   ```
2. ラズパイで次を実行します。すでにつないである場合は該当する `docker network connect` を飛ばしてください。

   ```sh
   sudo docker network inspect freshrss-translation >/dev/null 2>&1 ||
     sudo docker network create freshrss-translation
   sudo docker network connect freshrss-translation libretranslate
   sudo docker network connect freshrss-translation freshrss
   sudo docker cp ./xExtension-LibreTranslate freshrss:/var/www/FreshRSS/extensions/
   sudo docker exec freshrss php -l /var/www/FreshRSS/extensions/xExtension-LibreTranslate/extension.php
   sudo docker exec freshrss php -l /var/www/FreshRSS/extensions/xExtension-LibreTranslate/Controllers/LibreTranslateController.php
   ```

3. **設定 → 機能拡張**で **LibreTranslate** を有効にします。以前の **Translate Google** は不要なら無効にします。
4. LibreTranslateのホスト名やポートが異なる場合は、管理者で **LibreTranslate** の設定を開き、「翻訳APIのURL」にFreshRSSコンテナから接続できるURLを `/translate` まで入力して保存します。この設定は全ユーザーに適用されます。空欄で保存すると既定値の `http://libretranslate:5000/translate` に戻ります。
5. 記事一覧で日付の横にある「翻訳」を押し、その記事のタイトルが日本語に切り替わることを確認します。

ブラウザは既存のHTTPSでFreshRSSへ接続し、FreshRSSのPHPが設定したURLに翻訳対象のテキストを送ります。上記のDocker構成ではLibreTranslateのポートをホストに公開する必要はありません。

`docker cp` で入れた拡張や手動で接続したネットワークはコンテナを作り直すと引き継がれない場合があります。常用するなら、既存のCompose設定で拡張のマウントと共有ネットワークを管理してください。設定に追加する際は既存のネットワーク接続も残します。

### 切り分け

次のコマンドで、FreshRSSコンテナからLibreTranslateの対応言語を取得できます。接続先を変更した場合は、コマンドのURLも同じホストとポートの `/languages` に変更してください。

```sh
sudo docker exec freshrss php -r '$c=curl_init("http://libretranslate:5000/languages"); curl_setopt($c, CURLOPT_TIMEOUT, 5); if (curl_exec($c) === false) { fwrite(STDERR, curl_error($c).PHP_EOL); exit(1); }'
```

## 動作確認

```sh
node --check xExtension-LibreTranslate/static/translate.js
node --test tests/ui.test.cjs
```

`tests/browser.html` はモック応答を使うブラウザ用の確認ページです。1回に翻訳できるテキストの上限は、タイトルと本文を合わせてUTF-8で48KBです。
