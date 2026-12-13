export type RagDocument = {
	_id?: string
	content: string
	source: string
	title: string
	chunkIndex: number
	createdAt: string
}

export type RetrievedSource = {
	title: string
	url: string | null
	content: string
	similarity: number | null
}

export type IngestSource = {
	text: string
	source: string
	title: string
}

export type ChatAttachment = {
	name: string
	type: 'pdf' | 'image' | 'link'
	dataUrl?: string
	url?: string
	text?: string
}
