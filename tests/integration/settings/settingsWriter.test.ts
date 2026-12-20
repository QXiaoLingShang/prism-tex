import { describe, test } from "vitest";
import assert from "node:assert/strict";
import { LatexCatalog } from "../../../src/catalog/latexCatalog.ts";
import { DEFAULT_SETTINGS, readSettings } from "../../../src/settings/settings.ts";
import { SettingsWriter } from "../../../src/settings/settingsWriter.ts";
import { draft } from "../../fixtures/catalog.ts";

describe("Settings persistence", () => {
	test("failed and invalid drafts never publish, later writes run in order with the latest settings", async () => {
		const settings = readSettings({ customCommands: "dv = OLD" });
		const catalog = new LatexCatalog(settings);
		const writes: string[] = [];
		let release!: () => void;
		const pause = new Promise<void>(resolve => { release = resolve; });
		const writer = new SettingsWriter(settings, catalog, async snapshot => {
			writes.push(snapshot.customCommands + "/" + snapshot.customShortcuts);
			if (writes.length === 1) {
				await pause;
				throw new Error("disk full");
			}
		});
		await assert.rejects(writer.save(draft("bad =")));
		const failed = assert.rejects(writer.save(draft("dv = A")), /disk full/);
		const good = writer.save(draft("dv = B", "zz = dv"));
		const latest = writer.save(draft("dv = C", "zz = dv"));
		const ordinary = writer.save({ enableInlinePreview: false });
		await Promise.resolve();
		assert.deepEqual(writes, ["dv = A/"]);
		assert.equal(catalog.quickEntry("dv")?.insert, "OLD");
		assert.equal(settings.customCommands, "dv = OLD");
		release();
		await Promise.all([failed, good, latest, ordinary]);
		assert.deepEqual(writes, ["dv = A/", "dv = B/zz = dv", "dv = C/zz = dv", "dv = C/zz = dv"]);
		assert.equal(catalog.revision, 2);
		assert.equal(catalog.quickEntry("zz")?.insert, "C");
		assert.equal(settings.customCommands, "dv = C");
	});

	test("ordinary controls publish only committed values and do not leak a failed change to later writes", async () => {
		const settings = readSettings(null);
		const catalog = new LatexCatalog(settings);
		const snapshots: typeof settings[] = [];
		const writer = new SettingsWriter(settings, catalog, async snapshot => {
			snapshots.push(snapshot);
			if (snapshots.length === 2) throw new Error("disk full");
		});
		const first = writer.save({ language: "ja" });
		const failed = assert.rejects(writer.save({ tabToAccept: false }), /disk full/);
		const last = writer.save({ enableInlinePreview: false });
		assert.deepEqual(settings, DEFAULT_SETTINGS);
		await Promise.all([first, failed, last]);
		assert.deepEqual(snapshots[2], { ...DEFAULT_SETTINGS, language: "ja", enableInlinePreview: false });
		assert.deepEqual(settings, snapshots[2]);
		assert.equal(catalog.revision, 0);
	});

	test("reverting a pending toggle is a real write even when it matches the last committed value", async () => {
		const settings = readSettings(null);
		const values: boolean[] = [];
		const writer = new SettingsWriter(settings, new LatexCatalog(settings), async snapshot => {
			values.push(snapshot.enableTabStops);
		});
		await Promise.all([writer.save({ enableTabStops: false }), writer.save({ enableTabStops: true })]);
		assert.deepEqual(values, [false, true]);
		assert.ok(settings.enableTabStops);
	});
});
