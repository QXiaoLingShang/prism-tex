// State tests run in Node. Fail if they accidentally invoke the Obsidian UI.
function unavailable(): never {
	throw new Error("Obsidian rendering requires the desktop integration test");
}

export { unavailable as setIcon, unavailable as renderMath, unavailable as finishRenderMath,
	unavailable as Notice };

// Tests may supply a loader without enabling any real rendering.
export let loadMathJax: () => Promise<void> = unavailable;

export function setMathLoader(loader: () => Promise<void>): void {
	loadMathJax = loader;
}

export const Platform = { isMacOS: false };
