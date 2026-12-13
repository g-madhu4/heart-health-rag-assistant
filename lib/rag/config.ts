import 'server-only'

import { DataAPIClient } from '@datastax/astra-db-ts'
import { AstraDBVectorStore } from '@langchain/community/vectorstores/astradb'
import { OpenAIEmbeddings } from '@langchain/openai'

const EMBEDDING_MODEL = 'text-embedding-3-small'
const EMBEDDING_DIMENSIONS = 1536
export const CHAT_MODEL = 'gpt-6-luna'

export function requiredEnv(name: string): string {
	const value = process.env[name]?.trim()
	if (!value) throw new Error(`Missing required environment variable: ${name}`)
	return value
}

/** Reports which RAG service credentials are present without exposing their values. */
export function getRagConfigStatus() {
	return {
		openai: Boolean(process.env.OPENAI_API_KEY),
		astra: Boolean(process.env.ASTRA_DB_APPLICATION_TOKEN && process.env.ASTRA_DB_API_ENDPOINT && process.env.ASTRA_DB_NAMESPACE && process.env.ASTRA_DB_COLLECTION),
	}
}

export async function checkAstraCollection() {
	const db = new DataAPIClient(requiredEnv('ASTRA_DB_APPLICATION_TOKEN')).db(
		requiredEnv('ASTRA_DB_API_ENDPOINT'),
		{ keyspace: requiredEnv('ASTRA_DB_NAMESPACE') },
	)
	const collections = await db.listCollections({ nameOnly: true })
	return collections.includes(requiredEnv('ASTRA_DB_COLLECTION'))
}

function getEmbeddings() {
	return new OpenAIEmbeddings({
		apiKey: requiredEnv('OPENAI_API_KEY'),
		model: EMBEDDING_MODEL,
		dimensions: EMBEDDING_DIMENSIONS,
	})
}

let vectorStorePromise: ReturnType<typeof initializeVectorStore> | undefined

/** Returns the cached Astra vector-store connection. */
export function getVectorStore() {
	if (!vectorStorePromise) {
		vectorStorePromise = initializeVectorStore().catch((error: unknown) => {
			vectorStorePromise = undefined
			throw error
		})
	}
	return vectorStorePromise
}

async function initializeVectorStore() {
	const token = requiredEnv('ASTRA_DB_APPLICATION_TOKEN')
	const endpoint = requiredEnv('ASTRA_DB_API_ENDPOINT')
	const keyspace = requiredEnv('ASTRA_DB_NAMESPACE')
	const collection = requiredEnv('ASTRA_DB_COLLECTION')

	const store = new AstraDBVectorStore(getEmbeddings(), {
		token,
		endpoint,
		keyspace,
		collection,
		contentKey: 'content',
		skipCollectionProvisioning: true,
	})
	await store.initialize()
	return store
}
