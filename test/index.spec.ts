// test/index.spec.ts
import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../src/index';

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

// Run against a fixed blog host so the tests do not depend on wrangler.toml values.
const testEnv = {
	...env,
	AKISMET_BLOG_URL: 'https://blog.example.com',
	AKISMET_ENABLED: 'false',
	PROVIDER: 'gitlab',
	GITLAB_TOKEN: 'test-token',
	GITLAB_URL: 'https://gitlab.example.com/',
	GITLAB_PROJECT_ID: '1',
	GIT_BRANCH_TO_MERGE_INTO: 'main',
	COMMENT_DIR: '_data/comments',
};

function commentForm(fields: Record<string, string>): FormData {
	const form = new FormData();
	form.set('fields[name]', 'Jane');
	form.set('fields[email]', 'encrypted-email');
	form.set('fields[message]', 'Nice post');
	form.set('options[slug]', 'some-post');
	form.set('options[redirect]', 'https://blog.example.com/thanks/');
	for (const [key, value] of Object.entries(fields)) {
		form.set(key, value);
	}
	return form;
}

async function call(request: Request): Promise<Response> {
	const ctx = createExecutionContext();
	const response = await worker.fetch(request, testEnv, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('no-comment worker', () => {
	it('rejects methods other than POST', async () => {
		const response = await call(new IncomingRequest('https://worker.example.com'));
		expect(response.status).toBe(405);
	});

	it('rejects an invalid post slug', async () => {
		const request = new IncomingRequest('https://worker.example.com', {
			method: 'POST',
			body: commentForm({ 'options[slug]': '../etc' }),
		});
		const response = await call(request);
		expect(response.status).toBe(400);
	});

	it('answers a filled honeypot like a success and creates nothing', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch');
		const request = new IncomingRequest('https://worker.example.com', {
			method: 'POST',
			body: commentForm({ website: 'https://spam.example.net' }),
		});
		const response = await call(request);
		expect(response.status).toBe(302);
		expect(response.headers.get('Location')).toBe('https://blog.example.com/thanks/');
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('does not treat a whitespace-only honeypot as a bot', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 500 }));
		const request = new IncomingRequest('https://worker.example.com', {
			method: 'POST',
			body: commentForm({ website: '   ' }),
		});
		await call(request);
		expect(fetchSpy).toHaveBeenCalled();
	});
});
