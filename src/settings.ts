import { App, PluginSettingTab, Setting, setIcon } from 'obsidian';
import type BetterTablePlugin from './main';
import type { ChoiceType } from '@sdkxyx/rich-table-core/internal';
import { CTRL_COL_BUTTONS_BY_SCENARIO, ctrlColButtonIcon, type CtrlColButtonId, type CtrlColScenario } from '@sdkxyx/rich-table-render/internal';
import { t, pick, ctrlColButtonLabel, ctrlColScenarioLabel } from '@sdkxyx/rich-table-render/internal';
import { ChangelogModal } from './changelogModal';
import { BUILTIN_THEMES } from '@sdkxyx/rich-table-render/internal';
import { CELL_PADDING_Y_RANGE, DEFAULT_CELL_PADDING_Y } from './cellPadding';

export interface BetterTableSettings {
	customChoices: ChoiceType[];
	/**
	 * When false (default), all interactive behaviour (hover strips, click-to-edit,
	 * double-click panels, choice dropdowns) is disabled in Obsidian's reading view.
	 * Live preview / source mode is never affected by this setting.
	 */
	allowReadingViewEdit: boolean;
	/**
	 * When true, a single click on a cell enters edit mode *immediately* (no 200ms
	 * wait), and the style panel moves to Ctrl/Cmd+click (instead of double-click).
	 * Removes the per-cell 200ms single-vs-double-click disambiguation delay, which
	 * is the biggest contributor to sluggishness during rapid consecutive editing.
	 * When false (default), the classic behaviour is kept: single click enters edit
	 * after a 200ms delay, double click opens the style panel.
	 */
	singleClickEdit: boolean;
	/** Theme id given to tables created from a blank grid or converted from a
	 *  Markdown table; '' means no theme. Built-in templates keep their own look. */
	defaultTheme: string;
	/** Experimental: edit plain text cells in Obsidian's own Markdown editor, so
	 *  `[[`, `==`, `#` and `/` completions are the real ones. Relies on internal,
	 *  non-public Obsidian APIs; falls back to the built-in editor if unavailable. */
	nativeCellEditor: boolean;
	/** Register Rich Table's read-only view for `.xlsx` files. Read once at load. */
	ownXlsxFiles: boolean;
	/** Space in px between a cell's text and its top and bottom border. */
	cellPaddingY: number;
	/** An ordered list in a cell counts on from the number its first item is written with, and a line break while editing continues the numbering. */
	listStartAnyNumber: boolean;
	/** Per-scenario left-toolbar button visibility (see CtrlColButtonId/
	 *  CTRL_COL_BUTTONS_BY_SCENARIO above) — each array lists the ids HIDDEN
	 *  in that scenario; absent/empty means every button for that scenario
	 *  shows, the pre-existing (and still default) behaviour. The lock button
	 *  itself is includable here like any other — a user can hide it too, at
	 *  the cost of needing to hand-edit `locked: false` in the block's own
	 *  YAML to unlock a table with no button left to do it. */
	ctrlColHiddenButtons: Record<CtrlColScenario, CtrlColButtonId[]>;
	/** Last plugin version this install has shown the changelog modal for —
	 *  absent on a brand-new install, which shows nothing (there's no "update"
	 *  to summarize yet), just records the current version as the baseline. */
	lastSeenVersion?: string;
}

export const DEFAULT_SETTINGS: BetterTableSettings = {
	customChoices: [],
	allowReadingViewEdit: false,
	singleClickEdit: false,
	defaultTheme: 'grid',
	nativeCellEditor: false,
	ownXlsxFiles: true,
	cellPaddingY: DEFAULT_CELL_PADDING_Y,
	listStartAnyNumber: false,
	ctrlColHiddenButtons: { locked: [], unlocked: [], xlsxRef: [] },
};

export class BetterTableSettingTab extends PluginSettingTab {
	plugin: BetterTablePlugin;

	constructor(app: App, plugin: BetterTablePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName(t('settingChangelogName'))
			.setDesc(t('settingChangelogDesc'))
			.addButton(btn =>
				btn.setButtonText(t('settingChangelogButton')).onClick(() => new ChangelogModal(this.app).open()),
			);

		new Setting(containerEl)
			.setName(t('settingAllowReadingViewEditName'))
			.setDesc(t('settingAllowReadingViewEditDesc'))
			.addToggle(toggle =>
				toggle
					.setValue(this.plugin.settings.allowReadingViewEdit)
					.onChange(async (value) => {
						this.plugin.settings.allowReadingViewEdit = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingSingleClickEditName'))
			.setDesc(t('settingSingleClickEditDesc'))
			.addToggle(toggle =>
				toggle
					.setValue(this.plugin.settings.singleClickEdit)
					.onChange(async (value) => {
						this.plugin.settings.singleClickEdit = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingDefaultThemeName'))
			.setDesc(t('settingDefaultThemeDesc'))
			.addDropdown(dropdown => {
				dropdown.addOption('', t('themeDefault'));
				for (const theme of BUILTIN_THEMES) dropdown.addOption(theme.id, pick(theme.labels));
				dropdown
					.setValue(this.plugin.settings.defaultTheme)
					.onChange(async (value) => {
						this.plugin.settings.defaultTheme = value;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName(t('settingNativeEditorName'))
			.setDesc(t('settingNativeEditorDesc'))
			.addToggle(toggle =>
				toggle
					.setValue(this.plugin.settings.nativeCellEditor)
					.onChange(async (value) => {
						this.plugin.settings.nativeCellEditor = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingCellPaddingName'))
			.setDesc(t('settingCellPaddingDesc'))
			.addSlider(slider =>
				slider
					.setLimits(CELL_PADDING_Y_RANGE.min, CELL_PADDING_Y_RANGE.max, 1)
					.setValue(this.plugin.settings.cellPaddingY)
					.onChange(async (value) => {
						this.plugin.settings.cellPaddingY = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingListStartName'))
			.setDesc(t('settingListStartDesc'))
			.addToggle(toggle =>
				toggle
					.setValue(this.plugin.settings.listStartAnyNumber)
					.onChange(async (value) => {
						this.plugin.settings.listStartAnyNumber = value;
						await this.plugin.saveSettings();
					}),
			);

		const ownXlsx = new Setting(containerEl)
			.setName(t('settingOwnXlsxName'))
			.setDesc(t('settingOwnXlsxDesc'));
		const ownXlsxNote = ownXlsx.descEl.createDiv({ cls: 'mod-warning' });
		const showOwnXlsxNote = (): void => {
			const p = this.plugin;
			const text = p.settings.ownXlsxFiles && p.xlsxViewRefused ? t('settingOwnXlsxRefused')
				: !p.settings.ownXlsxFiles && p.xlsxViewNeedsReload ? t('settingOwnXlsxNeedsReload') : '';
			ownXlsxNote.setText(text);
			ownXlsxNote.toggle(text !== '');
		};
		ownXlsx.addToggle(toggle =>
			toggle
				.setValue(this.plugin.settings.ownXlsxFiles)
				.onChange(async (value) => {
					this.plugin.settings.ownXlsxFiles = value;
					await this.plugin.saveSettings();
					showOwnXlsxNote();
				}),
		);
		showOwnXlsxNote();

		// ── Left-toolbar button visibility, per scenario ─────────────────────
		// A dense chip grid (icon + label + checkbox per button, several per row)
		// instead of one full-width Setting row per button — with up to 12
		// buttons in the "unlocked" group alone, one-per-line burned a full
		// screen's worth of scroll for what's fundamentally a small set of
		// on/off switches. The icon is the same one the real ctrlCol button
		// uses (model.ts's ctrlColButtonIcon) so the row is recognizable at a
		// glance instead of by label text alone.
		new Setting(containerEl).setName(t('settingCtrlColHeading')).setHeading().setDesc(t('settingCtrlColDesc'));

		const scenarios: CtrlColScenario[] = ['locked', 'unlocked', 'xlsxRef'];
		for (const scenario of scenarios) {
			new Setting(containerEl).setName(ctrlColScenarioLabel(scenario)).setHeading();
			const grid = containerEl.createDiv({ cls: 'bt-ctrlcol-grid' });
			for (const id of CTRL_COL_BUTTONS_BY_SCENARIO[scenario]) {
				// A plain checkbox <label>, not a full Setting/ToggleComponent —
				// the latter's own row styling (built for one full-width Setting
				// per line) fights the dense chip layout this section wants;
				// same "raw checkbox input" pattern renderPanel.ts's cell-style
				// panel already uses for its own compact on/off rows.
				const chip = grid.createEl('label', { cls: 'bt-ctrlcol-chip' });
				const iconEl = chip.createSpan({ cls: 'bt-ctrlcol-chip-icon' });
				setIcon(iconEl, ctrlColButtonIcon(id, scenario));
				chip.createSpan({ cls: 'bt-ctrlcol-chip-label', text: ctrlColButtonLabel(id) });
				const checkbox = chip.createEl('input', { attr: { type: 'checkbox' }, cls: 'bt-ctrlcol-chip-toggle' });
				checkbox.checked = !this.plugin.settings.ctrlColHiddenButtons[scenario].includes(id);
				checkbox.addEventListener('change', () => {
					const hidden = this.plugin.settings.ctrlColHiddenButtons[scenario];
					this.plugin.settings.ctrlColHiddenButtons[scenario] = checkbox.checked
						? hidden.filter((x: CtrlColButtonId) => x !== id)
						: [...hidden, id];
					void this.plugin.saveSettings();
				});
			}
		}

		// ── Built-in types (informational) ───────────────────────────────────
		new Setting(containerEl).setName(t('settingBuiltinTypes')).setHeading();

		const builtinInfo = containerEl.createDiv({ cls: 'bt-builtin-info' });

		// Special types (non-choice)
		const dateRow = builtinInfo.createDiv({ cls: 'bt-builtin-row' });
		dateRow.createSpan({ cls: 'bt-builtin-id', text: 'date' });
		dateRow.createSpan({ cls: 'bt-builtin-pills', text: t('settingDatePickerDesc') });

		// Choice types
		const builtin = this.plugin.choiceRegistry.getAllTypes()
			.filter(t => this.plugin.choiceRegistry.getBuiltinIds().has(t.id));

		for (const type of builtin) {
			const row = builtinInfo.createDiv({ cls: 'bt-builtin-row' });
			row.createSpan({ cls: 'bt-builtin-id', text: type.id });
			const pills = row.createSpan({ cls: 'bt-builtin-pills' });
			for (const opt of type.options) {
				const pill = pills.createSpan({ cls: 'bt-choice bt-builtin-pill', text: opt.label ?? opt.value });
				if (opt.color) pill.setCssProps({ '--bt-choice-bg': opt.color });
			}
		}

		// ── Custom types ──────────────────────────────────────────────────────
		new Setting(containerEl).setName(t('settingCustomTypes')).setHeading();

		const listEl = containerEl.createDiv({ cls: 'bt-custom-types-list' });
		this.renderList(listEl);
	}

	private renderList(listEl: HTMLElement): void {
		listEl.empty();

		for (let i = 0; i < this.plugin.settings.customChoices.length; i++) {
			this.renderType(listEl, i);
		}

		new Setting(listEl).addButton(btn =>
			btn.setButtonText(t('settingAddType')).setCta().onClick(async () => {
				this.plugin.settings.customChoices.push({
					id: `type-${this.plugin.settings.customChoices.length + 1}`,
					options: [{ value: 'option-1', label: t('settingDefaultOptionLabel'), color: '#a0c4ff' }],
				});
				await this.plugin.saveSettings();
				this.renderList(listEl);
			}),
		);
	}

	private renderType(listEl: HTMLElement, typeIdx: number): void {
		const type = this.plugin.settings.customChoices[typeIdx];
		if (!type) return;

		const typeEl = listEl.createDiv({ cls: 'bt-type-block' });

		// Type ID row
		new Setting(typeEl)
			.setName(t('settingTypeId'))
			.addText(text =>
				text
					.setValue(type.id)
					.setPlaceholder(t('settingTypeIdPlaceholder'))
					.onChange(async (v) => {
						type.id = v;
						await this.plugin.saveSettings();
					}),
			)
			.addExtraButton(btn =>
				btn
					.setIcon('trash')
					.setTooltip(t('settingDeleteType'))
					.onClick(async () => {
						this.plugin.settings.customChoices.splice(typeIdx, 1);
						await this.plugin.saveSettings();
						this.renderList(listEl);
					}),
			);

		// Options header
		typeEl.createEl('p', {
			cls: 'bt-options-header',
			text: t('settingOptionsHeader'),
		});

		// Options list
		const optionsEl = typeEl.createDiv({ cls: 'bt-options-list' });
		for (let i = 0; i < type.options.length; i++) {
			this.renderOption(optionsEl, type, typeIdx, i);
		}

		// Add option button
		new Setting(typeEl).addButton(btn =>
			btn.setButtonText(t('settingAddOption')).onClick(async () => {
				type.options.push({ value: '', label: '', color: '#e0e0e0' });
				await this.plugin.saveSettings();
				// Append only the new option row (no full re-render — keeps focus)
				this.renderOption(optionsEl, type, typeIdx, type.options.length - 1);
			}),
		);

		// Divider
		listEl.createEl('hr', { cls: 'bt-type-divider' });
	}

	private renderOption(
		optionsEl: HTMLElement,
		type: ChoiceType,
		typeIdx: number,
		optIdx: number,
	): void {
		const opt = type.options[optIdx];
		if (!opt) return;

		const row = optionsEl.createDiv({ cls: 'bt-option-row' });

		// Value
		const valueInput = row.createEl('input', {
			attr: { type: 'text', placeholder: t('settingOptionValuePlaceholder'), value: opt.value },
			cls: 'bt-opt-text',
		});
		valueInput.addEventListener('change', () => {
			const o = this.plugin.settings.customChoices[typeIdx]?.options[optIdx];
			if (o) o.value = valueInput.value;
			void this.plugin.saveSettings();
		});

		// Label
		const labelInput = row.createEl('input', {
			attr: { type: 'text', placeholder: t('settingOptionLabelPlaceholder'), value: opt.label ?? '' },
			cls: 'bt-opt-text',
		});
		labelInput.addEventListener('change', () => {
			const o = this.plugin.settings.customChoices[typeIdx]?.options[optIdx];
			if (o) o.label = labelInput.value;
			void this.plugin.saveSettings();
		});

		// Color swatch + native picker
		const colorWrap = row.createDiv({ cls: 'bt-opt-color-wrap' });
		const colorInput = colorWrap.createEl('input', {
			attr: { type: 'color', value: hexFromColor(opt.color) },
			cls: 'bt-opt-color',
		});
		colorInput.addEventListener('change', () => {
			const o = this.plugin.settings.customChoices[typeIdx]?.options[optIdx];
			if (o) o.color = colorInput.value;
			void this.plugin.saveSettings();
		});

		// Delete option
		const del = row.createEl('button', { cls: 'bt-opt-delete', attr: { 'aria-label': t('settingDeleteOption') } });
		del.setText('×');
		del.addEventListener('click', () => {
			this.plugin.settings.customChoices[typeIdx]?.options.splice(optIdx, 1);
			void this.plugin.saveSettings();
			row.remove();
		});
	}
}

/** Converts any CSS color string to a #rrggbb hex for <input type=color>. Falls back to #808080. */
function hexFromColor(color: string | undefined): string {
	if (!color) return '#808080';
	// Already hex
	if (/^#[0-9a-f]{6}$/i.test(color)) return color;
	// Simple rgba → approximate hex (strip alpha, round)
	const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
	if (m) {
		const r = parseInt(m[1] ?? '128').toString(16).padStart(2, '0');
		const g = parseInt(m[2] ?? '128').toString(16).padStart(2, '0');
		const b = parseInt(m[3] ?? '128').toString(16).padStart(2, '0');
		return `#${r}${g}${b}`;
	}
	return '#808080';
}
