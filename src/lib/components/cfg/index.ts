// Control-flow graphs and three-address code on the page (the optimization tools).
export { default as CfgView } from './CfgView.svelte';
export { default as TacListing } from './TacListing.svelte';
export { highlightTac } from './tac-highlight';
export {
	layoutCfg,
	describeCfg,
	edgeKey,
	shownText,
	type CfgAnnotations,
	type CfgStyle,
	type CfgLayout
} from './cfg-layout';
export { MAX_INSTRUCTIONS, readCode, readNames, badNames, type CodeRead } from './code';
