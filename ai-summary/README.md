# AI Summary の更新後にパッチを当てる

[AI Summary](https://github.com/deimosfr/xExtension-AiSummary) の「要約」を押したとき、RSS 本文の長さにかかわらず、リンク先から元記事の取得を試みます。リンクがない場合や本文を取得できなかった場合は、RSS の本文を使います。要約に使う本文はどちらも先頭から最大 50,000 文字です。

OpenAI の Chat Completions API に送る直前に `max_tokens` を取り除き、`max_completion_tokens` を `8192` に設定します。推論に使うトークンもこの上限に含まれます。`gpt-6.2-sol` などの GPT-6 系 Sol と `gpt-5-nano`、およびすでに `reasoning_effort` を指定している場合は、推論量を `medium` に設定します。

要約の長さや書式は、FreshRSS の「設定 → 機能拡張 → AI Summary」でカスタムプロンプトに指定します。たとえば「日本語で 800〜2,000 字を目安に要約してください。見出しと箇条書きを使い、表や Markdown のテーブル記法は使わないでください」と入力します。

## Docker での適用

ラズパイに [apply.sh](apply.sh) と [ai-summary.patch](ai-summary.patch) を同じディレクトリに置きます。ホスト側で Git と Docker、コンテナ内で PHP を使います。リポジトリのルートから次の順に実行してください。

```sh
sudo sh ai-summary/apply.sh --check
sudo sh ai-summary/apply.sh
```

`--check` では一時コピーにパッチを当て、コンテナの PHP で構文を検査します。通常の実行では検査後にコンテナ内の `/var/www/FreshRSS/extensions/xExtension-AiSummary/Controllers/AiSummaryController.php` を差し替えます。コンテナ名の既定値は `freshrss` です。別の名前の場合は `sudo sh ai-summary/apply.sh --check reader` のように末尾に指定します。

適用後に FreshRSS のページを再読み込みし、RSS に 200 文字以上の抜粋がある記事で「要約」を押します。元記事にだけ載っている内容が要約に含まれるか確認してください。

## 更新処理に組み込む場合

AI Summary を更新した後、または FreshRSS コンテナを作り直して拡張を配置し直した後に、ホストから同じスクリプトを実行します。たとえば、上の 2 ファイルを `/opt/ai-summary/` に置いた場合、root の更新スクリプトからは `sh /opt/ai-summary/apply.sh` と呼び出せます。

適用済みなら成功として終了します。拡張が見つからない場合や更新で差分が合わなくなった場合は、対象ファイルを変更せずエラーで終了します。更新ログでエラーを確認し、新しい版の処理に合わせて差分を見直してください。

パッチの作成元は [AI Summary の 98a2a9c](https://github.com/deimosfr/xExtension-AiSummary/blob/98a2a9c2a4aea2b1a1328efb8df3925153d90eca/Controllers/AiSummaryController.php) です。以前に `callOpenAI()` で `max_tokens` を `max_completion_tokens` に変更していても、そのまま適用できます。
