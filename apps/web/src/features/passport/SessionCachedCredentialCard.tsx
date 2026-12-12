"use client";

/**
 * Deprecated Phase 4B.1 session-cached credential card.
 *
 * Replaced in Phase 4B.1 Revision 2 by `PublicInspectionHistoryCard`, which renders
 * persistent inspection history returned directly by `GET /v1/devices/:passportId`.
 */
export { PublicInspectionHistoryCard as SessionCachedCredentialCard } from "@/features/passport/PublicInspectionHistoryCard";
