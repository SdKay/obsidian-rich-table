import './yaml';
import { setLanguageSource } from '../../../src/i18n';
import * as embed from '../../../src/embed';

// The page's language, as `<html lang>` says it; a language without a dictionary falls back to English.
setLanguageSource(() => document.documentElement.lang || navigator.language || 'en');
(window as unknown as { RichTable: unknown }).RichTable = embed;
