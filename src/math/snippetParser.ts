export interface SnippetStop {
	/** Tab-stop order number (1, 2, ... and 0 for final exit). */
	tabIndex: number;
	/** Offset in expanded text where placeholder starts. */
	from: number;
	/** Offset in expanded text where placeholder ends. */
	to: number;
}

export interface ParsedSnippet {
	text: string;
	/** Ordered tab-stops: 1, 2, ..., then 0 (if present). */
	stops: SnippetStop[];
}

/**
 * Parses a snippet template containing `$1`, `$2`, `${1:placeholder}`, and `$0`
 * into plain text plus ordered selection ranges.
 */
export function parseSnippetTemplate(template: string): ParsedSnippet {
	const rawStops: SnippetStop[] = [];
	let output = "";
	let i = 0;

	while (i < template.length) {
		if (template[i] === "$" && i + 1 < template.length) {
			const nextChar = template[i + 1];
			if (nextChar === "{") {
				const closeBrace = template.indexOf("}", i + 2);
				if (closeBrace !== -1) {
					const inner = template.slice(i + 2, closeBrace);
					const colonIdx = inner.indexOf(":");
					const numStr = colonIdx === -1 ? inner : inner.slice(0, colonIdx);
					const placeholder = colonIdx === -1 ? "" : inner.slice(colonIdx + 1);
					if (/^\d+$/.test(numStr)) {
						const tabIndex = Number.parseInt(numStr, 10);
						const from = output.length;
						output += placeholder;
						const to = output.length;
						rawStops.push({ tabIndex, from, to });
						i = closeBrace + 1;
						continue;
					}
				}
			} else if (nextChar && /\d/.test(nextChar)) {
				let endNum = i + 1;
				while (endNum < template.length && /\d/.test(template[endNum] ?? "")) {
					endNum++;
				}
				const tabIndex = Number.parseInt(template.slice(i + 1, endNum), 10);
				const pos = output.length;
				rawStops.push({ tabIndex, from: pos, to: pos });
				i = endNum;
				continue;
			}
		}

		output += template[i];
		i++;
	}

	rawStops.sort((a, b) => {
		if (a.tabIndex === b.tabIndex) {
			return a.from - b.from;
		}
		if (a.tabIndex === 0) {
			return 1;
		}
		if (b.tabIndex === 0) {
			return -1;
		}
		return a.tabIndex - b.tabIndex;
	});

	return { text: output, stops: rawStops };
}

/** Display placeholders in completion labels without inserting their values. */
export function formatSnippetDisplay(template: string): string {
	return template
		.replace(/\$\{\d+:([^}]*)\}/g, "[$1]")
		.replace(/\$0/g, "")
		.replace(/\$\d+/g, "□");
}
