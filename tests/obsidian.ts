// State tests run in Node. Fail if they accidentally invoke the Obsidian UI.
function unavailable(): never {
	throw new Error("Obsidian rendering requires the desktop integration test");
}

export { unavailable as setIcon, unavailable as renderMath, unavailable as finishRenderMath,
	unavailable as loadMathJax, unavailable as Notice };
