import { json } from '@sveltejs/kit';
import { getOpenClawMonitorSnapshot } from '$lib/server/monitor';

export const GET = async () => {
	return json(getOpenClawMonitorSnapshot());
};
