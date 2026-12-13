/** Applies an in-memory per-client request limit over a rolling time window. */
export function isRequestRateLimited(request: Request, bucket: Map<string, number[]>, limit = 15, windowMs = 60_000) {
	const now = Date.now()
	const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
	const key = forwardedFor || request.headers.get('x-real-ip') || 'unknown'
	const recent = (bucket.get(key) || []).filter((timestamp) => now - timestamp < windowMs)
	if (recent.length >= limit) {
		bucket.set(key, recent)
		return true
	}
	recent.push(now)
	bucket.set(key, recent)
	return false
}
