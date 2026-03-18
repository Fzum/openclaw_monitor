import type { PageServerLoad } from './$types';
import { getIncubatorSnapshot } from '$lib/server/idea-incubator';

export const load: PageServerLoad = async () => {
	return {
		incubator: getIncubatorSnapshot()
	};
};
