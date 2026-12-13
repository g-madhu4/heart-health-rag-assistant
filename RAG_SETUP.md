# Cardia RAG backend setup

Cardia Care is an educational prototype built with a server-side LangChain.js RAG flow. `RecursiveCharacterTextSplitter` chunks documents, `OpenAIEmbeddings` creates vectors, `AstraDBVectorStore` persists and retrieves them, and `createRetrievalChain` plus `ChatOpenAI` generates grounded answers. PDF text extraction and guarded public-web fetching feed LangChain `Document` instances. Only process documents you are authorized to use; local PDFs are ignored by Git by default. Clinical material should be reviewed by qualified professionals before use.


## Configure

1. Copy `.env.example` to `.env.local` and fill in the OpenAI and Astra DB values. Keep all keys server-side; never prefix secrets with `NEXT_PUBLIC_`.
2. Run `npm run dev`, then check `GET /api/health`.
3. In Astra DB, create a vector collection in the configured keyspace. Set its name to `ASTRA_DB_COLLECTION`, vector dimension to 1536, and similarity metric to cosine. The app expects this collection to exist and uses its token to read and write documents; it does not need permission to create collections.
4. The first chat request automatically indexes the files in `app/knowledge-base`.

The OpenAI embedding model is `text-embedding-3-small` (1536 dimensions), and all chat-generation paths use `gpt-6-luna`. The chat model is configured in `lib/rag/config.ts`; embeddings remain on their dedicated embedding model. Deterministic chunk IDs make identical chunks idempotent.

## Automatic resources

Place PDF files directly inside `app/knowledge-base`. Add public HTTP or HTTPS URLs in `app/knowledge-base/website-links.txt`; the links file supports assignment-style text such as `web1='https://example.org'`.

The knowledge-base corpus is indexed automatically before the first RAG answer. No upload request or bearer token is required.

Web ingestion accepts public HTML, plain-text, and PDF destinations, follows at most three redirects, rejects private/reserved IP addresses, and limits downloads to 8 MB. PDFs without an embedded text layer need OCR before ingestion.

## Ask a question

```http
POST /api/chat
Content-Type: application/json

{"question":"What does the indexed library say about maintaining heart health?"}
```

The response contains an answer and the retrieved source titles/URLs. The model prompt requires answers to stay grounded in retrieved excerpts and includes medical safety instructions. This is educational software, not a medical device or substitute for professional care. The in-memory chat rate limit is best-effort; configure a shared rate limiter and authentication before public deployment.

## Routes

- `GET /api/health` — verifies required configuration, Astra DB connectivity, and the configured collection.
- `GET /api/ingest` — reports the automatic resource indexing result.
- `POST /api/chat` — embeds a question, retrieves similar chunks, and generates a grounded answer.