import 'server-only'

import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'
import { load } from 'cheerio'
import { extractText } from 'unpdf'
import { MAX_REDIRECTS, MAX_SOURCE_BYTES } from './constants'
import type { IngestSource } from './types'

/** Returns whether an IP address is globally routable rather than private or reserved. */
function isPublicAddress(address: string) {
	try {
		return ipaddr.parse(address).range() === 'unicast'
	} catch {
		return false
	}
}

/** Validates a web URL and its DNS results to block local-network/SSRF targets. */
async function assertPublicWebUrl(url: URL) {
	if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS web sources are supported.')
	if (url.username || url.password) throw new Error('URLs containing credentials are not allowed.')
	if (url.port && !['80', '443'].includes(url.port)) throw new Error('Non-standard web ports are not allowed.')
	const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
	if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) throw new Error('Local network sources are not allowed.')
	const addresses = isIP(hostname) ? [hostname] : (await lookup(hostname, { all: true, verbatim: true })).map(({ address }) => address)
	if (addresses.length === 0 || addresses.some((address) => !isPublicAddress(address))) throw new Error('Private or reserved network addresses are not allowed.')
}

/** Reads a response body into memory while enforcing a strict byte limit. */
async function readLimited(response: Response, maxBytes: number): Promise<Buffer> {
	const declaredLength = Number(response.headers.get('content-length'))
	if (Number.isFinite(declaredLength) && declaredLength > maxBytes) throw new Error('Source exceeds the 8 MB size limit.')
	if (!response.body) return Buffer.alloc(0)
	const reader = response.body.getReader()
	const chunks: Uint8Array[] = []
	let total = 0
	while (true) {
		const { done, value } = await reader.read()
		if (done) break
		total += value.byteLength
		if (total > maxBytes) {
			await reader.cancel()
			throw new Error('Source exceeds the 8 MB size limit.')
		}
		chunks.push(value)
	}
	return Buffer.concat(chunks)
}

/** Extracts text from a PDF byte buffer for indexing. */
async function extractPdf(buffer: Uint8Array) {
	const result = await extractText(buffer, { mergePages: true })
	return result.text
}

/** Safely fetches a public HTML, text, or PDF URL and extracts its content and title. */
export async function loadWebSource(rawUrl: string): Promise<IngestSource> {
	let current: URL
	try {
		current = new URL(rawUrl)
	} catch {
		throw new Error('Enter a valid public web URL.')
	}

	for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
		await assertPublicWebUrl(current)
		const response = await fetch(current, {
			redirect: 'manual',
			signal: AbortSignal.timeout(20_000),
			headers: { 'User-Agent': 'CardiaRAG/1.0 (document ingestion)' },
		})
		if ([301, 302, 303, 307, 308].includes(response.status)) {
			const location = response.headers.get('location')
			if (!location || redirect === MAX_REDIRECTS) throw new Error('The source has too many redirects.')
			current = new URL(location, current)
			continue
		}
		if (!response.ok) throw new Error(`Could not fetch source (HTTP ${response.status}).`)
		const contentType = (response.headers.get('content-type') || '').toLowerCase()
		const buffer = await readLimited(response, MAX_SOURCE_BYTES)
		const title = decodeURIComponent(current.pathname.split('/').filter(Boolean).pop() || current.hostname)
		if (contentType.includes('application/pdf') || current.pathname.toLowerCase().endsWith('.pdf')) {
			return { text: await extractPdf(buffer), source: current.href, title }
		}
		if (!contentType.includes('text/html') && !contentType.startsWith('text/plain')) throw new Error('Web source must be an HTML, plain-text, or PDF document.')
		const html = buffer.toString('utf8')
		if (contentType.startsWith('text/plain')) return { text: html, source: current.href, title }
		const $ = load(html)
		$('script, style, noscript, nav, footer, header, aside, form, iframe, svg, canvas').remove()
		const pageTitle = $('title').first().text().trim() || $('h1').first().text().trim() || title
		const text = $('main, article, body').first().text().replace(/\s+/g, ' ').trim()
		return { text, source: current.href, title: pageTitle.slice(0, 180) }
	}
	throw new Error('Could not load this source.')
}
