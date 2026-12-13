import 'server-only'

import { createHash } from 'node:crypto'
import { CollectionInsertManyError } from '@datastax/astra-db-ts'
import { Document } from '@langchain/core/documents'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'
import { getVectorStore } from './config'
import type { IngestSource } from './types'

const splitter = new RecursiveCharacterTextSplitter({
	chunkSize: 1_800,
	chunkOverlap: 250,
	separators: ['\n\n', '\n', '. ', '? ', '! ', ' ', ''],
})
const INSERT_BATCH_SIZE = 10

export async function ingestText(source: IngestSource) {
	const normalizedText = source.text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
	if (!normalizedText) throw new Error('No readable text was found in this source.')
	const chunks = await splitter.splitDocuments([
		new Document({ pageContent: normalizedText, metadata: { source: source.source, title: source.title } }),
	])
	if (chunks.length === 0) throw new Error('No readable text was found in this source.')
	if (chunks.length > 300) throw new Error('This source is too large to ingest in one request. Split it into smaller files.')

	const vectorStore = await getVectorStore()
	const createdAt = new Date().toISOString()
	const chunkDocuments = chunks.map((document, chunkIndex) => new Document({
		pageContent: document.pageContent,
		metadata: { ...document.metadata, source: source.source, title: source.title, chunkIndex, createdAt },
	}))
	const ids = chunkDocuments.map((document) => createHash('sha256').update(`${source.source}\n${document.metadata.chunkIndex}\n${document.pageContent}`).digest('hex'))
	for (let start = 0; start < chunkDocuments.length; start += INSERT_BATCH_SIZE) {
		const documents = chunkDocuments.slice(start, start + INSERT_BATCH_SIZE)
		const batchIds = ids.slice(start, start + INSERT_BATCH_SIZE)
		try {
			await vectorStore.addDocuments(documents, batchIds)
		} catch (error) {
			const duplicateOnly = error instanceof CollectionInsertManyError
				&& error.errors().length > 0
				&& error.errors().every((cause) => /already exists with given '_id'/i.test(cause.message))
			if (!duplicateOnly) throw error
		}
	}
	return { source: source.source, title: source.title, chunks: chunkDocuments.length }
}
