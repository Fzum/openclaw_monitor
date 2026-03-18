import type { PageServerLoad } from './$types';
import { getOpenClawMonitorSnapshot } from '$lib/server/monitor';

export const load: PageServerLoad = async () => {
	return {
		monitor: getOpenClawMonitorSnapshot()
	};
};
