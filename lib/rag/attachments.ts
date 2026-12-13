import 'server-only'

import { ChatOpenAI } from '@langchain/openai'
import { ensureResourceCorpusIndexed } from './corpus'
import { CHAT_MODEL, getVectorStore, requiredEnv } from './config'
import type { ChatAttachment } from './types'

export async function answerWithAttachments(question: string, attachments: ChatAttachment[]) {
	await ensureResourceCorpusIndexed()
	const vectorStore = await getVectorStore()
	const imageAttachments = attachments.filter(
		(attachment): attachment is ChatAttachment & { dataUrl: string } => attachment.type === 'image' && Boolean(attachment.dataUrl),
	)
	const textAttachments = attachments.filter((attachment) => attachment.type !== 'image')

	const retrieved = await vectorStore.similaritySearch(question, 5)
	const retrievedContext = retrieved.map((document) =>
		`[SOURCE: ${String(document.metadata.title || document.metadata.source || 'Reference document')}]\n${document.pageContent}`,
	).join('\n\n')

	const attachmentContext = textAttachments.map((attachment) => {
		const label = attachment.name || attachment.url || 'Attachment'
		return `[ATTACHED: ${label}]\n${attachment.text?.slice(0, 12_000) || 'No readable text was extracted.'}`
	}).join('\n\n')

	const model = new ChatOpenAI({
		apiKey: requiredEnv('OPENAI_API_KEY'),
		model: CHAT_MODEL,
		maxTokens: 700,
	})

	const content: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [{
		type: 'text',
		text: `Question: ${question}\n\nRETRIEVED KNOWLEDGE:\n${retrievedContext || 'No relevant indexed content found.'}\n\nATTACHED CONTENT:\n${attachmentContext || 'No attachments.'}\n\nAnswer using only the relevant retrieved or attached information. If attachment information is unrelated or unreadable, say so. Never diagnose, prescribe, or invent citations.`,
	}]
	for (const image of imageAttachments) {
		content.push({ type: 'image_url', image_url: { url: image.dataUrl } })
	}

	const response = await model.invoke([
		{ role: 'system', content: 'You are Cardia, an educational heart-health information assistant, not a clinician. Be calm and concise. If symptoms may be an emergency, advise local emergency services now.' },
		{ role: 'user', content },
	])
	const answer = typeof response.content === 'string' ? response.content.trim() : ''
	if (!answer) throw new Error('The language model returned an empty answer.')

	const seen = new Set<string>()
	const sources = retrieved.filter((document) => {
		const key = String(document.metadata.source || document.metadata.title || '')
		if (!key || seen.has(key)) return false
		seen.add(key)
		return true
	}).map((document) => ({
		title: String(document.metadata.title || document.metadata.source || 'Reference document'),
		url: typeof document.metadata.source === 'string' && /^https?:\/\//i.test(document.metadata.source) ? document.metadata.source : null,
	}))

	for (const attachment of textAttachments) {
		const title = attachment.name || attachment.url
		if (title && !seen.has(title)) {
			seen.add(title)
			sources.push({ title, url: attachment.url || null })
		}
	}

	return { answer, sources }
}
