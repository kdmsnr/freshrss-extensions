<?php

declare(strict_types=1);

final class FreshExtension_LibreTranslate_Controller extends FreshRSS_ActionController {
	public function translateAction(): void {
		if (!FreshRSS_Auth::hasAccess()) {
			$this->respond(403, ['error' => 'FreshRSSにログインしてください。']);
		}
		if (!Minz_Request::isPost()) {
			header('Allow: POST');
			$this->respond(405, ['error' => 'POSTが必要です。']);
		}
		if (!FreshRSS_Auth::isCsrfOk()) {
			$this->respond(403, ['error' => 'ページを再読み込みしてください。']);
		}
		$texts = [];
		foreach (['article_title', 'article_text'] as $field) {
			if (array_key_exists($field, $_POST)) {
				$text = $_POST[$field];
				if (!is_string($text) || trim($text) === '' || preg_match('//u', $text) !== 1) {
					$this->respond(400, ['error' => '翻訳対象のテキストを読み取れませんでした。']);
				}
				$texts[] = $text;
			}
		}
		if ($texts === []) {
			$this->respond(400, ['error' => '翻訳するテキストがありません。']);
		}
		if (array_sum(array_map('strlen', $texts)) > 48000) {
			$this->respond(413, ['error' => '翻訳するテキストが長すぎます（上限48KB）。']);
		}
		if (session_status() === PHP_SESSION_ACTIVE) {
			session_write_close();
		}
		if (!function_exists('curl_init')) {
			$this->respond(500, ['error' => 'FreshRSSのPHPでcURLが有効になっていません。']);
		}
		$extension = Minz_ExtensionManager::findExtension('LibreTranslate');
		if (!$extension instanceof LibreTranslateExtension) {
			$this->respond(500, ['error' => '翻訳の設定を読み込めませんでした。']);
		}
		$preferences = $extension->preferences();
		$batch = count($texts) > 1;
		$encoded = json_encode([
			'q' => $batch ? $texts : $texts[0],
			'source' => $preferences['source'], 'target' => $preferences['target'], 'format' => 'text',
		]);
		$curl = curl_init($extension->translateUrl());
		if ($encoded === false || $curl === false) {
			$this->respond(500, ['error' => '翻訳リクエストを作成できませんでした。']);
		}
		curl_setopt_array($curl, [
			CURLOPT_POST => true,
			CURLOPT_POSTFIELDS => $encoded,
			CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_CONNECTTIMEOUT => 4,
			CURLOPT_TIMEOUT => 90,
			CURLOPT_PROXY => '',
			CURLOPT_FOLLOWLOCATION => false,
		]);
		$body = curl_exec($curl);
		$errno = curl_errno($curl);
		$status = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
		if ($errno === CURLE_OPERATION_TIMEDOUT) {
			$this->respond(504, ['error' => '翻訳が時間切れになりました。']);
		}
		if (!is_string($body) || $status !== 200) {
			$this->respond(502, ['error' => 'LibreTranslateに接続できないか、翻訳に失敗しました。']);
		}
		$decoded = json_decode($body, true);
		$result = is_array($decoded) ? ($decoded['translatedText'] ?? null) : null;
		$translations = $batch ? $result : [$result];
		if (!is_array($translations) || !array_is_list($translations) || count($translations) !== count($texts)) {
			$this->respond(502, ['error' => 'LibreTranslateから訳文が返りませんでした。']);
		}
		foreach ($translations as $translation) {
			if (!is_string($translation) || trim($translation) === '') {
				$this->respond(502, ['error' => 'LibreTranslateから訳文が返りませんでした。']);
			}
		}
		$this->respond(200, $batch ? ['translations' => $translations] : ['translation' => $translations[0]]);
	}

	private function respond(int $status, array $payload): never {
		$this->view->_layout(null);
		http_response_code($status);
		header('Content-Type: application/json; charset=UTF-8');
		header('Cache-Control: no-store');
		echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
		exit;
	}
}
