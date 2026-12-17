import { LatexCatalog } from "../catalog/latexCatalog";
import type { CatalogInput } from "../catalog/types";
import type { PrismTexSettings } from "./settings";

/** Keep malformed saved rules available to repair, without activating a partial catalog. */
export function initialCatalog(settings: CatalogInput) {
	const catalog = new LatexCatalog(settings);
	return catalog.valid ? catalog : null;
}

/** All writes to data.json share the same queue. Only a successful write can publish a draft. */
export class SettingsWriter {
	private pending = Promise.resolve();

	constructor(
		private readonly settings: PrismTexSettings,
		private readonly catalog: LatexCatalog,
		private readonly persist: (snapshot: PrismTexSettings) => Promise<void>,
	) {}

	save(input?: CatalogInput): Promise<void> {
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
