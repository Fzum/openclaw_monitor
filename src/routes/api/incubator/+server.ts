import { json } from '@sveltejs/kit';
import {
	createRawIdea,
	getIncubatorSnapshot,
	incubateIdea,
	promoteToImplementing
} from '$lib/server/idea-incubator';

export const GET = async () => {
	return json(getIncubatorSnapshot());
};

export const POST = async ({ request }) => {
	const body = (await request.json()) as {
		action?: 'capture' | 'incubate' | 'promote';
		rawIdea?: string;
		sourcePath?: string;
	};

	if (body.action === 'capture') {
		if (!body.rawIdea?.trim()) {
			return json({ error: 'rawIdea is required' }, { status: 400 });
		}

		const created = createRawIdea(body.rawIdea);
		return json({ created, snapshot: getIncubatorSnapshot() });
	}

	if (body.action === 'incubate') {
		if (!body.rawIdea?.trim() && !body.sourcePath) {
			return json({ error: 'rawIdea or sourcePath is required' }, { status: 400 });
		}

		const created = incubateIdea({ rawIdea: body.rawIdea, sourcePath: body.sourcePath });
		return json({ created, snapshot: getIncubatorSnapshot() });
	}

	if (body.action === 'promote') {
		if (!body.sourcePath) {
			return json({ error: 'sourcePath is required' }, { status: 400 });
		}

		const created = promoteToImplementing(body.sourcePath);
		return json({ created, snapshot: getIncubatorSnapshot() });
	}

	return json({ error: 'Unsupported action' }, { status: 400 });
};
