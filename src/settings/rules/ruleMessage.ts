import type { RuleIssue } from "../../catalog/types";
import type { SettingsMessages } from "../../i18n/messages";
import type { TemplateIssue } from "../../math/zeroBasedTemplate";

export function ruleMessage(s: SettingsMessages, code: RuleIssue["code"] | TemplateIssue): string {
	return {
		invalid: s.inputInvalid,
		unknown: s.inputUnknown,
		conflict: s.inputConflict,
		"invalid-placeholder": s.inputPlaceholder,
		"nested-placeholder": s.inputNested,
		"choice-placeholder": s.inputChoices,
		"multiple-exits": s.inputExit,
		"too-many-stops": s.inputLimit,
		"overlapping-stops": s.inputOverlap,
		"unsupported-variable": s.inputVariable,
		"repeated-index": s.inputRepeated,
	}[code];
}
