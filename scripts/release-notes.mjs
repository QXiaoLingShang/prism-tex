import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const tag = process.argv[2] ?? manifest.version;

if (tag !== manifest.version || tag !== pkg.version) {
	throw new Error(`Tag ${tag} must match manifest.json (${manifest.version}) and package.json (${pkg.version}).`);
}

function readRelease(file) {
	const sections = readFileSync(file, "utf8")
		.replace(/\r\n/g, "\n")
		.split(/^\[(?:Unreleased|未发布|\d+\.\d+\.\d+)\]:/m, 1)[0]
		.split(/^##[ \t]+/m)
		.slice(1)
		.map(section => {
			const [heading, ...lines] = section.split("\n");
			const released = /^\[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/.exec(heading.trim());
			const pending = /^\[(?:Unreleased|未发布)\](?: - (\d+\.\d+\.\d+))?$/.exec(heading.trim());
			if (!released && !pending) {
				throw new Error(`Invalid version heading in ${file}: ${heading}`);
			}
			return { version: released?.[1] ?? pending?.[1], date: released?.[2], body: lines.join("\n").trim() };
		});

	const matches = sections.filter(section => section.version === tag);
	if (matches.length !== 1 || !matches[0].body) {
		throw new Error(`Expected one non-empty section for ${tag} in ${file}.`);
	}
	const current = matches[0];
	return { ...current, previous: sections[sections.indexOf(current) + 1]?.version };
}

const en = readRelease("CHANGELOG.md");
const zh = readRelease("CHANGELOG_CN.md");
if (en.date !== zh.date || en.previous !== zh.previous) {
	throw new Error("Release dates and previous versions must match in both changelogs.");
}

process.stdout.write(`${en.body}\n\n<details>\n<summary>简体中文</summary>\n\n${zh.body}\n\n</details>\n`);
if (en.previous) {
	process.stdout.write(`\n[Full changelog](${pkg.homepage}/compare/${en.previous}...${tag})\n`);
}
