<?php

declare(strict_types=1);

final class LibreTranslateExtension extends Minz_Extension {
	public const DEFAULT_TRANSLATE_URL = 'http://libretranslate:5000/translate';
	public const PARTS = ['title' => 'タイトルのみ', 'body' => '本文のみ', 'both' => 'タイトルと本文'];
	private const DEFAULT_PREFERENCES = ['part' => 'title', 'source' => 'auto', 'target' => 'ja'];

	public function init(): void {
		parent::init();
		$this->registerController('LibreTranslate');
		$this->registerHook('js_vars', [$this, 'addJsVars']);
		Minz_View::appendScript($this->getFileUrl('translate.js'));
		Minz_View::appendStyle($this->getFileUrl('translate.css'));
	}

	public function addJsVars(array $vars): array {
		if (FreshRSS_Auth::hasAccess()) {
			$preferences = $this->preferences();
			$vars['libretranslate'] = [
				'csrf' => FreshRSS_Auth::csrfToken(),
				'endpoint' => '?c=LibreTranslate&a=translate',
				'part' => $preferences['part'],
				'target' => $preferences['target'],
				'shortcut' => FreshRSS_Context::userConf()->shortcuts['libretranslate_japanese'] ?? '',
			];
		}
		return $vars;
	}

	public function translateUrl(): string {
		return $this->getSystemConfigurationString('translate_url') ?? self::DEFAULT_TRANSLATE_URL;
	}

	public function preferences(): array {
		return ($this->getUserConfigurationArray('translation') ?? []) + self::DEFAULT_PREFERENCES;
	}

	private function fetchLanguageRows(): array {
		if (!function_exists('curl_init')) {
			return [];
		}
		// LibreTranslate serves /languages alongside /translate, including under a proxy prefix.
		$url = $this->translateUrl();
		$url = rtrim(substr($url, 0, strcspn($url, '?#')), '/');
		$base = parse_url($url, PHP_URL_PATH) ? substr($url, 0, strrpos($url, '/')) : $url;
		$curl = curl_init($base . '/languages');
		if ($curl === false) {
			return [];
		}
		curl_setopt_array($curl, [
			CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 3, CURLOPT_PROXY => '', CURLOPT_FOLLOWLOCATION => false,
		]);
		$body = curl_exec($curl);
		$rows = is_string($body) && curl_getinfo($curl, CURLINFO_RESPONSE_CODE) === 200 ? json_decode($body, true) : null;
		return is_array($rows) ? $rows : [];
	}

	public function languageChoices(): array {
		$sources = [];
		$targets = [];
		$pairs = [];
		$isLanguageCode = static fn($code): bool => is_string($code) && $code !== 'auto' && preg_match('/^[a-z][a-z0-9-]*$/iD', $code) === 1;
		foreach ($this->fetchLanguageRows() as $row) {
			if (!$isLanguageCode($row['code'] ?? null) || !is_string($row['name'] ?? null) || !is_array($row['targets'] ?? null)) {
				continue;
			}
			$source = $row['code'];
			$sources[$source] = $row['name'];
			$pairs[$source] = array_values(array_filter($row['targets'], $isLanguageCode));
			foreach ($pairs[$source] as $target) {
				$targets[$target] = $target;
			}
		}
		$targets = array_replace($targets, array_intersect_key($sources, $targets));
		$sources = array_intersect_key($sources, array_filter($pairs));
		asort($sources, SORT_NATURAL | SORT_FLAG_CASE);
		asort($targets, SORT_NATURAL | SORT_FLAG_CASE);
		return ['sources' => ['auto' => '自動判定（auto）'] + $sources, 'targets' => $targets, 'pairs' => $pairs];
	}

	public function handleConfigureAction(): void {
		parent::handleConfigureAction();
		if (!Minz_Request::isPost()) {
			return;
		}
		if (!FreshRSS_Auth::hasAccess() || !FreshRSS_Auth::isCsrfOk()) {
			Minz_Error::error(403);
			return;
		}
		$back = ['c' => 'extension', 'a' => 'configure', 'params' => ['e' => urlencode($this->getName())]];
		if (array_key_exists('translate_url', $_POST)) {
			if (!FreshRSS_Auth::hasAccess('admin')) {
				Minz_Error::error(403);
				return;
			}
			$this->saveUrl($back);
			return;
		}
		$current = $this->preferences();
		$part = $_POST['part'] ?? null;
		$source = $_POST['source'] ?? $current['source'];
		$target = $_POST['target'] ?? null;
		if (!is_string($part) || !isset(self::PARTS[$part]) || !is_string($source) || !is_string($target)) {
			Minz_Request::bad('翻訳対象、翻訳元、翻訳先を選んでください。', $back);
			return;
		}
		if ($source !== $current['source'] || $target !== $current['target']) {
			$choices = $this->languageChoices();
			$supported = $source === 'auto'
				? isset($choices['targets'][$target]) || ($choices['targets'] === [] && $target === $current['target'])
				: in_array($target, $choices['pairs'][$source] ?? [], true);
			if (!$supported) {
				Minz_Request::bad('接続先で利用できる翻訳元と翻訳先の組み合わせを選んでください。', $back);
				return;
			}
		}
		$this->setUserConfigurationValue('translation', ['part' => $part, 'source' => $source, 'target' => $target]);
		Minz_Request::good('翻訳の設定を保存しました。', $back);
	}

	private function saveUrl(array $back): void {
		$url = $_POST['translate_url'] ?? null;
		$url = is_string($url) ? trim($url) : null;
		if ($url === null || ($url !== '' && (filter_var($url, FILTER_VALIDATE_URL) === false ||
				!in_array(strtolower((string)parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true)))) {
			Minz_Request::bad('翻訳APIのURLを http:// または https:// で始まる形式で入力してください。', $back);
			return;
		}
		$this->setSystemConfigurationValue('translate_url', $url === '' ? null : $url);
		Minz_Request::good('翻訳APIのURLを保存しました。', $back);
	}
}
