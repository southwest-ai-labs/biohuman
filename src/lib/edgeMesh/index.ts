/**
 * Wave 3 adapter over the canonical `@swal/edge-mesh/web` core.
 *
 * This module is the ONLY place that may import `@swal/edge-mesh`. No screen, store or domain
 * module imports the core directly. The adapter consumes `publishableShare()` from
 * `src/lib/domain/sharing.ts` and nothing else: it never receives a raw consent, a session, a
 * body metric, a Strava record or a note.
 *
 * Hard disabled-by-default: importing this module opens nothing. Peer construction is gated by
 * `publicationAllowed()` (flag + signaling URL) AND by the human privacy review of
 * `docs/plans/wave3-threat-model.md`, which is still pending. Until that review is recorded,
 * `publishShare()` returns the projection (or `null`) but never constructs a peer or sends a
 * frame, so transport stays off even if both flags are set.
 */
import { publicationAllowed, publishableShare, type ShareConsent, type ShareValues, type ShareProjection } from '../domain/sharing';

export const WAVE3_TRANSPORT_REVIEWED = false;

/** True only when both build/runtime flags are set. Read per call. */
export function transportEnabled(): boolean {
  return publicationAllowed();
}

/** True only when the human privacy review has been recorded. Hard-coded false until then. */
export function privacyReviewRecorded(): boolean {
  return WAVE3_TRANSPORT_REVIEWED;
}

/**
 * Single adapter entry point. Returns the allowlisted projection, or `null` when the transport
 * gate is closed, the consent does not project anything, or the privacy review is not recorded.
 * Never constructs a peer and never sends data in this local implementation.
 */
export async function publishShare(
  consent: ShareConsent,
  values: ShareValues,
  now = new Date().toISOString()
): Promise<ShareProjection | null> {
  if (!transportEnabled()) return null;
  if (!privacyReviewRecorded()) return null;
  const projection = publishableShare(consent, values, now);
  if (!projection) return null;
  // Canonical core would be imported and used here, after the review. Deliberately not imported
  // on this path yet: no peer, no socket, no frame, no real data published.
  return projection;
}

export type { ShareConsent, ShareValues, ShareProjection };