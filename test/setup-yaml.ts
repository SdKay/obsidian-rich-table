import { parseYaml, stringifyYaml } from 'obsidian';
import { setYamlAdapter } from '../../rich-table/packages/core/src/yamlAdapter';

setYamlAdapter({ parse: parseYaml, stringify: stringifyYaml });
