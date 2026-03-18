import fs from 'node:fs';
import path from 'node:path';

export type IdeaStage = 'inbox' | 'incubating' | 'implementing';

export type IdeaCard = {
	id: string;
	title: string;
	path: string;
	stage: IdeaStage;
	summary: string;
	updatedAt: string;
	content: string;
};

export type StageColumn = {
	key: IdeaStage;
	label: string;
	description: string;
	count: number;
	ideas: IdeaCard[];
};

export type IncubatorSnapshot = {
	generatedAt: string;
	root: string;
	stages: StageColumn[];
	stats: {
		totalIdeas: number;
		stageCount: number;
		lastUpdated: string | null;
	};
};

const IDEA_ROOT = '/root/.openclaw/workspace/idea-incubator/ideas';
const STAGE_CONFIG: Record<IdeaStage, { label: string; description: string }> = {
	inbox: {
		label: 'Raw ideas',
		description: 'Messy sparks, rough notes, fragments, and new captures.'
	},
	incubating: {
		label: 'Incubating',
		description: 'Sharper concepts with clearer problem framing, scope, and MVP.'
	},
	implementing: {
		label: 'Implementation plans',
		description: 'Ideas that crossed the line into concrete build mode.'
	}
};

function ensureDir(dir: string) {
	fs.mkdirSync(dir, { recursive: true });
}

function slugify(input: string) {
	return input
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80) || `idea-${Date.now()}`;
}

function titleFromContent(content: string, fallback: string) {
	const heading = content.match(/^#\s+(.+)$/m)?.[1]?.trim();
	if (heading) return heading;

	const concept = content.match(/^##\s+(One-line concept|Goal)\s*\n(.+)$/m)?.[2]?.trim();
	if (concept) return concept.slice(0, 80);

	return fallback;
}

function summaryFromContent(content: string) {
	const lines = content
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean)
		.filter((line) => !line.startsWith('#') && !line.startsWith('- ') && !/^\d+\./.test(line));

	return lines[0]?.slice(0, 180) || 'Fresh idea waiting for the next pass.';
}

function readIdeaFile(stage: IdeaStage, filePath: string): IdeaCard {
	const content = fs.readFileSync(filePath, 'utf8');
	const stats = fs.statSync(filePath);
	const basename = path.basename(filePath, path.extname(filePath));

	return {
		id: `${stage}:${basename}`,
		title: titleFromContent(content, basename.replace(/-/g, ' ')),
		path: filePath,
		stage,
		summary: summaryFromContent(content),
		updatedAt: stats.mtime.toISOString(),
		content
	};
}

function listStageIdeas(stage: IdeaStage): IdeaCard[] {
	const dir = path.join(IDEA_ROOT, stage);
	ensureDir(dir);

	return fs
		.readdirSync(dir)
		.filter((name) => name.endsWith('.md'))
		.map((name) => readIdeaFile(stage, path.join(dir, name)))
		.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
}

function todayStamp() {
	return new Date().toISOString().slice(0, 10);
}

function capitalize(input: string) {
	return input.slice(0, 1).toUpperCase() + input.slice(1);
}

function pickTags(rawIdea: string) {
	const keywordMap = [
		['ai', 'ai'],
		['agent', 'agents'],
		['automation', 'automation'],
		['workflow', 'workflow'],
		['api', 'api'],
		['dashboard', 'dashboard'],
		['svelte', 'frontend'],
		['mobile', 'mobile'],
		['calendar', 'productivity'],
		['email', 'communication'],
		['github', 'developer-tools']
	] as const;

	const found = keywordMap
		.filter(([needle]) => rawIdea.toLowerCase().includes(needle))
		.map(([, tag]) => tag);

	return Array.from(new Set(found)).slice(0, 3);
}

function inferTitle(rawIdea: string) {
	const cleaned = rawIdea.replace(/\s+/g, ' ').trim();
	const firstSentence = cleaned.split(/[.!?]/)[0]?.trim() || cleaned;
	return firstSentence.split(' ').slice(0, 8).join(' ').replace(/^./, (char) => char.toUpperCase());
}

export function createRawIdea(rawIdea: string) {
	const title = inferTitle(rawIdea);
	const slug = slugify(title);
	const tags = pickTags(rawIdea);
	const filePath = path.join(IDEA_ROOT, 'inbox', `${slug}.md`);
	ensureDir(path.dirname(filePath));

	const content = `# ${title}\n\n## Raw idea\n${rawIdea.trim()}\n\n## Why it caught attention\nThere is enough energy here to test whether this could become a sharp, demoable product direction.\n\n## Tags\n${tags.length ? tags.map((tag) => `- ${tag}`).join('\n') : '- explore\n- concept\n- poc'}\n\n## Source\n- Captured on: ${todayStamp()}\n- Captured from: UI quick capture\n`;

	fs.writeFileSync(filePath, content, 'utf8');
	return readIdeaFile('inbox', filePath);
}

function splitSentences(rawIdea: string) {
	return rawIdea
		.replace(/\s+/g, ' ')
		.split(/(?<=[.!?])\s+/)
		.map((part) => part.trim())
		.filter(Boolean);
}

function buildIncubatedMarkdown(title: string, rawIdea: string) {
	const sentences = splitSentences(rawIdea);
	const seed = sentences[0] || rawIdea.trim();
	const second = sentences[1] || 'The concept can become stronger if the workflow is made visible and interactive.';
	const nouns = Array.from(new Set(rawIdea.toLowerCase().match(/[a-z]{4,}/g) || [])).slice(0, 6);
	const stackHints = [
		rawIdea.toLowerCase().includes('svelte') ? 'SvelteKit' : 'SvelteKit',
		'Tailwind CSS',
		rawIdea.toLowerCase().includes('agent') || rawIdea.toLowerCase().includes('ai') ? 'OpenClaw-backed AI actions' : 'Server-side transformation endpoints',
		'Filesystem markdown state'
	];
	const users = rawIdea.toLowerCase().includes('team')
		? 'Small product teams, founders, and operators who collect ideas faster than they refine them.'
		: 'Solo builders and curious operators who need to turn fuzzy notes into buildable concepts.';

	const whyItMatters = `Ideas usually die in the jump between a quick note and an actionable spec. This concept shortens that gap by making the transformation visible, fast, and emotionally rewarding.`;
	const problem = `Raw ideas are easy to capture but hard to compare, sharpen, and promote. ${capitalize(second.replace(/[.!?]+$/, ''))}.`;
	const oneLine = `${title} turns rough notes into structured product specs with a visible momentum from capture to commitment.`;

	const mvp = [
		'Capture a raw idea into the inbox with zero setup friction.',
		'Run an incubation pass that produces problem framing, MVP scope, and next steps.',
		'Surface stage-based boards so the user can see what is raw, incubating, and ready to build.'
	];

	const risks = [
		'Generated specs can sound confident before the core user need is validated.',
		'Filesystem-only state is simple, but collaboration and history will need stronger persistence later.'
	];

	const nextSteps = [
		`Test the concept against ideas involving ${nouns.slice(0, 3).join(', ') || 'workflow automation'}.`,
		'Add promotion controls so a strong idea can become an implementation plan in one click.',
		'Introduce scoring so the board also helps decide what to build next.'
	];

	const scores = [8, 7, 8, 7, 9, 8];

	return `# ${title}\n\n## One-line concept\n${oneLine}\n\n## Problem\n${problem}\n\n## Why it matters\n${whyItMatters}\n\n## Users\n${users}\n\n## MVP\n- ${mvp.join('\n- ')}\n\n## Suggested stack\n- ${stackHints.join('\n- ')}\n\n## Risks\n- ${risks.join('\n- ')}\n\n## Scoring\n- Excitement: ${scores[0]}/10\n- Leverage: ${scores[1]}/10\n- Buildability: ${scores[2]}/10\n- Novelty: ${scores[3]}/10\n- Reusability: ${scores[4]}/10\n- Time-to-first-demo: ${scores[5]}/10\n\n## Next 3 steps\n1. ${nextSteps[0]}\n2. ${nextSteps[1]}\n3. ${nextSteps[2]}\n\n## Raw source\n> ${seed}\n`;
}

function buildImplementationMarkdown(title: string, incubatedContent: string) {
	const concept = incubatedContent.match(/## One-line concept\n([\s\S]*?)\n## /)?.[1]?.trim() || `${title} should become a focused first release.`;
	const problem = incubatedContent.match(/## Problem\n([\s\S]*?)\n## /)?.[1]?.trim() || 'The workflow needs a tighter structure and a first shippable loop.';

	return `# ${title}\n\n## Goal\nShip a convincing first version of ${title} that proves the core workflow from raw idea to concrete build plan.\n\n## Scope\n- Build a polished stage-based interface with strong motion and visible state changes.\n- Support raw capture, structured incubation, and promotion into implementation planning.\n- Keep storage local and file-backed so the prototype runs instantly on localhost.\n\n## Deliverables\n- A production-shaped landing experience with a clear call to action.\n- A functional board that reads and writes markdown files from the local idea folders.\n- A server-side promotion flow that turns fuzzy notes into structured artifacts.\n\n## Milestones\n1. Make the filesystem state visible in a clean interface.\n2. Add incubation and promotion actions with satisfying feedback loops.\n3. Tighten copy, motion, and edge states until the prototype feels real.\n\n## Open questions\n- Should later versions allow manual editing directly inside the board?\n- When should the local incubation engine be swapped for a full model-backed prompt pipeline?\n\n## First coding step\nWire the UI to the file-backed stage directories and validate the end-to-end flow with one strong example idea.\n\n## Context\n${concept}\n\n## Core problem\n${problem}\n`;
}

export function incubateIdea(input: { rawIdea?: string; sourcePath?: string }) {
	let sourcePath = input.sourcePath;
	let title: string;
	let rawIdea: string;
	let slug: string;

	if (sourcePath) {
		const content = fs.readFileSync(sourcePath, 'utf8');
		title = titleFromContent(content, path.basename(sourcePath, path.extname(sourcePath)));
		rawIdea = content.match(/## Raw idea\n([\s\S]*?)(\n## |$)/)?.[1]?.trim() || content;
		slug = path.basename(sourcePath, path.extname(sourcePath));
	} else if (input.rawIdea) {
		rawIdea = input.rawIdea.trim();
		title = inferTitle(rawIdea);
		slug = slugify(title);
		sourcePath = path.join(IDEA_ROOT, 'inbox', `${slug}.md`);
		if (!fs.existsSync(sourcePath)) {
			createRawIdea(rawIdea);
		}
	} else {
		throw new Error('No source idea provided');
	}

	const incubatedPath = path.join(IDEA_ROOT, 'incubating', `${slug}.md`);
	ensureDir(path.dirname(incubatedPath));
	fs.writeFileSync(incubatedPath, buildIncubatedMarkdown(title, rawIdea), 'utf8');

	return readIdeaFile('incubating', incubatedPath);
}

export function promoteToImplementing(sourcePath: string) {
	const content = fs.readFileSync(sourcePath, 'utf8');
	const title = titleFromContent(content, path.basename(sourcePath, path.extname(sourcePath)));
	const slug = path.basename(sourcePath, path.extname(sourcePath));
	const implementingPath = path.join(IDEA_ROOT, 'implementing', `${slug}.md`);
	ensureDir(path.dirname(implementingPath));
	fs.writeFileSync(implementingPath, buildImplementationMarkdown(title, content), 'utf8');
	return readIdeaFile('implementing', implementingPath);
}

export function getIncubatorSnapshot(): IncubatorSnapshot {
	const stageKeys = Object.keys(STAGE_CONFIG) as IdeaStage[];
	const stages = stageKeys.map((key) => {
		const ideas = listStageIdeas(key);
		return {
			key,
			label: STAGE_CONFIG[key].label,
			description: STAGE_CONFIG[key].description,
			count: ideas.length,
			ideas
		};
	});

	const allIdeas = stages.flatMap((stage) => stage.ideas);
	const lastUpdated = allIdeas.length
		? allIdeas.map((idea) => idea.updatedAt).sort((a, b) => +new Date(b) - +new Date(a))[0]
		: null;

	return {
		generatedAt: new Date().toISOString(),
		root: IDEA_ROOT,
		stages,
		stats: {
			totalIdeas: allIdeas.length,
			stageCount: stages.length,
			lastUpdated
		}
	};
}
