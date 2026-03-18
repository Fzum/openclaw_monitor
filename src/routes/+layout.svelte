<script lang="ts">
	import '$lib/app.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<title>OpenClaw Monitor</title>
	<meta
		name="description"
		content="A local runtime dashboard for inspecting OpenClaw configuration, workspace state, skills, and automation."
	/>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
