<script lang="ts">
	import type { PageData } from './$types';

	type Incubator = PageData['incubator'];
	type IdeaCard = Incubator['stages'][number]['ideas'][number];

	let { data }: { data: PageData } = $props();

	function defaultSelected(snapshot: Incubator) {
		return snapshot.stages[1]?.ideas[0] ?? snapshot.stages[0]?.ideas[0] ?? snapshot.stages[2]?.ideas[0] ?? null;
	}

	let incubator = $state<Incubator>(data.incubator);
	let rawIdea = $state('');
	let isSubmitting = $state(false);
	let status = $state<'idle' | 'capturing' | 'incubating' | 'promoting' | 'success' | 'error'>('idle');
	let statusMessage = $state('');
	let selectedIdea = $state<IdeaCard | null>(defaultSelected(data.incubator));
	let spotlight = $state<{ title: string; body: string } | null>(null);

	const totalIdeas = $derived(incubator.stats.totalIdeas);
	const stageLabels = $derived(incubator.stages.map((stage) => stage.label));
	const implementingIdeas = $derived(incubator.stages.find((stage) => stage.key === 'implementing')?.ideas ?? []);
	const incubatingIdeas = $derived(incubator.stages.find((stage) => stage.key === 'incubating')?.ideas ?? []);

	function setSnapshot(snapshot: Incubator) {
		incubator = snapshot;

		const freshSelected = snapshot.stages
			.flatMap((stage) => stage.ideas)
			.find((idea) => idea.path === selectedIdea?.path);

		selectedIdea = freshSelected ?? defaultSelected(snapshot);
	}

	async function postIncubator(payload: Record<string, string>) {
		const response = await fetch('/api/incubator', {
			method: 'POST',
			headers: {
				'content-type': 'application/json'
			},
			body: JSON.stringify(payload)
		});

		const result = await response.json();
		if (!response.ok) {
			throw new Error(result.error || `Request failed with ${response.status}`);
		}

		return result;
	}

	async function incubateFreshIdea() {
		if (!rawIdea.trim() || isSubmitting) return;

		isSubmitting = true;
		status = 'capturing';
		statusMessage = 'Dropping the raw spark into the inbox…';
		spotlight = {
			title: 'Raw signal captured',
			body: 'The board is creating a markdown artifact first so the original thought stays preserved.'
		};

		try {
			const capture = await postIncubator({ action: 'capture', rawIdea });
			setSnapshot(capture.snapshot);
			selectedIdea = capture.created;

			status = 'incubating';
			statusMessage = 'Running an incubation pass to turn the spark into a sharper concept…';
			await new Promise((resolve) => setTimeout(resolve, 900));

			const incubated = await postIncubator({ action: 'incubate', sourcePath: capture.created.path });
			setSnapshot(incubated.snapshot);
			selectedIdea = incubated.created;
			spotlight = {
				title: incubated.created.title,
				body: 'The prototype promoted the idea into a structured concept with problem framing, MVP shape, and next steps.'
			};
			status = 'success';
			statusMessage = 'Done. Your raw idea now has an incubating spec.';
			rawIdea = '';
		} catch (error) {
			status = 'error';
			statusMessage = error instanceof Error ? error.message : 'Incubation failed.';
		} finally {
			isSubmitting = false;
		}
	}

	async function promoteIdea(idea: IdeaCard) {
		if (isSubmitting) return;

		isSubmitting = true;
		status = 'promoting';
		statusMessage = `Promoting “${idea.title}” into implementation planning…`;

		try {
			const promoted = await postIncubator({ action: 'promote', sourcePath: idea.path });
			setSnapshot(promoted.snapshot);
			selectedIdea = promoted.created;
			spotlight = {
				title: promoted.created.title,
				body: 'This one crossed the line from “interesting” into “let’s build it,” with milestones and a first coding step.'
			};
			status = 'success';
			statusMessage = 'Implementation plan created.';
		} catch (error) {
			status = 'error';
			statusMessage = error instanceof Error ? error.message : 'Promotion failed.';
		} finally {
			isSubmitting = false;
		}
	}

	function formatStageKey(key: string) {
		return key.slice(0, 1).toUpperCase() + key.slice(1);
	}

	function formatRelative(iso: string) {
		const diff = Date.now() - new Date(iso).getTime();
		const minutes = Math.round(diff / 1000 / 60);
		if (minutes < 1) return 'just now';
		if (minutes < 60) return `${minutes}m ago`;
		const hours = Math.round(minutes / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.round(hours / 24);
		return `${days}d ago`;
	}
</script>

<svelte:head>
	<title>Idea Incubator</title>
	<meta
		name="description"
		content="A filesystem-backed SvelteKit prototype that turns rough ideas into incubating concepts and implementation plans."
	/>
</svelte:head>

<div class="relative min-h-[100dvh] overflow-hidden px-4 py-4 text-[var(--color-ink)] sm:px-6 lg:px-8">
	<div class="pointer-events-none fixed inset-0 grid-fade opacity-50"></div>
	<div class="pointer-events-none fixed -left-24 top-24 h-80 w-80 rounded-full bg-[rgba(86,197,126,0.18)] blur-[100px]"></div>
	<div class="pointer-events-none fixed right-0 top-0 h-96 w-96 rounded-full bg-[rgba(241,214,177,0.09)] blur-[120px]"></div>

	<div class="relative mx-auto flex w-full max-w-[1880px] flex-col gap-6">
		<section class="glass-panel noise-overlay relative overflow-hidden rounded-[2rem] px-5 py-5 sm:px-7 sm:py-6 lg:px-8 lg:py-7">
			<div class="grid gap-6 xl:grid-cols-[1.35fr_0.65fr] xl:items-end">
				<div class="space-y-4">
					<div class="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">
						<span class="h-2 w-2 rounded-full bg-[var(--color-accent)] animate-pulse"></span>
						Idea Incubator
					</div>

					<div class="max-w-4xl space-y-3">
						<h1 class="max-w-[14ch] text-balance text-4xl font-semibold tracking-[-0.055em] text-white sm:text-5xl lg:text-6xl 2xl:text-[4.5rem]">
							Turn stray sparks into buildable systems.
						</h1>
						<p class="max-w-[78ch] text-sm leading-7 text-white/70 sm:text-base lg:text-[1.02rem]">
							A local-first idea lab for messy notes, sharper concepts, and real implementation plans. The board reads your actual folders, preserves the raw capture, and turns the path from intuition to execution into something you can actually work inside.
						</p>
					</div>

					<div class="flex flex-wrap items-center gap-3">
						<a href="#workspace" class="group inline-flex items-center gap-3 rounded-full border border-[rgba(151,240,184,0.22)] bg-[rgba(94,176,117,0.16)] px-5 py-3 text-sm font-medium text-white transition duration-300 hover:-translate-y-[1px] hover:border-[rgba(151,240,184,0.4)] hover:bg-[rgba(94,176,117,0.24)]">
							Open workspace
							<span class="transition duration-300 group-hover:translate-x-1">→</span>
						</a>
						<div class="text-sm text-white/45">{stageLabels.join(' · ')}</div>
					</div>
				</div>

				<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
					<div class="glass-panel rounded-[1.75rem] border border-white/8 p-5">
						<div class="mb-3 flex items-center justify-between text-xs uppercase tracking-[0.22em] text-white/45">
							<span>System pulse</span>
							<span>{totalIdeas} ideas</span>
						</div>
						<div class="space-y-3">
							<div class="rounded-[1.25rem] border border-white/8 bg-black/20 p-4">
								<div class="mb-2 flex items-center justify-between text-sm text-white/60">
									<span>Latest update</span>
									<span>{incubator.stats.lastUpdated ? formatRelative(incubator.stats.lastUpdated) : 'fresh'}</span>
								</div>
								<div class="h-2 overflow-hidden rounded-full bg-white/8">
									<div class="h-full w-[68%] rounded-full bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-warm)] animate-pulse"></div>
								</div>
							</div>

							<div class="grid grid-cols-3 gap-3">
								{#each incubator.stages as stage}
									<div class="rounded-[1.2rem] border border-white/8 bg-white/[0.03] p-3">
										<div class="text-[10px] uppercase tracking-[0.18em] text-white/40">{formatStageKey(stage.key)}</div>
										<div class="mt-2 text-2xl font-semibold tracking-tight text-white">{stage.count}</div>
									</div>
								{/each}
							</div>
						</div>
					</div>

					<div class="glass-panel rounded-[1.75rem] border border-white/8 p-5">
						<div class="mb-4 flex items-center justify-between text-xs uppercase tracking-[0.22em] text-white/45">
							<span>Transformation loop</span>
							<span>Live</span>
						</div>
						<div class="space-y-3 text-sm text-white/75">
							<div class="flex items-center gap-3 rounded-[1rem] border border-white/8 bg-white/[0.03] p-3">
								<div class="h-9 w-9 rounded-full border border-white/10 bg-white/[0.04]"></div>
								<div>
									<div class="font-medium text-white">Capture the messy version first</div>
									<div class="text-white/45">Nothing gets lost before refinement begins.</div>
								</div>
							</div>
							<div class="flex items-center gap-3 rounded-[1rem] border border-white/8 bg-white/[0.03] p-3">
								<div class="h-9 w-9 rounded-full border border-[rgba(151,240,184,0.22)] bg-[rgba(151,240,184,0.12)]"></div>
								<div>
									<div class="font-medium text-white">Generate a concept spec</div>
									<div class="text-white/45">The app shapes problem, MVP, risks, and next steps.</div>
								</div>
							</div>
							<div class="flex items-center gap-3 rounded-[1rem] border border-white/8 bg-white/[0.03] p-3">
								<div class="h-9 w-9 rounded-full border border-[rgba(241,214,177,0.22)] bg-[rgba(241,214,177,0.12)]"></div>
								<div>
									<div class="font-medium text-white">Promote the winners</div>
									<div class="text-white/45">Implementation plans appear when the idea has real pull.</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>

		<section id="workspace" class="grid w-full gap-6 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
			<aside class="glass-panel rounded-[2rem] p-4 sm:p-6 xl:sticky xl:top-4">
				<div class="mb-6 space-y-3">
					<div class="min-w-0">
						<div class="mb-2 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">Quick capture</div>
						<h2 class="text-2xl font-semibold tracking-tight text-white">Drop in a raw idea and watch it gain shape.</h2>
					</div>
					<div class="inline-flex max-w-full items-center rounded-full border border-white/8 bg-white/[0.03] px-3 py-1.5 text-[11px] tracking-[0.02em] text-white/42">
						<span class="mr-2 uppercase tracking-[0.18em] text-white/28">Root</span>
						<span class="max-w-[min(70vw,34rem)] overflow-hidden text-ellipsis whitespace-nowrap">{incubator.root}</span>
					</div>
				</div>

				<div class="space-y-5">
					<div class="space-y-4">
						<label class="block text-sm font-medium text-white/80" for="rawIdea">Raw idea</label>
						<textarea
							id="rawIdea"
							bind:value={rawIdea}
							rows="10"
							placeholder="A local-first product cockpit that watches my GitHub, inbox, and calendar, then surfaces what actually deserves attention today..."
							class="min-h-[260px] w-full rounded-[1.5rem] border border-white/10 bg-black/20 px-5 py-4 text-sm leading-7 text-white outline-none transition duration-300 placeholder:text-white/25 focus:border-[rgba(151,240,184,0.34)] focus:bg-black/28"
						></textarea>

						<div class="flex flex-wrap items-center gap-3">
							<button
								onclick={incubateFreshIdea}
								disabled={!rawIdea.trim() || isSubmitting}
								class="inline-flex items-center gap-3 rounded-full border border-[rgba(151,240,184,0.22)] bg-[rgba(94,176,117,0.16)] px-5 py-3 text-sm font-medium text-white transition duration-300 hover:-translate-y-[1px] hover:border-[rgba(151,240,184,0.4)] disabled:cursor-not-allowed disabled:opacity-45"
							>
								{#if status === 'capturing' || status === 'incubating'}
									<span class="inline-flex h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
								{/if}
								Incubate this idea
							</button>
							<div class="text-sm text-white/50">Preserve raw capture → create incubating spec</div>
						</div>
					</div>

					<div class="rounded-[1.5rem] border border-white/10 bg-black/20 p-4">
						<div class="mb-3 flex items-center justify-between text-[11px] uppercase tracking-[0.22em] text-white/40">
							<span>Transformation</span>
							<span>{status}</span>
						</div>
						<div class="space-y-3 text-sm text-white/65">
							<div class={`rounded-[1.1rem] border p-3 transition duration-700 ${status === 'capturing' || status === 'incubating' ? 'border-white/15 bg-white/[0.05]' : 'border-white/8 bg-black/15'}`}>
								<div class="mb-1 text-[11px] uppercase tracking-[0.18em] text-white/35">Inbox artifact · raw.md</div>
								<div class="leading-6 text-white/75">{rawIdea.trim() ? `${rawIdea.trim().slice(0, 120)}${rawIdea.trim().length > 120 ? '…' : ''}` : 'Your unfiltered thought lands here first, exactly as captured.'}</div>
							</div>
							<div class="flex items-center gap-2 px-1 text-[11px] uppercase tracking-[0.24em] text-white/32">
								<span class="h-px flex-1 bg-current"></span>
								Transforming
								<span class="h-px flex-1 bg-current"></span>
							</div>
							<div class={`rounded-[1.1rem] border p-3 transition duration-700 ${status === 'success' ? 'border-[rgba(151,240,184,0.2)] bg-[rgba(151,240,184,0.08)]' : 'border-white/8 bg-black/15'}`}>
								<div class="mb-1 text-[11px] uppercase tracking-[0.18em] text-white/35">Incubating concept · spec.md</div>
								<div class="leading-6 text-white/75">{status === 'success' && spotlight ? spotlight.body : 'A sharper artifact appears here with a problem statement, MVP frame, stack hints, and next steps.'}</div>
							</div>
						</div>
						<div class="mt-4 rounded-[1.2rem] border border-white/8 bg-black/20 px-4 py-3 text-sm text-white/60 break-words">
							{statusMessage || 'The pipeline is visible because it mirrors the real file-backed flow underneath.'}
						</div>
					</div>
				</div>
			</aside>

			<div class="grid gap-6">
				<div class="glass-panel rounded-[2rem] p-4 sm:p-6 lg:p-8">
					<div class="mb-5 flex flex-wrap items-end justify-between gap-4">
						<div>
							<div class="mb-2 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">Board</div>
							<h2 class="text-2xl font-semibold tracking-tight text-white">Filesystem-backed lanes</h2>
						</div>
						<div class="text-sm text-white/45">All three stages visible at once</div>
					</div>

					<div class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
						{#each incubator.stages as stage, index}
							<div class="min-w-0 rounded-[1.6rem] border border-white/8 bg-black/15 p-3">
								<div class="mb-3 flex items-start justify-between gap-3 p-2">
									<div>
										<div class="text-[11px] uppercase tracking-[0.22em] text-white/35">Stage {index + 1}</div>
										<h3 class="mt-1 text-base font-medium text-white">{stage.label}</h3>
										<p class="mt-1 text-sm leading-6 text-white/45">{stage.description}</p>
									</div>
									<div class="rounded-full border border-white/10 px-3 py-1 text-xs text-white/55">{stage.count}</div>
								</div>

								<div class="space-y-3">
									{#if stage.ideas.length}
										{#each stage.ideas as idea}
											<button
												onclick={() => (selectedIdea = idea)}
												class={`group block w-full rounded-[1.35rem] border p-4 text-left transition duration-300 hover:-translate-y-[1px] ${selectedIdea?.path === idea.path ? 'border-[rgba(151,240,184,0.24)] bg-[rgba(151,240,184,0.08)]' : 'border-white/8 bg-white/[0.03] hover:border-white/15'}`}
											>
												<div class="mb-2 flex items-center justify-between gap-3">
													<div class="text-sm font-medium text-white">{idea.title}</div>
													<div class="text-[11px] uppercase tracking-[0.18em] text-white/35">{formatRelative(idea.updatedAt)}</div>
												</div>
												<div class="text-sm leading-6 text-white/52">{idea.summary}</div>
												<div class="mt-4 flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-white/32">
													<span>{formatStageKey(stage.key)}</span>
													<span class="transition duration-300 group-hover:translate-x-1">Inspect</span>
												</div>
											</button>
										{/each}
									{:else}
										<div class="rounded-[1.35rem] border border-dashed border-white/10 bg-white/[0.02] p-4 text-sm leading-6 text-white/35">Nothing here yet. The next strong idea can claim this lane.</div>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				</div>

				<div class="glass-panel rounded-[2rem] p-4 sm:p-6 lg:p-8">
					<div class="mb-5 flex flex-wrap items-end justify-between gap-4">
						<div>
							<div class="mb-2 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">Detail view</div>
							<h2 class="text-2xl font-semibold tracking-tight text-white">The selected artifact</h2>
						</div>
						{#if selectedIdea}
							<div class="rounded-full border border-white/10 px-4 py-2 text-xs uppercase tracking-[0.18em] text-white/40">{formatStageKey(selectedIdea.stage)}</div>
						{/if}
					</div>

					{#if selectedIdea}
						<div class="space-y-5">
							<div class="rounded-[1.5rem] border border-white/8 bg-black/20 p-5">
								<div class="mb-3 flex flex-wrap items-center justify-between gap-4">
									<div>
										<h3 class="text-xl font-medium tracking-tight text-white">{selectedIdea.title}</h3>
										<p class="mt-1 text-sm text-white/45">Updated {formatRelative(selectedIdea.updatedAt)}</p>
									</div>
									{#if selectedIdea.stage === 'incubating'}
										<button
											onclick={() => selectedIdea && promoteIdea(selectedIdea)}
											disabled={isSubmitting}
											class="inline-flex items-center gap-2 rounded-full border border-[rgba(241,214,177,0.2)] bg-[rgba(241,214,177,0.08)] px-4 py-2 text-sm text-white transition duration-300 hover:-translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45"
										>
											Promote to build plan
										</button>
									{/if}
								</div>

								<div class="rounded-[1.25rem] border border-white/8 bg-white/[0.03] px-4 py-3 text-sm leading-7 text-white/60">
									{selectedIdea.summary}
								</div>
							</div>

							<pre class="max-h-[620px] overflow-auto rounded-[1.5rem] border border-white/8 bg-[#060907] p-5 text-sm leading-7 text-[#dbe8df]">{selectedIdea.content}</pre>
						</div>
					{:else}
						<div class="rounded-[1.5rem] border border-dashed border-white/10 bg-white/[0.02] p-6 text-sm leading-7 text-white/40">
							Select an idea from the board to inspect the underlying markdown artifact.
						</div>
					{/if}
				</div>
			</div>
		</section>

		<section class="grid w-full gap-6 lg:grid-cols-[0.95fr_1.05fr]">
			<div class="glass-panel rounded-[2rem] p-4 sm:p-6 lg:p-8">
				<div class="mb-5 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">How this POC behaves</div>
				<div class="space-y-4 text-sm leading-7 text-white/65">
					<p>
						The landing experience borrows premium motion energy from your taste-skill direction, but the heart of the app is functional first: it reads the actual folder structure, writes markdown files, and lets promising concepts graduate into implementation artifacts.
					</p>
					<p>
						Right now the incubation pass uses a local server-side transformation engine so the localhost prototype stays self-contained. The shape is intentionally ready for a fuller model-backed prompt pipeline later.
					</p>
				</div>
			</div>

			<div class="glass-panel rounded-[2rem] p-4 sm:p-6 lg:p-8">
				<div class="mb-5 flex items-end justify-between gap-4">
					<div>
						<div class="mb-2 text-[11px] uppercase tracking-[0.24em] text-[var(--color-accent)]">What is already in motion</div>
						<h2 class="text-2xl font-semibold tracking-tight text-white">Existing ideas with the most immediate pull</h2>
					</div>
					<div class="text-sm text-white/40">{implementingIdeas.length} implementing · {incubatingIdeas.length} incubating</div>
				</div>

				<div class="grid gap-3 sm:grid-cols-2">
					{#each [...implementingIdeas, ...incubatingIdeas].slice(0, 4) as idea}
						<button
							onclick={() => (selectedIdea = idea)}
							class="rounded-[1.5rem] border border-white/8 bg-white/[0.03] p-4 text-left transition duration-300 hover:-translate-y-[1px] hover:border-white/15"
						>
							<div class="mb-2 text-[11px] uppercase tracking-[0.2em] text-white/35">{formatStageKey(idea.stage)}</div>
							<div class="text-base font-medium text-white">{idea.title}</div>
							<p class="mt-2 text-sm leading-6 text-white/50">{idea.summary}</p>
						</button>
					{/each}
				</div>
			</div>
		</section>
	</div>
</div>
