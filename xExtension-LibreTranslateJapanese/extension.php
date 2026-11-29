<?php

declare(strict_types=1);

final class LibreTranslateJapaneseExtension extends Minz_Extension {
	public function init(): void {
		parent::init();
		$this->registerController('LibreTranslateJapanese');
		$this->registerHook('js_vars', [$this, 'addJsVars']);
		Minz_View::appendScript($this->getFileUrl('translate-ja.js'));
		Minz_View::appendStyle($this->getFileUrl('translate-ja.css'));
	}

	public function addJsVars(array $vars): array {
		if (FreshRSS_Auth::hasAccess()) {
			$vars['libretranslateJapanese'] = [
				'csrf' => FreshRSS_Auth::csrfToken(),
				'endpoint' => '?c=LibreTranslateJapanese&a=translate',
			];
		}
		return $vars;
	}
}
