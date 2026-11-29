# FreshRSS LibreTranslate Japanese

FreshRSSで英語記事を開いて「翻訳」を押すと、記事本文の下に日本語訳を表示するユーザー拡張です。もう一度押すと訳を隠します。同じページで表示し直す場合は再翻訳しません。翻訳するのはFreshRSSに表示されている本文だけで、元サイトは取りに行きません。

## ラズパイへの導入（既存の2コンテナを使用）

この手順は、公式DockerイメージのFreshRSS（コンテナ名 `freshrss`）と、英日モデルで翻訳できるLibreTranslate（コンテナ名 `libretranslate`）が稼働済みの場合を想定します。Tailscale Serve・nginxの設定は変更しません。

1. このリポジトリの `xExtension-LibreTranslateJapanese` フォルダをラズパイに転送し、その親フォルダに移動します。
2. ラズパイで次を実行します。すでにつないである場合は該当する `docker network connect` を飛ばしてください。

   ```sh
   sudo docker network inspect freshrss-translation >/dev/null 2>&1 ||
     sudo docker network create freshrss-translation
   sudo docker network connect freshrss-translation libretranslate
   sudo docker network connect freshrss-translation freshrss
   sudo docker cp ./xExtension-LibreTranslateJapanese freshrss:/var/www/FreshRSS/extensions/
   sudo docker exec freshrss php -l /var/www/FreshRSS/extensions/xExtension-LibreTranslateJapanese/extension.php
   sudo docker exec freshrss php -l /var/www/FreshRSS/extensions/xExtension-LibreTranslateJapanese/Controllers/LibreTranslateJapaneseController.php
   ```

3. **設定 → 機能拡張**で **LibreTranslate Japanese** を有効にします。以前の **Translate Google** は不要なら無効にします。
4. 記事を開き、「翻訳」を押して本文の下に訳文が出ることを確認します。

ブラウザは既存のHTTPSでFreshRSSへ接続し、FreshRSSのPHPがDocker内の `http://libretranslate:5000/translate` を呼びます。外部翻訳API・APIキー・追加のポート公開は不要です。以前のテスト用に割り当てた `127.0.0.1:15000` はこの拡張では使いません。

`docker cp` で入れた拡張や手動で接続したネットワークはコンテナを作り直すと引き継がれない場合があります。常用するなら、既存のCompose設定で拡張のマウントと共有ネットワークを管理してください。設定に追加する際は既存のネットワーク接続も残します。

### 切り分け

FreshRSSコンテナからLibreTranslateに届くかの確認:

```sh
sudo docker exec freshrss php -r '$c=curl_init("http://libretranslate:5000/languages"); curl_setopt($c, CURLOPT_TIMEOUT, 5); if (curl_exec($c) === false) { fwrite(STDERR, curl_error($c).PHP_EOL); exit(1); }'
```

## 動作確認

```sh
node --check xExtension-LibreTranslateJapanese/static/translate-ja.js
node --test tests/ui.test.cjs
```

`tests/browser.html` はモック応答を使うブラウザ用の確認ページ。実際のFreshRSS上での表示はブラウザで確認してください。現版は英語→日本語のみ、本文の上限はUTF-8で48KBです。
