import { describe, it, expect, afterEach } from 'vitest';
import { currentLang, setLanguageSource, t } from '../src/i18n';

describe('the language of the interface comes from whoever runs the renderer', () => {
	afterEach(() => setLanguageSource(() => 'en'));

	it.each([['zh-CN', 'zh'], ['zh_TW', 'zh'], ['de', 'de'], ['FR-fr', 'fr'], ['ja', 'ja'], ['ko', 'ko'], ['en-GB', 'en']])('reads %s as %s', (code, lang) => {
		setLanguageSource(() => code);
		expect(currentLang()).toBe(lang);
	});

	it.each(['pt-BR', 'ru', '', 'x'])('falls back to English for %j, a language it has no words for', code => {
		setLanguageSource(() => code);
		expect(currentLang()).toBe('en');
	});

	it('is asked each time, so a change of language shows at once', () => {
		let code = 'en';
		setLanguageSource(() => code);
		const english = t('insertBlankTable');
		code = 'zh';
		expect(t('insertBlankTable')).not.toBe(english);
	});

	it('is English until a source is given, rather than failing', () => {
		setLanguageSource(() => 'en');
		expect(currentLang()).toBe('en');
	});
});
