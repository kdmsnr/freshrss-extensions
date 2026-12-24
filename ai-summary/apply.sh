#!/bin/sh
set -eu

case "${1:-}" in
	--check) check_only=yes; shift ;;
	*) check_only=no ;;
esac
container=${1:-freshrss}
if [ "$#" -gt 1 ] || [ "${container#-}" != "$container" ]; then
	echo "Usage: $0 [--check] [container]" >&2
	exit 2
fi
target=/var/www/FreshRSS/extensions/xExtension-AiSummary/Controllers/AiSummaryController.php
patch_file=$(cd "$(dirname "$0")" && pwd)/ai-summary.patch
work=$(mktemp -d /tmp/ai-summary.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
cd "$work"
file=Controllers/AiSummaryController.php
mkdir Controllers
docker exec -u 0 "$container" cat "$target" > original.php
cp original.php "$file"
if git apply --reverse --check "$patch_file" 2>/dev/null; then
	echo "AI Summary は適用済みです。"
	exit 0
fi

# The 50,000-character limit may already have been applied by hand.
sed 's/private const MAX_CONTENT_LENGTH = 50000;/private const MAX_CONTENT_LENGTH = 12000;/' original.php > "$file"
if ! git apply "$patch_file"; then
	echo "パッチと現在の AI Summary に差異があります。コンテナ内のファイルを確認してください。" >&2
	exit 1
fi
docker exec -i -u 0 "$container" php -l < "$file"
if [ "$check_only" = yes ]; then
	echo "AI Summary に適用できます。"
	exit 0
fi

# Replace the file atomically, preserving its owner and mode.
original=$(sha256sum original.php)
patched=$(sha256sum "$file")
docker exec -i -u 0 "$container" sh -eu -c '
	target=$1
	expected=$2
	patched=$3
	temp=$(mktemp "$target.XXXXXX")
	trap '\''rm -f "$temp"'\'' EXIT
	cp -p "$target" "$temp"
	cat > "$temp"
	received=$(sha256sum "$temp")
	if [ "${received%% *}" != "$patched" ]; then
		echo "変更後のファイルを転送できませんでした。" >&2
		exit 1
	fi
	current=$(sha256sum "$target")
	if [ "${current%% *}" != "$expected" ]; then
		echo "適用中に元のファイルが変更されました。再実行してください。" >&2
		exit 1
	fi
	mv "$temp" "$target"
' sh "$target" "${original%% *}" "${patched%% *}" < "$file"
echo "AI Summary にパッチを適用しました。"
