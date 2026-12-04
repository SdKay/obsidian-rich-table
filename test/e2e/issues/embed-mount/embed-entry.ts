// What a page loads: the embed layer, with the YAML adapter a host must install. No alias for 'obsidian' anywhere,
// so a closure that reached it would fail to bundle.
import * as yaml from 'js-yaml';
import { setYamlAdapter } from '../../../../src/yamlAdapter';
import { setLanguageSource } from '../../../../src/i18n';
import * as embed from '../../../../src/embed';

setYamlAdapter({ parse: s => yaml.load(s, { schema: yaml.CORE_SCHEMA }), stringify: v => yaml.dump(v) });
setLanguageSource(() => 'en');
(window as unknown as { RT: unknown }).RT = embed;
