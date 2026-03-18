import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

type MonitorSource = {
	label: string;
	path: string;
	exists: boolean;
};

type MonitorMetric = {
	label: string;
	value: string;
	detail?: string;
};

type MonitorSection = {
	title: string;
	description: string;
	items: MonitorMetric[];
};

type SkillEntry = {
	name: string;
	source: string;
	location: string;
};

type CronJobSummary = {
	id: string;
	name: string;
	enabled: boolean;
	schedule: string;
	target: string;
	lastRun: string;
	status: string;
};

export type OpenClawMonitorSnapshot = {
	generatedAt: string;
	hostname: string;
	runtime: {
		home: string;
		workspace: string;
		nodeVersion: string;
		platform: string;
	};
	sources: MonitorSource[];
	sections: MonitorSection[];
	skills: SkillEntry[];
	cronJobs: CronJobSummary[];
	statusSummary: string[];
	sanitizedConfig: Record<string, JsonValue>;
	rawCounts: {
		memoryFiles: number;
		workspaceEntries: number;
		credentialFiles: number;
	};
};

const SECRET_PATTERNS = [
	/token/i,
	/secret/i,
	/password/i,
	/api[-_]?key/i,
	/auth/i,
	/botToken/i,
	/cookie/i,
	/credential/i
];

const DEFAULT_HOME = process.env.OPENCLAW_HOME || '/root/.openclaw';
const DEFAULT_WORKSPACE = process.env.OPENCLAW_WORKSPACE || path.join(DEFAULT_HOME, 'workspace');

function fileExists(filePath: string): boolean {
	return fs.existsSync(filePath);
}

function readJson(filePath: string): Record<string, JsonValue> {
	return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, JsonValue>;
}

function sanitizeValue(key: string, value: JsonValue): JsonValue {
	if (SECRET_PATTERNS.some((pattern) => pattern.test(key))) {
		return '[redacted]';
	}

	if (Array.isArray(value)) {
		return value.map((entry) => sanitizeValue(key, entry));
	}

	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value).map(([childKey, childValue]) => [childKey, sanitizeValue(childKey, childValue)])
		);
	}

	return value;
}

function listDirectories(basePath: string): string[] {
	if (!fileExists(basePath)) return [];

	return fs
		.readdirSync(basePath, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => path.join(basePath, entry.name));
}

function countFiles(basePath: string, matcher?: (filePath: string) => boolean): number {
	if (!fileExists(basePath)) return 0;

	let count = 0;
	const stack = [basePath];

	while (stack.length) {
		const current = stack.pop();
		if (!current) continue;

		for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
			const fullPath = path.join(current, entry.name);
			if (entry.isDirectory()) {
				stack.push(fullPath);
				continue;
			}

			if (!matcher || matcher(fullPath)) {
				count += 1;
			}
		}
	}

	return count;
}

function runStatusCommand(home: string): string {
	try {
		return execSync('openclaw status', {
			encoding: 'utf8',
			env: {
				...process.env,
				HOME: process.env.HOME || '/root',
				OPENCLAW_HOME: home
			},
			stdio: ['ignore', 'pipe', 'pipe']
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return `openclaw status unavailable: ${message}`;
	}
}

function parseStatusSummary(statusText: string): string[] {
	return statusText
		.split('\n')
		.map((line) => line.trim())
		.filter((line) =>
			line.startsWith('│ Dashboard') ||
			line.startsWith('│ OS') ||
			line.startsWith('│ Channel') ||
			line.startsWith('│ Update') ||
			line.startsWith('│ Gateway') ||
			line.startsWith('│ Gateway service') ||
			line.startsWith('│ Agents') ||
			line.startsWith('│ Memory') ||
			line.startsWith('│ Heartbeat') ||
			line.startsWith('│ Sessions')
		)
		.map((line) => line.replace(/^│\s*/, '').replace(/\s*│$/, ''));
}

function detectSkills(workspace: string): SkillEntry[] {
	const skillRoots = [
		{ source: 'workspace', root: path.join(workspace, 'skills') },
		{ source: 'builtin', root: '/usr/lib/node_modules/openclaw/skills' },
		{ source: 'extensions', root: '/usr/lib/node_modules/openclaw/extensions' }
	];

	const results: SkillEntry[] = [];

	for (const { source, root } of skillRoots) {
		if (!fileExists(root)) continue;

		if (source === 'extensions') {
			for (const extensionDir of listDirectories(root)) {
				const skillsDir = path.join(extensionDir, 'skills');
				for (const skillDir of listDirectories(skillsDir)) {
					const skillFile = path.join(skillDir, 'SKILL.md');
					if (!fileExists(skillFile)) continue;
					results.push({
						name: path.basename(skillDir),
						source,
						location: skillFile
					});
				}
			}
			continue;
		}

		for (const skillDir of listDirectories(root)) {
			const skillFile = path.join(skillDir, 'SKILL.md');
			if (!fileExists(skillFile)) continue;
			results.push({
				name: path.basename(skillDir),
				source,
				location: skillFile
			});
		}
	}

	return results.sort((a, b) => a.name.localeCompare(b.name));
}

function summarizeCronJobs(home: string): CronJobSummary[] {
	const cronPath = path.join(home, 'cron', 'jobs.json');
	if (!fileExists(cronPath)) return [];

	const json = readJson(cronPath);
	const jobs = Array.isArray(json.jobs) ? json.jobs : [];

	return jobs.map((job) => {
		const record = job as Record<string, JsonValue>;
		const schedule = (record.schedule || {}) as Record<string, JsonValue>;
		const state = (record.state || {}) as Record<string, JsonValue>;
		const delivery = (record.delivery || {}) as Record<string, JsonValue>;

		return {
			id: String(record.id || 'unknown'),
			name: String(record.name || 'Unnamed job'),
			enabled: Boolean(record.enabled),
			schedule:
				schedule.kind === 'cron'
					? `${String(schedule.expr || 'n/a')} · ${String(schedule.tz || 'UTC')}`
					: String(schedule.kind || 'unknown'),
			target: `${String(record.sessionTarget || 'unknown')} · ${String(delivery.mode || 'none')}`,
			lastRun: state.lastRunAtMs ? new Date(Number(state.lastRunAtMs)).toISOString() : 'not yet',
			status: String(state.lastStatus || state.lastRunStatus || 'unknown')
		};
	});
}

export function getOpenClawMonitorSnapshot(): OpenClawMonitorSnapshot {
	const home = DEFAULT_HOME;
	const workspace = DEFAULT_WORKSPACE;
	const configPath = path.join(home, 'openclaw.json');
	const workspaceStatePath = path.join(workspace, '.openclaw', 'workspace-state.json');
	const devicesPath = path.join(home, 'devices', 'paired.json');
	const config = fileExists(configPath) ? readJson(configPath) : {};
	const sanitizedConfig = sanitizeValue('root', config) as Record<string, JsonValue>;
	const cronJobs = summarizeCronJobs(home);
	const skills = detectSkills(workspace);
	const statusText = runStatusCommand(home);
	const statusSummary = parseStatusSummary(statusText);
	const memoryDir = path.join(workspace, 'memory');
	const credentialsDir = path.join(home, 'credentials');
	const workspaceEntryCount = fileExists(workspace) ? fs.readdirSync(workspace).length : 0;
	const pairedDevices = fileExists(devicesPath)
		? (((readJson(devicesPath).devices as JsonValue[]) || []).length ?? 0)
		: 0;

	const meta = (config.meta || {}) as Record<string, JsonValue>;
	const agents = ((config.agents || {}) as Record<string, JsonValue>).defaults as Record<string, JsonValue> | undefined;
	const model = agents?.model as Record<string, JsonValue> | undefined;
	const gateway = config.gateway as Record<string, JsonValue> | undefined;
	const channels = (config.channels || {}) as Record<string, JsonValue>;
	const acp = (config.acp || {}) as Record<string, JsonValue>;
	const tools = (config.tools || {}) as Record<string, JsonValue>;

	const sections: MonitorSection[] = [
		{
			title: 'Runtime',
			description: 'Core OpenClaw installation facts for the current machine.',
			items: [
				{ label: 'Install version', value: String(meta.lastTouchedVersion || 'unknown') },
				{ label: 'Default model', value: String(model?.primary || 'unknown') },
				{ label: 'ACP backend', value: String(acp.backend || 'disabled'), detail: `default agent: ${String(acp.defaultAgent || 'n/a')}` },
				{ label: 'Gateway mode', value: String(gateway?.mode || 'unknown'), detail: `bind: ${String(gateway?.bind || 'unknown')} · port: ${String(gateway?.port || 'unknown')}` },
				{ label: 'Tool profile', value: String(tools.profile || 'unknown') }
			]
		},
		{
			title: 'Workspace',
			description: 'What the monitor can discover from the local OpenClaw workspace.',
			items: [
				{ label: 'Workspace root', value: workspace },
				{ label: 'Top-level entries', value: String(workspaceEntryCount) },
				{ label: 'Memory files', value: String(countFiles(memoryDir, (filePath) => filePath.endsWith('.md'))) },
				{ label: 'Workspace state', value: fileExists(workspaceStatePath) ? 'present' : 'missing' }
			]
		},
		{
			title: 'Channels and devices',
			description: 'High-level connectivity, without exposing secrets or tokens.',
			items: [
				...Object.entries(channels).map(([name, value]) => {
					const record = (value || {}) as Record<string, JsonValue>;
					return {
						label: name,
						value: record.enabled ? 'enabled' : 'disabled',
						detail: `streaming: ${String(record.streaming || 'n/a')}`
					};
				}),
				{ label: 'Paired devices', value: String(pairedDevices), detail: 'discovered from local device state' }
			]
		},
		{
			title: 'Automation',
			description: 'Scheduled jobs discovered from the local cron state.',
			items: [
				{ label: 'Scheduled jobs', value: String(cronJobs.length) },
				{ label: 'Healthy jobs', value: String(cronJobs.filter((job) => job.status === 'ok').length) },
				{ label: 'Credential files', value: String(countFiles(credentialsDir)) },
				{ label: 'Discovered skills', value: String(skills.length) }
			]
		}
	];

	return {
		generatedAt: new Date().toISOString(),
		hostname: fs.existsSync('/etc/hostname') ? fs.readFileSync('/etc/hostname', 'utf8').trim() : 'unknown-host',
		runtime: {
			home,
			workspace,
			nodeVersion: process.version,
			platform: `${process.platform} ${process.arch}`
		},
		sources: [
			{ label: 'OpenClaw config', path: configPath, exists: fileExists(configPath) },
			{ label: 'Workspace state', path: workspaceStatePath, exists: fileExists(workspaceStatePath) },
			{ label: 'Cron jobs', path: path.join(home, 'cron', 'jobs.json'), exists: fileExists(path.join(home, 'cron', 'jobs.json')) },
			{ label: 'Paired devices', path: devicesPath, exists: fileExists(devicesPath) }
		],
		sections,
		skills,
		cronJobs,
		statusSummary,
		sanitizedConfig,
		rawCounts: {
			memoryFiles: countFiles(memoryDir, (filePath) => filePath.endsWith('.md')),
			workspaceEntries: workspaceEntryCount,
			credentialFiles: countFiles(credentialsDir)
		}
	};
}
