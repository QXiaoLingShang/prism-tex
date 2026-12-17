import { LatexCatalog } from "../catalog/latexCatalog";
import type { InputSettings, PrismTexSettings } from "./settings";

export function inputDraft(settings: InputSettings, customCommands: string, customShortcuts: string): InputSettings {
	return {
		customCommands, customShortcuts, inputFormat: "v2",
		originalCommands: settings.originalCommands ?? (settings.inputFormat === "legacy" ? settings.customCommands : null),
	};
}

export function originalInput(settings: InputSettings): InputSettings | null {
	if (settings.originalCommands === null) return null;
	return {
		customCommands: settings.originalCommands, customShortcuts: "",
		inputFormat: "legacy", originalCommands: settings.originalCommands,
	};
}

/** Keep malformed saved rules available to repair, without activating a partial catalog. */
export function initialCatalog(settings: InputSettings) {
	const catalog = new LatexCatalog(settings);
	return settings.inputFormat === "legacy" || catalog.valid ? catalog : null;
}

/** All writes to data.json share the same queue. Only a successful write can publish a draft. */
export class SettingsWriter {
	private pending = Promise.resolve();

	constructor(
		private readonly settings: PrismTexSettings,
		private readonly catalog: LatexCatalog,
		private readonly persist: (snapshot: PrismTexSettings) => Promise<void>,
	) {}

	save(input?: InputSettings): Promise<void> {
		const draft = input && { ...input };
		const task = this.pending.then(async () => {
			if (draft && !initialCatalog(draft)) {
				throw new Error("Invalid input settings");
			}
			await this.persist({ ...this.settings, ...draft });
			if (draft) {
				Object.assign(this.settings, draft);
				this.catalog.reload(draft);
			}
		});
		this.pending = task.catch(() => undefined);
		return task;
	}
}
