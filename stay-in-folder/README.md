# Stay in Folder

FreshRSS でフォルダ（カテゴリ）を開くと、`j` で読み進めたときは最後の記事で、`k` で戻ったときは最初の記事で止まります。

フィードを個別に開いた場合は、同じフォルダ内の前後のフィードに移動できます。非表示のフィードは飛ばします。

記事の自動読み込みを無効にしている場合は、一覧の末尾で「記事を追加で読み込む」を押すと、続きを `j` で読み進められます。

フォルダをまたいで次のフィードに進むには `Shift+j`、前のフィードに戻るには `Shift+k` を押します。`Alt+j` と `Alt+k` も従来どおり使えます。「メイン」や「お気に入り」での操作、`j` や `k` を別の操作に割り当てた場合の動作は変わりません。

## インストール

Docker で FreshRSS を動かしている場合は、サーバー上でリポジトリのルートから次のコマンドを実行します。

```sh
make -C stay-in-folder install
```

コピー先は `freshrss:/var/www/FreshRSS/extensions/` です。コンテナ名が異なる場合は、たとえば `make -C stay-in-folder install DEST=reader:/var/www/FreshRSS/extensions/` と指定します。

FreshRSS を直接インストールしている場合は、`xExtension-StayInFolder` フォルダを FreshRSS の `extensions/` にコピーします。

FreshRSS の **設定 → 機能拡張** で **Stay in Folder** を有効にし、記事一覧を再読み込みします。

## 動作確認

[tests/browser.html](tests/browser.html) をブラウザで開くと、テスト用の記事一覧でキー操作を確認できます。すべてのテストに合格すると末尾に `OK` と表示されます。
