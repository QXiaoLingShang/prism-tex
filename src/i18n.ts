import type { LatexCategory } from "./data/types";
import type { LanguageSetting, ResolvedLocale } from "./settings";

export interface Messages {
	pluginDisplayName: string;
	commandTogglePreview: string;
	commandToggleAutocomplete: string;
	commandTriggerSuggest: string;
	noticePreviewOn: string;
	noticePreviewOff: string;
	noticeAutocompleteOn: string;
	noticeAutocompleteOff: string;
	noticeCopied: string;
	previewTitle: string;
	previewTyping: string;
	previewSyntaxPending: string;
	previewRenderError: string;
	previewCopyTitle: string;
	suggestHeaderLabel: string;
	suggestToggleDetail: string;
	suggestInsertHint: string;
	suggestAliasesLabel: string;
	suggestTemplateLabel: string;
	suggestFooterAccept: string;
	suggestFooterNav: string;
	suggestFooterClick: string;
	suggestFooterDetail: string;
	customDefaultDesc: string;
	categories: Record<LatexCategory, string>;
	settings: {
		headingGeneral: string;
		languageName: string;
		languageDesc: string;
		languageAuto: string;
		languageZhCn: string;
		languageZhTw: string;
		languageEn: string;
		languageJa: string;
		headingPreview: string;
		enableInlinePreviewName: string;
		enableInlinePreviewDesc: string;
		previewUnclosedName: string;
		previewUnclosedDesc: string;
		previewBlockName: string;
		previewBlockDesc: string;
		suppressDuplicateBlockName: string;
		suppressDuplicateBlockDesc: string;
		previewPositionName: string;
		previewPositionDesc: string;
		previewPositionAbove: string;
		previewPositionBelow: string;
		headingAutocomplete: string;
		enableAutocompleteName: string;
		enableAutocompleteDesc: string;
		triggerBackslashName: string;
		triggerBackslashDesc: string;
		showDetailPanelName: string;
		showDetailPanelDesc: string;
		enableGhostTextName: string;
		enableGhostTextDesc: string;
		tabToAcceptName: string;
		tabToAcceptDesc: string;
		enableTabStopsName: string;
		enableTabStopsDesc: string;
		maxSuggestionsName: string;
		maxSuggestionsDesc: string;
		headingCustom: string;
		customCommandsName: string;
		customCommandsDesc: string;
	};
}

const MESSAGES: Record<ResolvedLocale, Messages> = {
	"zh-CN": {
		pluginDisplayName: "PrismTeX",
		commandTogglePreview: "切换行内公式实时预览",
		commandToggleAutocomplete: "切换 LaTeX 智能补全",
		commandTriggerSuggest: "触发 LaTeX 智能提示",
		noticePreviewOn: "PrismTeX：已开启行内公式实时预览",
		noticePreviewOff: "PrismTeX：已关闭行内公式实时预览",
		noticeAutocompleteOn: "PrismTeX：已开启 LaTeX 智能补全",
		noticeAutocompleteOff: "PrismTeX：已关闭 LaTeX 智能补全",
		noticeCopied: "已复制 LaTeX 公式源码",
		previewTitle: "实时预览",
		previewTyping: "输入中",
		previewSyntaxPending: "语法待完善",
		previewRenderError: "渲染失败",
		previewCopyTitle: "复制 LaTeX 源码",
		suggestHeaderLabel: "LaTeX 智能补全",
		suggestToggleDetail: "切换右侧效果预览面板 (Ctrl+I)",
		suggestInsertHint: "点击插入 (Tab)",
		suggestAliasesLabel: "别名",
		suggestTemplateLabel: "展开模板",
		suggestFooterAccept: "Tab / Enter 插入",
		suggestFooterNav: "↑↓ 切换",
		suggestFooterClick: "鼠标点选",
		suggestFooterDetail: "Ctrl+I 预览",
		customDefaultDesc: "自定义片段",
		categories: {
			结构: "结构",
			希腊字母: "希腊字母",
			运算符: "运算符",
			关系逻辑: "关系逻辑",
			函数: "函数",
			修饰: "修饰",
			箭头: "箭头",
			环境: "环境",
			自定义: "自定义",
		},
		settings: {
			headingGeneral: "语言与外观",
			languageName: "界面语言",
			languageDesc: "默认跟随 Obsidian 当前界面语言，也可手动固定。",
			languageAuto: "自动跟随 Obsidian",
			languageZhCn: "简体中文",
			languageZhTw: "繁體中文",
			languageEn: "English",
			languageJa: "日本語",
			headingPreview: "行内公式实时预览",
			enableInlinePreviewName: "开启实时悬浮预览",
			enableInlinePreviewDesc: "光标进入行内公式 $...$ 时，自动避开周围块级公式与补全菜单，展示实时渲染卡片。",
			previewUnclosedName: "未闭合公式实时预览",
			previewUnclosedDesc: "刚输入开头的 $ 尚未补全闭合 $ 时，也实时预览当前内容。",
			previewBlockName: "块级公式 $$...$$ 也显示悬浮预览",
			previewBlockDesc: "在源码模式下编辑 $$...$$ 块级公式时显示悬浮预览卡片。",
			suppressDuplicateBlockName: "Live Preview 下避免重复遮挡块级公式",
			suppressDuplicateBlockDesc: "当 Obsidian 已在块级公式下方渲染原生预览时，自动隐藏重复卡片，彻底消除遮挡。",
			previewPositionName: "优先显示位置",
			previewPositionDesc: "空间受限或遇到块级公式/补全弹窗时会自动翻转避让。",
			previewPositionAbove: "公式上方（推荐）",
			previewPositionBelow: "公式下方",
			headingAutocomplete: "VS Code 风格智能补全",
			enableAutocompleteName: "开启 LaTeX 智能补全弹窗",
			enableAutocompleteDesc: "采用列表 + 右侧实时 MathJax 预览双栏设计，支持鼠标悬停预览与点击插入。",
			triggerBackslashName: "仅在输入反斜杠 \\ 时触发",
			triggerBackslashDesc: "关闭后，在公式内输入 2 个以上英文字母也可自动联想；也可随时按 Ctrl+Space 唤起。",
			showDetailPanelName: "默认展开右侧效果预览面板",
			showDetailPanelDesc: "高亮或鼠标悬停候选项时，在侧边大窗展示渲染效果、模板结构与说明。",
			enableGhostTextName: "开启行内幽灵提示 (Ghost Text)",
			enableGhostTextDesc: "在光标后以浅色预览首选项的补全后缀，按 Tab 直接采纳。",
			tabToAcceptName: "支持 Tab 键确认补全",
			tabToAcceptDesc: "补全弹窗打开时，按 Tab（或 Enter / 鼠标点击）插入当前高亮项。",
			enableTabStopsName: "支持占位符 Tab 跳转",
			enableTabStopsDesc: "插入带参数模板后，按 Tab / Shift+Tab 在参数间快速跳转。",
			maxSuggestionsName: "最大候选数量",
			maxSuggestionsDesc: "补全列表最多显示的条目数（5 - 50）。",
			headingCustom: "自定义命令与片段",
			customCommandsName: "自定义补全列表",
			customCommandsDesc: "每行一条，格式: \\命令 = 展开模板 | 说明。可用 $1, $2 作为跳转占位符，$0 为结束位置。",
		},
	},
	"zh-TW": {
		pluginDisplayName: "PrismTeX",
		commandTogglePreview: "切換行內公式即時預覽",
		commandToggleAutocomplete: "切換 LaTeX 智慧補全",
		commandTriggerSuggest: "觸發 LaTeX 智慧提示",
		noticePreviewOn: "PrismTeX：已開啟行內公式即時預覽",
		noticePreviewOff: "PrismTeX：已關閉行內公式即時預覽",
		noticeAutocompleteOn: "PrismTeX：已開啟 LaTeX 智慧補全",
		noticeAutocompleteOff: "PrismTeX：已關閉 LaTeX 智慧補全",
		noticeCopied: "已複製 LaTeX 公式原始碼",
		previewTitle: "即時預覽",
		previewTyping: "輸入中",
		previewSyntaxPending: "語法待完善",
		previewRenderError: "渲染失敗",
		previewCopyTitle: "複製 LaTeX 原始碼",
		suggestHeaderLabel: "LaTeX 智慧補全",
		suggestToggleDetail: "切換右側效果預覽面板 (Ctrl+I)",
		suggestInsertHint: "點擊插入 (Tab)",
		suggestAliasesLabel: "別名",
		suggestTemplateLabel: "展開範本",
		suggestFooterAccept: "Tab / Enter 插入",
		suggestFooterNav: "↑↓ 切換",
		suggestFooterClick: "滑鼠點選",
		suggestFooterDetail: "Ctrl+I 預覽",
		customDefaultDesc: "自訂片段",
		categories: {
			结构: "結構",
			希腊字母: "希臘字母",
			运算符: "運算子",
			关系逻辑: "關係邏輯",
			函数: "函式",
			修饰: "修飾",
			箭头: "箭頭",
			环境: "環境",
			自定义: "自訂",
		},
		settings: {
			headingGeneral: "語言與外觀",
			languageName: "介面語言",
			languageDesc: "預設跟隨 Obsidian 目前語言，亦可手動指定。",
			languageAuto: "自動跟隨 Obsidian",
			languageZhCn: "简体中文",
			languageZhTw: "繁體中文",
			languageEn: "English",
			languageJa: "日本語",
			headingPreview: "行內公式即時預覽",
			enableInlinePreviewName: "開啟即時懸浮預覽",
			enableInlinePreviewDesc: "游標進入行內公式 $...$ 時，自動避開區塊公式與補全選單，顯示即時渲染卡片。",
			previewUnclosedName: "未閉合公式即時預覽",
			previewUnclosedDesc: "剛輸入開頭的 $ 尚未補全閉合 $ 時，也即時預覽目前內容。",
			previewBlockName: "區塊公式 $$...$$ 也顯示懸浮預覽",
			previewBlockDesc: "在原始碼模式編輯 $$...$$ 區塊公式時顯示懸浮預覽卡片。",
			suppressDuplicateBlockName: "Live Preview 下避免重複遮擋區塊公式",
			suppressDuplicateBlockDesc: "當 Obsidian 已在區塊公式下方渲染原生預覽時，自動隱藏重複卡片以消除遮擋。",
			previewPositionName: "優先顯示位置",
			previewPositionDesc: "空間不足或遇到區塊公式/補全彈窗時會自動翻轉避讓。",
			previewPositionAbove: "公式上方（推薦）",
			previewPositionBelow: "公式下方",
			headingAutocomplete: "VS Code 風格智慧補全",
			enableAutocompleteName: "開啟 LaTeX 智慧補全彈窗",
			enableAutocompleteDesc: "採用列表 + 右側即時 MathJax 預覽雙欄設計，支援滑鼠懸停預覽與點擊插入。",
			triggerBackslashName: "僅在輸入反斜線 \\ 時觸發",
			triggerBackslashDesc: "關閉後，在公式內輸入 2 個以上英文字母亦可聯想；也可隨時按 Ctrl+Space 喚起。",
			showDetailPanelName: "預設展開右側效果預覽面板",
			showDetailPanelDesc: "高亮或滑鼠懸停候選項時，在側邊展示渲染效果、範本結構與說明。",
			enableGhostTextName: "開啟行內幽靈提示 (Ghost Text)",
			enableGhostTextDesc: "在游標後方以淡色顯示首選項補全後綴，按 Tab 直接採納。",
			tabToAcceptName: "支援 Tab 鍵確認補全",
			tabToAcceptDesc: "補全彈窗開啟時，按 Tab（或 Enter / 滑鼠點擊）插入目前高亮項。",
			enableTabStopsName: "支援佔位符 Tab 跳轉",
			enableTabStopsDesc: "插入帶參數範本後，按 Tab / Shift+Tab 在參數間快速跳轉。",
			maxSuggestionsName: "最大候選數量",
			maxSuggestionsDesc: "補全列表最多顯示的條目數（5 - 50）。",
			headingCustom: "自訂指令與片段",
			customCommandsName: "自訂補全列表",
			customCommandsDesc: "每行一條，格式: \\指令 = 展開範本 | 說明。可用 $1, $2 作為跳轉佔位符，$0 為結束位置。",
		},
	},
	en: {
		pluginDisplayName: "PrismTeX",
		commandTogglePreview: "Toggle inline math live preview",
		commandToggleAutocomplete: "Toggle LaTeX IntelliSense",
		commandTriggerSuggest: "Trigger LaTeX IntelliSense",
		noticePreviewOn: "PrismTeX: Inline math live preview enabled",
		noticePreviewOff: "PrismTeX: Inline math live preview disabled",
		noticeAutocompleteOn: "PrismTeX: LaTeX IntelliSense enabled",
		noticeAutocompleteOff: "PrismTeX: LaTeX IntelliSense disabled",
		noticeCopied: "Copied LaTeX source to clipboard",
		previewTitle: "Live preview",
		previewTyping: "Typing",
		previewSyntaxPending: "Incomplete",
		previewRenderError: "Render error",
		previewCopyTitle: "Copy LaTeX source",
		suggestHeaderLabel: "LaTeX IntelliSense",
		suggestToggleDetail: "Toggle preview pane (Ctrl+I)",
		suggestInsertHint: "Insert (Tab)",
		suggestAliasesLabel: "Aliases",
		suggestTemplateLabel: "Snippet",
		suggestFooterAccept: "Tab / Enter accept",
		suggestFooterNav: "↑↓ navigate",
		suggestFooterClick: "Click insert",
		suggestFooterDetail: "Ctrl+I preview",
		customDefaultDesc: "Custom snippet",
		categories: {
			结构: "Struct",
			希腊字母: "Greek",
			运算符: "Operator",
			关系逻辑: "Relation",
			函数: "Function",
			修饰: "Accent",
			箭头: "Arrow",
			环境: "Env",
			自定义: "Custom",
		},
		settings: {
			headingGeneral: "Language & general",
			languageName: "Interface language",
			languageDesc: "Follow Obsidian's language automatically or choose a fixed language.",
			languageAuto: "Auto (follow Obsidian)",
			languageZhCn: "简体中文",
			languageZhTw: "繁體中文",
			languageEn: "English",
			languageJa: "日本語",
			headingPreview: "Inline math live preview",
			enableInlinePreviewName: "Enable floating live preview",
			enableInlinePreviewDesc: "Show a live rendered preview card while editing $...$, automatically avoiding block math and popups.",
			previewUnclosedName: "Preview unclosed math",
			previewUnclosedDesc: "Render live preview even before typing the closing $ delimiter.",
			previewBlockName: "Preview block math ($$...$$)",
			previewBlockDesc: "Show the floating preview card when editing $$...$$ blocks in Source mode.",
			suppressDuplicateBlockName: "Avoid occluding native block math preview",
			suppressDuplicateBlockDesc: "Hide the floating card for closed $$...$$ blocks when Obsidian already renders a native preview below.",
			previewPositionName: "Preferred preview position",
			previewPositionDesc: "Automatically flips if obstructed by block math, the viewport edge, or IntelliSense.",
			previewPositionAbove: "Above formula (recommended)",
			previewPositionBelow: "Below formula",
			headingAutocomplete: "VS Code-style IntelliSense",
			enableAutocompleteName: "Enable LaTeX IntelliSense popup",
			enableAutocompleteDesc: "Two-pane popup with compact command list, side-by-side live math preview, hover preview, and click-to-insert.",
			triggerBackslashName: "Trigger on backslash (\\) only",
			triggerBackslashDesc: "When disabled, typing 2+ letters inside math also triggers suggestions. You can always press Ctrl+Space.",
			showDetailPanelName: "Show side preview panel by default",
			showDetailPanelDesc: "Display a dedicated rendered preview, snippet structure, and description beside the selected item.",
			enableGhostTextName: "Enable inline ghost text",
			enableGhostTextDesc: "Show dimmed inline completion suffix after the cursor and accept with Tab.",
			tabToAcceptName: "Accept suggestion with Tab",
			tabToAcceptDesc: "Press Tab (or Enter / mouse click) to insert the highlighted item when IntelliSense is open.",
			enableTabStopsName: "Enable Tab-stop placeholder navigation",
			enableTabStopsDesc: "Press Tab / Shift+Tab to jump between template arguments like \\frac{}{}.",
			maxSuggestionsName: "Maximum suggestions",
			maxSuggestionsDesc: "Maximum number of items shown in the IntelliSense list (5 - 50).",
			headingCustom: "Custom commands & snippets",
			customCommandsName: "Custom snippets list",
			customCommandsDesc: "One per line: 	rigger = template | description. Use $1, $2 as tab stops and $0 for exit.",
		},
	},
	ja: {
		pluginDisplayName: "PrismTeX",
		commandTogglePreview: "インライン数式のリアルタイムプレビューを切り替え",
		commandToggleAutocomplete: "LaTeX インテリセンスを切り替え",
		commandTriggerSuggest: "LaTeX インテリセンスを表示",
		noticePreviewOn: "PrismTeX：インライン数式プレビューを有効化しました",
		noticePreviewOff: "PrismTeX：インライン数式プレビューを無効化しました",
		noticeAutocompleteOn: "PrismTeX：LaTeX インテリセンスを有効化しました",
		noticeAutocompleteOff: "PrismTeX：LaTeX インテリセンスを無効化しました",
		noticeCopied: "LaTeX ソースをコピーしました",
		previewTitle: "ライブプレビュー",
		previewTyping: "入力中",
		previewSyntaxPending: "構文未完了",
		previewRenderError: "描画エラー",
		previewCopyTitle: "LaTeX ソースをコピー",
		suggestHeaderLabel: "LaTeX インテリセンス",
		suggestToggleDetail: "プレビューパネル切り替え (Ctrl+I)",
		suggestInsertHint: "クリックで挿入 (Tab)",
		suggestAliasesLabel: "別名",
		suggestTemplateLabel: "テンプレート",
		suggestFooterAccept: "Tab / Enter 確定",
		suggestFooterNav: "↑↓ 選択",
		suggestFooterClick: "クリック挿入",
		suggestFooterDetail: "Ctrl+I プレビュー",
		customDefaultDesc: "カスタムスニペット",
		categories: {
			结构: "構造",
			希腊字母: "ギリシャ文字",
			运算符: "演算子",
			关系逻辑: "関係・論理",
			函数: "関数",
			修饰: "修飾",
			箭头: "矢印",
			环境: "環境",
			自定义: "カスタム",
		},
		settings: {
			headingGeneral: "言語と外観",
			languageName: "表示言語",
			languageDesc: "Obsidian の言語設定に自動で合わせるか、固定の言語を選択します。",
			languageAuto: "自動（Obsidian に合わせる）",
			languageZhCn: "简体中文",
			languageZhTw: "繁體中文",
			languageEn: "English",
			languageJa: "日本語",
			headingPreview: "インライン数式ライブプレビュー",
			enableInlinePreviewName: "ライブプレビューカードを有効化",
			enableInlinePreviewDesc: "$...$ の編集中にブロック数式や補完ポップアップを避けてリアルタイム描画を表示します。",
			previewUnclosedName: "未閉じ数式のプレビュー",
			previewUnclosedDesc: "閉じ $ を入力する前の状態でもリアルタイムにプレビューします。",
			previewBlockName: "ブロック数式 $$...$$ でもプレビュー表示",
			previewBlockDesc: "ソースモードで $$...$$ を編集中にフローティングプレビューを表示します。",
			suppressDuplicateBlockName: "Live Preview でブロック数式との重複を防止",
			suppressDuplicateBlockDesc: "Obsidian 本体のブロック数式プレビューが表示されている場合、重複カードと重なりを自動回避します。",
			previewPositionName: "優先表示位置",
			previewPositionDesc: "ブロック数式や画面端と重なる場合は自動的に上下へ回避します。",
			previewPositionAbove: "数式の上（推奨）",
			previewPositionBelow: "数式の下",
			headingAutocomplete: "VS Code 風インテリセンス",
			enableAutocompleteName: "LaTeX インテリセンスを有効化",
			enableAutocompleteDesc: "コンパクトな候補リストと右側のリアルタイム数式プレビューを備えた2ペイン UI。",
			triggerBackslashName: "バックスラッシュ (\\) 入力時のみ自動表示",
			triggerBackslashDesc: "無効にすると数式内の2文字以上の英字でも補完を表示します（Ctrl+Space で手動呼び出し可）。",
			showDetailPanelName: "右側の詳細プレビューパネルを既定で表示",
			showDetailPanelDesc: "選択・ホバー中の候補の数式レンダリング、展開テンプレート、説明を横に表示します。",
			enableGhostTextName: "インラインゴーストテキストを表示",
			enableGhostTextDesc: "カーソル直後に最上位候補の補完サフィックスを薄く表示し、Tab で確定します。",
			tabToAcceptName: "Tab キーで補完を確定",
			tabToAcceptDesc: "ポップアップ表示中に Tab（または Enter / クリック）で選択項目を挿入します。",
			enableTabStopsName: "プレースホルダー Tab ジャンプ",
			enableTabStopsDesc: "\\frac{}{} などの挿入後、Tab / Shift+Tab で引数間を移動します。",
			maxSuggestionsName: "最大候補数",
			maxSuggestionsDesc: "一覧に表示する最大項目数（5 - 50）。",
			headingCustom: "カスタムコマンドとスニペット",
			customCommandsName: "カスタム補完リスト",
			customCommandsDesc: "1行に1件: \\トリガー = テンプレート | 説明。$1, $2 でタブ移動、$0 で終了位置を指定。",
		},
	},
};

export function detectObsidianLocale(rawLang?: string): ResolvedLocale {
	const candidate = (
		rawLang ??
		(typeof navigator !== "undefined" ? navigator.language : "en")
	)
		.trim()
		.toLowerCase();

	if (candidate.startsWith("zh-tw") || candidate.startsWith("zh-hk") || candidate.startsWith("zh-hant")) {
		return "zh-TW";
	}
	if (candidate.startsWith("zh")) {
		return "zh-CN";
	}
	if (candidate.startsWith("ja")) {
		return "ja";
	}
	return "en";
}

export function resolveLocale(setting: LanguageSetting, rawObsidianLang?: string): ResolvedLocale {
	if (setting === "auto") {
		return detectObsidianLocale(rawObsidianLang);
	}
	return setting;
}

export function getMessages(locale: ResolvedLocale): Messages {
	return MESSAGES[locale];
}

export function translateCategory(category: LatexCategory, locale: ResolvedLocale): string {
	return MESSAGES[locale].categories[category] ?? category;
}
