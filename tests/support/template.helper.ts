import assert from "node:assert/strict";
import { convertZeroBased } from "../../src/math/zeroBasedTemplate.ts";

export function convert(body: string) {
	const result = convertZeroBased(body);
	if ("error" in result) assert.fail(result.error);
	return result;
}
