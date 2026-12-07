/**
 * The entry a page-based host uses: leave a placeholder where the Markdown pipeline meets a ```rich-table fence, then
 * call `mountEmbeds` in the page. What a host still brings is what only it can: the pipeline's hook, its Markdown engine,
 * and the values of the theme variables (themeVariables.ts).
 */
export { EMBED_CLASS, EMBED_SOURCE_ATTR, EMBED_INDEX_ATTR, encodeSource, decodeSource, placeholderHtml, findEmbeds, richTableFence } from './placeholder';
export type { FoundEmbed, FenceOptions } from './placeholder';
export { createDefaultHost, createScope } from './defaultHost';
export type { DefaultHostOptions, EndableScope } from './defaultHost';
export { installDomExtensions } from './domExtensions';
export { mountEmbed, mountEmbeds } from './mount';
// What a host that bundles the package installs before it draws: how a block's YAML is read, and the language of the
// interface. The renderer holds the slots these set, so they have to come from here and not from another copy of them.
export { setYamlAdapter } from '../yamlAdapter';
export type { YamlAdapter } from '../yamlAdapter';
export { setLanguageSource } from '../i18n';
export type { MountOptions, Mounted } from './mount';
export { watchEmbeds } from './watch';
export type { WatchOptions, Watcher } from './watch';
