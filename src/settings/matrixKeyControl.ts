import { requireApiVersion, type Setting } from "obsidian";
import type { SettingsMessages } from "../i18n/messages";
import { MATRIX_DEFAULTS, bindingConflict, displayChord, matrixChord, type MatrixKey } from "./matrixShortcuts";
import type { PrismTexSettings } from "./settings";

export function renderMatrixKey(
	setting: Setting,
	key: MatrixKey,
	settings: PrismTexSettings,
	s: SettingsMessages,
	save: (value: string) => Promise<boolean>,
): void {
	setting.settingEl.addClass("prismtex-matrix-key");
	const label = () => displayChord(settings[key]) || s.keyUnset;
	setting.addButton(button => {
		const el = button.buttonEl;
		let recording = false;
		const stop = () => {
			recording = false;
			button.setButtonText(label());
			el.removeClass("is-recording");
			setting.setDesc("");
		};
		const assign = (value: string) => {
			stop();
			const conflict = bindingConflict(settings, key, value);
			if (conflict) {
				setting.setDesc(s.keyConflict.replace("{action}", s[conflict]));
				return;
			}
			el.disabled = true;
			void save(value).finally(() => {
				el.disabled = false;
				if (!recording) button.setButtonText(label());
			});
		};
		button.setButtonText(label()).onClick(() => {
			if (recording) {
				stop();
				return;
			}
			recording = true;
			el.focus();
			button.setButtonText(s.keyRecord);
			el.addClass("is-recording");
			setting.setDesc(s.keyInvalid);
		});
		el.addEventListener("blur", stop);
		el.addEventListener("keydown", event => {
			if (!recording) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.key === "Escape") return stop();
			if (event.isComposing || event.repeat || event.getModifierState("AltGraph")) return;
			const chord = matrixChord(event);
			if (chord) assign(chord);
		});
		const addAction = (icon: string, label: string, value: string) => {
			setting.addExtraButton(action => {
				action.setIcon(icon).onClick(() => assign(value));
				action.extraSettingsEl.setAttribute("aria-label", label);
				if (requireApiVersion("1.1.0")) {
					action.setTooltip(label);
				} else {
					action.extraSettingsEl.title = label;
				}
			});
		};
		addAction("x", s.keyClear, "");
		addAction("rotate-ccw", s.keyReset, MATRIX_DEFAULTS[key]);
	});
}
