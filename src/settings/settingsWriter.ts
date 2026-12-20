import { LatexCatalog } from "../catalog/latexCatalog";
import type { SearchDescriptions } from "../catalog/ranking";
import type { CatalogInput } from "../catalog/types";
import type { PrismTexSettings } from "./schema";

/** Keep malformed saved rules available to repair, without activating a partial catalog. */
export function initialCatalog(settings: CatalogInput, descriptions?: SearchDescriptions) {
	const catalog = new LatexCatalog(settings, undefined, descriptions);
	return catalog.valid ? catalog : null;
}

type SettingsChange = CatalogInput | Partial<Omit<PrismTexSettings, keyof CatalogInput>>;

/** All writes to data.json share the same queue. Only a successful write can publish a draft. */
export class SettingsWriter {
	private pending = Promise.resolve();

	constructor(
		private readonly settings: PrismTexSettings,
		private readonly catalog: LatexCatalog,
		private readonly persist: (snapshot: PrismTexSettings) => Promise<void>,
	) {}

	save(change: SettingsChange): Promise<void> {
		const patch = { ...change };
		const task = this.pending.then(async () => {
			if ("customCommands" in patch && !initialCatalog(patch)) {
				throw new Error("Invalid input settings");
			}
			// Build from the last successful write, never from another pending edit.
			await this.persist({ ...this.settings, ...patch });
			Object.assign(this.settings, patch);
			if ("customCommands" in patch) this.catalog.reload(patch);
		});
		this.pending = task.catch(() => undefined);
		return task;
	}
}
