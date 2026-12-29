import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { handleStrava, type StravaEnv } from '../../../lib/strava/server';
export const prerender = false;
// Astro 7 / @astrojs/cloudflare 14 expose bindings through cloudflare:workers.
export const ALL: APIRoute = ({ request }) => handleStrava(request, env as unknown as StravaEnv);
