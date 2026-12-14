export const MATRIX_DEFAULTS = {
	matrixRowKey: "Enter",
	matrixColumnKey: "Alt+ArrowRight",
	matrixExitKey: "Ctrl+Enter",
};

export const MATRIX_ACTIONS = {
	matrixRowKey: "row",
	matrixColumnKey: "column",
	matrixExitKey: "exit",
} as const;

export type MatrixKey = keyof typeof MATRIX_ACTIONS;
export const MATRIX_KEYS = Object.keys(MATRIX_ACTIONS) as MatrixKey[];
export type MatrixBindings = Record<MatrixKey, string>;

// Avoid capturing typing, common editor navigation and completion controls.
export function matrixChord(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">): string {
	const { ctrlKey, altKey, shiftKey, metaKey } = event;
	const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
	const modified = ctrlKey || altKey || metaKey;
	if (key !== "Enter" && !/^F(?:[1-9]|1[0-2])$/.test(key) &&
		!(modified && /^(?:Arrow(?:Left|Right|Up|Down)|[A-Z0-9])$/.test(key))) {
		return "";
	}
	const chord = [ctrlKey && "Ctrl", metaKey && "Meta", altKey && "Alt", shiftKey && "Shift", key]
		.filter(Boolean).join("+");
	return chord === "Ctrl+I" || chord === "Meta+I" ? "" : chord;
}

export function validBinding(value: unknown): value is string {
	if (value === "") return true;
	if (typeof value !== "string") return false;
	const parts = value.split("+");
	return matrixChord({
		key: parts.pop() ?? "",
		ctrlKey: parts.includes("Ctrl"), metaKey: parts.includes("Meta"),
		altKey: parts.includes("Alt"), shiftKey: parts.includes("Shift"),
	}) === value;
}

export function bindingConflict(bindings: MatrixBindings, key: MatrixKey, chord: string): MatrixKey | undefined {
	return chord ? MATRIX_KEYS.find(other => other !== key && bindings[other] === chord) : undefined;
}

export function matrixAction(settings: MatrixBindings & { enableMatrixShortcuts: boolean }, chord: string) {
	if (!chord || !settings.enableMatrixShortcuts) return;
	const key = MATRIX_KEYS.find(k => settings[k] === chord);
	return key && MATRIX_ACTIONS[key];
}

export function displayChord(chord: string): string {
	return chord.replace("Meta+", "Cmd+").replace("ArrowRight", "→").replace("ArrowLeft", "←")
		.replace("ArrowUp", "↑").replace("ArrowDown", "↓");
}
