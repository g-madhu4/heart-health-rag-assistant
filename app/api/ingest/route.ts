import { ensureResourceCorpusIndexed } from '@/lib/rag/corpus'
import { connection } from 'next/server'

export async function GET() {
	await connection()
	try {
		const status = await ensureResourceCorpusIndexed()
		return Response.json({ ok: true, ...status }, { headers: { 'Cache-Control': 'no-store' } })
	} catch (error) {
		console.error('Automatic resource indexing failed:', error)
		return Response.json({ ok: false, error: 'The bundled resources could not be indexed.' }, { status: 503 })
	}
}