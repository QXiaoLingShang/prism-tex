import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, test } from "vitest";

// Use the compiler's scanner so multiline imports, re-exports and import type count too.
function dependencies() {
	const files = readdirSync("src", { recursive: true, encoding: "utf8" })
		.map(path => path.replace(/\\/g, "/")).filter(path => path.endsWith(".ts"));
	const graph = new Map<string, string[]>();
	for (const file of files) {
		const source = readFileSync("src/" + file, "utf8");
		const imports = ts.preProcessFile(source, true, true).importedFiles;
		const edges = imports.map(({ fileName }) => {
			const path = fileName.startsWith(".") ? posix.join(posix.dirname(file), fileName) : fileName;
			if (files.includes(path + "/index.ts")) return path + "/index.ts";
			return path.endsWith(".ts") ? path : path + ".ts";
		});
		graph.set(file, edges.filter(edge => files.includes(edge)));
	}
	return graph;
}

function checkCycles(graph: Map<string, string[]>) {
	const done = new Set<string>();
	const path: string[] = [];
	function visit(file: string) {
		if (done.has(file)) return;
		if (path.includes(file)) throw new Error([...path, file].join(" -> "));
		path.push(file);
		for (const target of graph.get(file) ?? []) visit(target);
		path.pop();
		done.add(file);
	}
	for (const file of graph.keys()) visit(file);
}

describe("Source boundaries", () => {
	test("files and feature areas stay acyclic, including type-only dependencies", () => {
		const graph = dependencies();
		expect(graph.size).toBeGreaterThan(0);
		for (const [file, imports] of graph) {
			if (file === "ui/floating/geometry.ts") expect(imports).toEqual([]);
			if (file.startsWith("math/")) expect(imports.filter(path => !path.startsWith("math/")), file).toEqual([]);
		}
		checkCycles(graph);
		const areas = new Map<string, string[]>();
		function area(path: string) {
			const [root, feature] = path.split("/");
			return root === "features" ? root + "/" + feature : root!;
		}
		for (const [file, edges] of graph) {
			const from = area(file);
			const targets = edges.map(area).filter(target => target !== from);
			areas.set(from, [...(areas.get(from) ?? []), ...targets]);
		}
		checkCycles(areas);
	});
});
