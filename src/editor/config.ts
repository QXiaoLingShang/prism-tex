import { Facet, StateEffect } from "@codemirror/state";
import type { PrismTexSettings } from "../settings/schema";
import type { Messages } from "../i18n/messages";

export interface EditorConfig {
	getSettings: () => PrismTexSettings;
	getMessages: () => Messages;
}

export const editorConfig = Facet.define<EditorConfig, EditorConfig>({
	combine: values => values[values.length - 1]!,
});

export const settingsChanged = StateEffect.define<null>();
