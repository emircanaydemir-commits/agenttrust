/**
 * Security finding D3 (headers part): response headers for every route.
 * Placeholder: the headers are added in the next commit; this keeps the types so the failing test can land first.
 */
export interface SecurityHeader {
  key: string;
  value: string;
}

export const SECURITY_HEADERS: readonly SecurityHeader[] = [];
