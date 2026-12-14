import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const tag = process.argv[2] ?? manifest.version;

if (tag !== manifest.version || tag !== pkg.version) {
	throw new Error(`Tag ${tag} must match manifest.json (${manifest.version}) and package.json (${pkg.version}).`);
}

// Each version starts with "## x.y.z", optionally followed by " - YYYY-MM-DD".
const sections = readFileSync("CHANGELOG.md", "utf8")
	.replace(/\r\n/g, "\n")
	.split(/^##[ \t]+/m)
	.slice(1)
	.map(section => {
		const [heading, ...lines] = section.split("\n");
		const version = /^(\d+\.\d+\.\d+)(?: - \d{4}-\d{2}-\d{2})?$/.exec(heading.trim())?.[1];
		return { version, body: lines.join("\n").trim() };
	});

const matches = sections.filter(section => section.version === tag);
if (matches.length !== 1 || !matches[0].body) {
	throw new Error(`Expected one non-empty "## ${tag}" section in CHANGELOG.md.`);
}

const current = matches[0];
const previous = sections[sections.indexOf(current) + 1]?.version;
process.stdout.write(current.body + "\n");
if (previous) {
	process.stdout.write(`\n[Full changelog](${pkg.homepage}/compare/${previous}...${tag})\n`);
}
