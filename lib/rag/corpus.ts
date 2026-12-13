import 'server-only'

import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { extractText } from 'unpdf'
import { ingestText } from './ingest'
import { loadWebSource } from './web-sources'

/** Parses web URLs from the resource links file, regardless of assignment syntax. */
function extractResourceUrls(contents: string) {
	const urls = new Set<string>()
	for (const match of contents.matchAll(/https?:\/\/[^\s'";]+/gi)) {
		urls.add(match[0].replace(/[),]+$/g, ''))
	}
	return [...urls]
}

let resourceBootstrap: Promise<{ localPdfs: number; webLinks: number; chunks: number }> | null = null

export async function ensureResourceCorpusIndexed() {
	if (!resourceBootstrap) {
		resourceBootstrap = (async () => {
			const resourceDirectory = path.join(process.cwd(), 'app', 'knowledge-base')
			let localPdfs = 0
			let webLinks = 0
			let chunks = 0

			const entries = await readdir(resourceDirectory)

			for (const name of entries) {
				if (!name.toLowerCase().endsWith('.pdf')) continue
				const filePath = path.join(resourceDirectory, name)
				const buffer = await readFile(filePath)
				const extracted = await extractText(new Uint8Array(buffer), { mergePages: true })
				const result = await ingestText({
					text: extracted.text,
					source: `resource:${name}`,
					title: name,
				})
				localPdfs += 1
				chunks += result.chunks
			}

			const linksPath = path.join(resourceDirectory, 'website-links.txt')
			try {
				const links = extractResourceUrls(await readFile(linksPath, 'utf8'))
				for (const url of links) {
					try {
						const source = await loadWebSource(url)
						const result = await ingestText(source)
						webLinks += 1
						chunks += result.chunks
					} catch (error) {
						console.error(`Could not index resource link ${url}:`, error)
					}
				}
			} catch (error) {
				console.error('Could not read resource links:', error)
			}

			return { localPdfs, webLinks, chunks }
		})()
	}
	return resourceBootstrap
}
