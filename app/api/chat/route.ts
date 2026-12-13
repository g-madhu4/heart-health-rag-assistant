import { answerWithAttachments } from '@/lib/rag/attachments'
import { MAX_QUESTION_LENGTH } from '@/lib/rag/constants'
import { answerWithRag } from '@/lib/rag/retrieval'
import { isRequestRateLimited } from '@/lib/rag/request-limits'
import type { ChatAttachment } from '@/lib/rag/types'
import { loadWebSource } from '@/lib/rag/web-sources'
import { extractText } from 'unpdf'

const rateLimit = new Map<string, number[]>()

export async function POST(request: Request) {
	const contentType = request.headers.get('content-type') || ''
	const contentLength = Number(request.headers.get('content-length'))
	if (Number.isFinite(contentLength) && contentLength > 12_000_000) {
		return Response.json({ error: 'Request body is too large.' }, { status: 413 })
	}
	if (isRequestRateLimited(request, rateLimit)) {
		return Response.json({ error: 'Too many requests. Please wait a minute and try again.' }, { status: 429 })
	}

	let question = ''
	const attachments: ChatAttachment[] = []

	try {
		if (contentType.includes('multipart/form-data')) {
			const form = await request.formData()
			question = String(form.get('question') || '').trim()
			const link = String(form.get('link') || '').trim()
			if (link) {
				const source = await loadWebSource(link)
				attachments.push({ name: source.title, type: 'link', url: link, text: source.text })
			}
			const files = form.getAll('files')
			for (const value of files) {
				if (!(value instanceof File)) continue
				if (value.size > 8_000_000) throw new Error('Attachments must be 8 MB or smaller.')
				if (value.type === 'application/pdf' || value.name.toLowerCase().endsWith('.pdf')) {
					const bytes = new Uint8Array(await value.arrayBuffer())
					const extracted = await extractText(bytes, { mergePages: true })
					attachments.push({ name: value.name, type: 'pdf', text: extracted.text })
				} else if (value.type.startsWith('image/')) {
					const bytes = new Uint8Array(await value.arrayBuffer())
					const base64 = Buffer.from(bytes).toString('base64')
					attachments.push({ name: value.name, type: 'image', dataUrl: `data:${value.type};base64,${base64}` })
				} else {
					throw new Error('Only PDF and image attachments are supported.')
				}
			}
		} else {
			let body: unknown
			try {
				body = await request.json()
			} catch {
				return Response.json({ error: 'Send a valid JSON request.' }, { status: 400 })
			}
			if (typeof body === 'object' && body !== null && 'question' in body && typeof body.question === 'string') {
				question = body.question.trim()
			}
			if (typeof body === 'object' && body !== null && 'link' in body && typeof body.link === 'string' && body.link.trim()) {
				const source = await loadWebSource(body.link.trim())
				attachments.push({ name: source.title, type: 'link', url: body.link.trim(), text: source.text })
			}
		}
	} catch (error) {
		return Response.json({ error: error instanceof Error ? error.message : 'Could not process the attachment.' }, { status: 400 })
	}

	if (!question) {
		return Response.json({ error: 'A question is required.' }, { status: 400 })
	}
	if (question.length > MAX_QUESTION_LENGTH) {
		return Response.json({ error: `Questions must be ${MAX_QUESTION_LENGTH} characters or fewer.` }, { status: 413 })
	}

	try {
		const result = attachments.length
			? await answerWithAttachments(question, attachments)
			: await answerWithRag(question)
		return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
	} catch (error) {
		console.error('RAG chat request failed:', error)
		return Response.json({ error: 'The heart-health assistant is temporarily unavailable. Check the server configuration and try again.' }, { status: 503 })
	}
}