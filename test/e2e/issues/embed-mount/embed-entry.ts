// What a page loads: the embed layer, with the YAML adapter a host must install. No alias for 'obsidian' anywhere,
// so a closure that reached it would fail to bundle.
import * as yaml from 'js-yaml';
import { setYamlAdapter } from '../../../../../rich-table/packages/core/src/yamlAdapter';
import { setLanguageSource } from '../../../../../rich-table/packages/render/src/i18n';
import * as embed from '../../../../../rich-table/packages/render/src/embed';

setYamlAdapter({ parse: s => yaml.load(s, { schema: yaml.CORE_SCHEMA }), stringify: v => yaml.dump(v) });
setLanguageSource(() => 'en');
(window as unknown as { RT: unknown }).RT = embed;
