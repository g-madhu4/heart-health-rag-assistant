import { checkAstraCollection, getRagConfigStatus } from '@/lib/rag/config'

export async function GET(request: Request) {
	const noStore = request.headers.get('cache-control') === 'no-cache'
	const configuration = getRagConfigStatus()
	let astra: 'connected' | 'missing-configuration' | 'collection-missing' | 'unavailable' = 'missing-configuration'
	if (configuration.astra) {
		try {
			astra = await checkAstraCollection() ? 'connected' : 'collection-missing'
		} catch (error) {
			console.error('Astra DB health check failed:', error)
			astra = 'unavailable'
		}
	}
	const configured = configuration.openai && astra === 'connected'
	return Response.json({
		status: configured ? 'configured' : astra === 'unavailable' ? 'unavailable' : 'needs-configuration',
		services: {
			openai: configuration.openai ? 'configured' : 'missing-key',
			astra,
			resourceIndex: 'automatic',
		},
	}, { status: configured ? 200 : 503, headers: { 'Cache-Control': noStore ? 'no-store' : 'no-cache, no-store, must-revalidate' } })
}