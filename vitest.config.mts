import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-plugin';

export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.toml' },
		}),
	],
	test: {
		// sanitize-html requires postcss (CommonJS), which the Workers runtime
		// cannot resolve module by module. Pre-bundle it with Vite.
		// https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/#module-resolution
		deps: {
			optimizer: {
				ssr: { enabled: true, include: ['sanitize-html'] },
			},
		},
	},
});
