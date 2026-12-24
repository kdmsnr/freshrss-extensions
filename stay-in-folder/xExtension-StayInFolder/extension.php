<?php

declare(strict_types=1);

final class StayInFolderExtension extends Minz_Extension {
	public function init(): void {
		parent::init();
		Minz_View::appendScript($this->getFileUrl('stay-in-folder.js'));
	}
}
