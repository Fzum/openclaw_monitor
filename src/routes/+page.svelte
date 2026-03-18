<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const serverMonitor = $derived(data.monitor);
	let liveMonitor = $state<PageData['monitor'] | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let lastRefreshMode = $state<'server-load' | 'live-api'>('server-load');
	const monitor = $derived(liveMonitor ?? serverMonitor);

	const statusItems = $derived.by(() =>
		monitor.statusSummary.map((line) => {
			const [label, ...rest] = line.split('│').map((part) => part.trim()).filter(Boolean);
			return {
				label,
				value: rest.join(' · ') || label
			};
		})
	);

	async function refresh() {
		loading = true;
		error = null;

		try {
			const response = await fetch('/api/monitor');
			if (!response.ok) {
				throw new Error(`Refresh failed with ${response.status}`);
			}

			liveMonitor = await response.json();
			lastRefreshMode = 'live-api';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown refresh error';
		} finally {
			loading = false;
		}
	}

	function formatSource(source: string) {
		return source.slice(0, 1).toUpperCase() + source.slice(1);
	}
</script>

<svelte:head>
	<title>OpenClaw Monitor</title>
</svelte:head>

<div class="shell">
	<div class="ambient ambient-left"></div>
	<div class="ambient ambient-right"></div>

	<header class="hero">
		<div class="hero-copy">
			<p class="eyebrow">OpenClaw runtime monitor</p>
			<h1>See what your OpenClaw install is doing without shipping your machine into git.</h1>
			<p class="lede">
				This dashboard reads local OpenClaw files at runtime, sanitizes sensitive config fields,
				and gives you a clean live surface for the installation, workspace, skills, jobs, and
				status output.
			</p>
		</div>

		<div class="hero-panel">
			<div>
				<span class="kicker">Host</span>
				<strong>{monitor.hostname}</strong>
			</div>
			<div>
				<span class="kicker">Generated</span>
				<strong>{monitor.generatedAt}</strong>
			</div>
			<div>
				<span class="kicker">Refresh mode</span>
				<strong>{lastRefreshMode === 'server-load' ? 'Initial SSR snapshot' : 'Live API snapshot'}</strong>
			</div>
			<button class="refresh" onclick={refresh} disabled={loading}>
				{#if loading}
					Refreshing...
				{:else}
					Refresh live data
				{/if}
			</button>
		</div>
	</header>

	{#if error}
		<section class="feedback error">
			<strong>Refresh error</strong>
			<p>{error}</p>
		</section>
	{/if}

	<main class="dashboard">
		<section class="grid metrics-grid">
			{#each monitor.sections as section}
				<article class="panel metric-panel">
					<div class="panel-header">
						<div>
							<p class="section-tag">{section.title}</p>
							<h2>{section.description}</h2>
						</div>
					</div>

					<div class="metric-list">
						{#each section.items as item}
							<div class="metric-row">
								<div>
									<p>{item.label}</p>
									{#if item.detail}
										<span>{item.detail}</span>
									{/if}
								</div>
								<strong>{item.value}</strong>
							</div>
						{/each}
					</div>
				</article>
			{/each}
		</section>

		<section class="grid detail-grid">
			<article class="panel wide-panel">
				<div class="panel-header split-header">
					<div>
						<p class="section-tag">Status snapshot</p>
						<h2>What `openclaw status` is reporting right now</h2>
					</div>
					<p class="muted">Fast enough for dev mode, safe enough for a local tunnel.</p>
				</div>

				{#if statusItems.length}
					<div class="status-grid">
						{#each statusItems as item}
							<div class="status-card">
								<span>{item.label}</span>
								<strong>{item.value}</strong>
							</div>
						{/each}
					</div>
				{:else}
					<div class="empty-state">
						<strong>No status output was parsed.</strong>
						<p>OpenClaw may be unavailable, or the status format changed.</p>
					</div>
				{/if}
			</article>

			<article class="panel side-panel">
				<div class="panel-header">
					<div>
						<p class="section-tag">Runtime paths</p>
						<h2>Where the monitor is reading from</h2>
					</div>
				</div>

				<div class="source-list">
					{#each monitor.sources as source}
						<div class="source-row">
							<div>
								<p>{source.label}</p>
								<code>{source.path}</code>
							</div>
							<span class:ok={source.exists} class:missing={!source.exists}>
								{source.exists ? 'present' : 'missing'}
							</span>
						</div>
					{/each}
				</div>
			</article>
		</section>

		<section class="grid lower-grid">
			<article class="panel skills-panel">
				<div class="panel-header split-header">
					<div>
						<p class="section-tag">Installed skills</p>
						<h2>{monitor.skills.length} skills discovered across workspace, builtins, and extensions</h2>
					</div>
					<p class="muted">Perfect for answering “what can this install actually do?”</p>
				</div>

				<div class="skills-cloud">
					{#each monitor.skills as skill}
						<div class="skill-chip">
							<strong>{skill.name}</strong>
							<span>{formatSource(skill.source)}</span>
						</div>
					{/each}
				</div>
			</article>

			<article class="panel cron-panel">
				<div class="panel-header">
					<div>
						<p class="section-tag">Automation</p>
						<h2>Cron jobs and recent state</h2>
					</div>
				</div>

				{#if monitor.cronJobs.length}
					<div class="cron-list">
						{#each monitor.cronJobs as job}
							<div class="cron-row">
								<div>
									<p>{job.name}</p>
									<span>{job.schedule}</span>
								</div>
								<div class="cron-meta">
									<strong>{job.status}</strong>
									<small>{job.lastRun}</small>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<div class="empty-state">
						<strong>No scheduled jobs found.</strong>
						<p>Add or enable OpenClaw cron jobs and they will show up here automatically.</p>
					</div>
				{/if}
			</article>
		</section>

		<section class="panel config-panel">
			<div class="panel-header split-header">
				<div>
					<p class="section-tag">Sanitized config</p>
					<h2>Safe-to-display OpenClaw config snapshot</h2>
				</div>
				<p class="muted">Secret-looking fields are redacted before they reach the UI.</p>
			</div>

			<pre>{JSON.stringify(monitor.sanitizedConfig, null, 2)}</pre>
		</section>
	</main>
</div>

<style>
	:global(body) {
		margin: 0;
		font-family:
			Inter,
			ui-sans-serif,
			system-ui,
			-apple-system,
			BlinkMacSystemFont,
			'Segoe UI',
			sans-serif;
		background:
			radial-gradient(circle at top left, rgba(16, 185, 129, 0.14), transparent 28%),
			radial-gradient(circle at top right, rgba(14, 165, 233, 0.12), transparent 24%),
			#06110f;
		color: #e6f5ef;
	}

	:global(*) {
		box-sizing: border-box;
	}

	.shell {
		position: relative;
		min-height: 100dvh;
		padding: 32px;
		overflow: hidden;
	}

	.ambient {
		position: fixed;
		width: 28rem;
		height: 28rem;
		border-radius: 999px;
		filter: blur(90px);
		opacity: 0.34;
		pointer-events: none;
	}

	.ambient-left {
		left: -10rem;
		top: 10rem;
		background: rgba(16, 185, 129, 0.22);
	}

	.ambient-right {
		right: -8rem;
		top: -6rem;
		background: rgba(56, 189, 248, 0.2);
	}

	.hero,
	.panel {
		position: relative;
		backdrop-filter: blur(20px);
		background: rgba(6, 17, 15, 0.76);
		border: 1px solid rgba(216, 245, 234, 0.08);
		box-shadow:
			0 20px 60px rgba(0, 0, 0, 0.28),
			inset 0 1px 0 rgba(255, 255, 255, 0.06);
	}

	.hero {
		display: grid;
		grid-template-columns: 1.3fr 0.9fr;
		gap: 24px;
		max-width: 1400px;
		margin: 0 auto 24px;
		padding: 28px;
		border-radius: 32px;
	}

	.hero-copy h1 {
		margin: 0;
		max-width: 12ch;
		font-size: clamp(2.6rem, 7vw, 5.8rem);
		line-height: 0.94;
		letter-spacing: -0.06em;
	}

	.eyebrow,
	.section-tag,
	.kicker {
		margin: 0 0 12px;
		font-size: 0.8rem;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: #8ad8bd;
	}

	.lede,
	.muted,
	.metric-row span,
	.source-row code,
	.cron-row span,
	.cron-row small,
	.empty-state p {
		color: rgba(213, 234, 225, 0.72);
	}

	.lede {
		max-width: 62ch;
		font-size: 1.02rem;
		line-height: 1.7;
	}

	.hero-panel {
		display: grid;
		align-content: space-between;
		gap: 18px;
		padding: 20px;
		border-radius: 24px;
		background: linear-gradient(180deg, rgba(18, 37, 33, 0.88), rgba(9, 20, 18, 0.82));
		border: 1px solid rgba(255, 255, 255, 0.06);
	}

	.hero-panel strong,
	.status-card strong,
	.metric-row strong,
	.cron-meta strong,
	.skill-chip strong {
		display: block;
		font-size: 1rem;
		color: #f1faf6;
	}

	.refresh {
		padding: 14px 16px;
		border-radius: 16px;
		border: 1px solid rgba(125, 211, 179, 0.2);
		background: linear-gradient(180deg, rgba(22, 163, 74, 0.34), rgba(8, 89, 51, 0.5));
		color: #effcf5;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
		transition:
			transform 160ms ease,
			border-color 160ms ease,
			background 160ms ease;
	}

	.refresh:hover:enabled {
		transform: translateY(-1px);
		border-color: rgba(167, 243, 208, 0.42);
	}

	.refresh:active:enabled {
		transform: translateY(0) scale(0.99);
	}

	.refresh:disabled {
		opacity: 0.7;
		cursor: progress;
	}

	.feedback {
		max-width: 1400px;
		margin: 0 auto 24px;
		padding: 18px 20px;
		border-radius: 22px;
	}

	.feedback.error {
		background: rgba(127, 29, 29, 0.44);
		border: 1px solid rgba(248, 113, 113, 0.24);
	}

	.dashboard {
		max-width: 1400px;
		margin: 0 auto;
		display: grid;
		gap: 24px;
	}

	.grid {
		display: grid;
		gap: 24px;
	}

	.metrics-grid {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.detail-grid {
		grid-template-columns: 1.35fr 0.9fr;
	}

	.lower-grid {
		grid-template-columns: 1.25fr 1fr;
	}

	.panel {
		padding: 24px;
		border-radius: 30px;
	}

	.panel-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 18px;
	}

	.panel-header h2 {
		margin: 0;
		font-size: 1.15rem;
		line-height: 1.3;
	}

	.split-header {
		align-items: end;
	}

	.metric-list,
	.source-list,
	.cron-list {
		display: grid;
		gap: 12px;
	}

	.metric-row,
	.source-row,
	.cron-row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 12px;
		padding: 14px 0;
		border-top: 1px solid rgba(199, 242, 224, 0.08);
	}

	.metric-row:first-child,
	.source-row:first-child,
	.cron-row:first-child {
		border-top: none;
		padding-top: 0;
	}

	.metric-row p,
	.source-row p,
	.cron-row p,
	.status-card span,
	.skill-chip span {
		margin: 0;
	}

	.status-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}

	.status-card,
	.skill-chip {
		padding: 18px;
		border-radius: 22px;
		background: rgba(14, 27, 24, 0.9);
		border: 1px solid rgba(210, 247, 234, 0.08);
	}

	.skills-cloud {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.skill-chip {
		min-width: 120px;
	}

	.cron-meta {
		text-align: right;
	}

	.source-row code,
	pre,
	.cron-row small,
	.kicker,
	.status-card span {
		font-family:
			'JetBrains Mono',
			'Fira Code',
			ui-monospace,
			SFMono-Regular,
			Menlo,
			monospace;
	}

	.source-row span,
	.ok,
	.missing {
		align-self: start;
		padding: 6px 10px;
		border-radius: 999px;
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	.ok {
		background: rgba(16, 185, 129, 0.14);
		color: #9dedcd;
	}

	.missing {
		background: rgba(248, 113, 113, 0.12);
		color: #feb2b2;
	}

	.empty-state {
		padding: 24px;
		border-radius: 24px;
		background: rgba(13, 24, 21, 0.9);
		border: 1px dashed rgba(207, 240, 228, 0.12);
	}

	.empty-state strong {
		display: block;
		margin-bottom: 8px;
	}

	.config-panel pre {
		margin: 0;
		padding: 20px;
		border-radius: 22px;
		max-height: 36rem;
		overflow: auto;
		background: rgba(4, 10, 9, 0.92);
		border: 1px solid rgba(206, 245, 228, 0.08);
		color: #c6f7dd;
		font-size: 0.86rem;
		line-height: 1.65;
	}

	@media (max-width: 1100px) {
		.hero,
		.metrics-grid,
		.detail-grid,
		.lower-grid,
		.status-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 720px) {
		.shell {
			padding: 16px;
		}

		.hero,
		.panel {
			padding: 18px;
			border-radius: 24px;
		}

		.hero-copy h1 {
			max-width: none;
			font-size: clamp(2.2rem, 12vw, 3.4rem);
		}

		.metric-row,
		.source-row,
		.cron-row {
			grid-template-columns: 1fr;
		}

		.cron-meta {
			text-align: left;
		}
	}
</style>
