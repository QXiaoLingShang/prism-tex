// Keep locale imports typed in tools that do not enable resolveJsonModule.
declare module "*/locales/en.json" {
	const bundle: import("./i18n").LocaleBundle;
	export default bundle;
}

declare module "*/locales/ja.json" {
	const bundle: import("./i18n").LocaleBundle;
	export default bundle;
}

declare module "*/locales/zh-CN.json" {
	const bundle: import("./i18n").LocaleBundle;
	export default bundle;
}

declare module "*/locales/zh-TW.json" {
	const bundle: import("./i18n").LocaleBundle;
	export default bundle;
}
