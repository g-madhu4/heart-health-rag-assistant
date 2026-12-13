'use client'

import { FormEvent, useEffect, useLayoutEffect, useState, useRef } from 'react'

type IconName = 'heart' | 'chat' | 'book' | 'user' | 'shield' | 'send' | 'paperclip' | 'mic' | 'sparkle' | 'activity' | 'clock' | 'arrow' | 'menu' | 'plus' | 'check' | 'chevron'

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
	const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }
	const paths: Record<IconName, React.ReactNode> = {
		heart: <><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/><path d="M3.8 12h4l2-3.5 3.2 7 2-3.5h5.2"/></>,
		chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z"/><path d="M8 11h8M8 14h5"/></>,
		book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M8 7h8M8 11h8"/></>,
		user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/></>,
		shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/></>,
		send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
		paperclip: <><path d="m21.4 11.1-8.5 8.5a5 5 0 0 1-7.1-7.1l9.2-9.2a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.5-8.5"/></>,
		mic: <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></>,
		sparkle: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
		activity: <><path d="M3 12h4l3-8 4 16 3-8h4"/></>,
		clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
		arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
		menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
		plus: <><path d="M12 5v14M5 12h14"/></>,
		check: <><path d="m5 12 4 4L19 6"/></>,
		chevron: <><path d="m9 18 6-6-6-6"/></>,
	}
	return <svg {...common}>{paths[name]}</svg>
}

type Message = { role: 'user' | 'assistant'; text: string; time: string; sources?: { title: string; url: string | null }[] }

const suggestions = [
	'What is a typical resting heart rate?',
	'What can affect my heart rate?',
	'How do I understand a blood pressure reading?',
	'What should I track before a heart appointment?',
]

export default function Home() {
	const [messages, setMessages] = useState<Message[]>([])
	const [draft, setDraft] = useState('')
	const [attachedFiles, setAttachedFiles] = useState<File[]>([])
	const [attachmentLink, setAttachmentLink] = useState('')
	const [showLinkInput, setShowLinkInput] = useState(false)
	const [isSending, setIsSending] = useState(false)
	const [backendStatus, setBackendStatus] = useState<'checking' | 'configured' | 'needs-setup' | 'astra-unavailable' | 'collection-missing'>('checking')
	const [activeNav, setActiveNav] = useState('Chat')
	const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
	const [showAttachmentMenu, setShowAttachmentMenu] = useState(false)

	const fileInputRef = useRef<HTMLInputElement>(null)
	const questionInputRef = useRef<HTMLTextAreaElement>(null)

	useEffect(() => {
		fetch('/api/health', { cache: 'no-store' })
			.then(async (response) => {
				if (response.ok) {
					setBackendStatus('configured')
					return
				}
				const result = await response.json() as { services?: { astra?: string } }
				if (result.services?.astra === 'unavailable') setBackendStatus('astra-unavailable')
				else if (result.services?.astra === 'collection-missing') setBackendStatus('collection-missing')
				else setBackendStatus('needs-setup')
			})
			.catch(() => setBackendStatus('needs-setup'))
	}, [])

	useLayoutEffect(() => {
		const input = questionInputRef.current
		if (!input) return
		input.style.height = 'auto'
		input.style.height = `${input.scrollHeight}px`
	}, [draft])

	async function askQuestion(text: string) {
		if (!text || isSending) return
		const now = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
		setMessages((current) => [...current, { role: 'user', text, time: now }])
		setIsSending(true)
		try {
			let response: Response
			if (attachedFiles.length || attachmentLink.trim()) {
				const form = new FormData()
				form.set('question', text)
				if (attachmentLink.trim()) form.set('link', attachmentLink.trim())
				for (const file of attachedFiles) form.append('files', file)
				response = await fetch('/api/chat', { method: 'POST', body: form })
			} else {
				response = await fetch('/api/chat', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ question: text }),
				})
			}
			const result = await response.json() as { answer?: string; sources?: Message['sources']; error?: string }
			if (!response.ok) throw new Error(result.error || 'The assistant could not answer right now.')
			setMessages((current) => [...current, { role: 'assistant', text: result.answer || 'No answer was returned.', time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), sources: result.sources || [] }])
			setAttachedFiles([])
			setAttachmentLink('')
			setShowLinkInput(false)
		} catch (error) {
			setMessages((current) => [...current, { role: 'assistant', text: error instanceof Error ? error.message : 'The assistant could not answer right now.', time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }])
		} finally {
			setIsSending(false)
		}
	}

	function sendMessage(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		const text = draft.trim()
		if (!text) return
		setDraft('')
		void askQuestion(text)
	}

	function selectAttachments(event: React.ChangeEvent<HTMLInputElement>) {
		const selected = Array.from(event.target.files || [])
		const supported = selected.filter((file) => file.type === 'application/pdf' || file.type.startsWith('image/'))
		setAttachedFiles((current) => [...current, ...supported].slice(0, 3))
		event.target.value = ''
	}

	const navItems = [
		{ label: 'Chat', icon: 'chat' as const },
		{ label: 'My vitals', icon: 'heart' as const },
		{ label: 'Research', icon: 'book' as const },
		{ label: 'Profile', icon: 'user' as const },
	]

	return (
		<main className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
			<aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
				<div className="sidebar-header">
					<a className="brand" href="#home" aria-label="Cardia home">
						<span className="brand-mark"><Icon name="heart" size={21} /></span>
						<span className="brand-name">cardia<span>care</span></span>
					</a>
					<button type="button" className="sidebar-collapse-toggle" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((current) => !current)}><Icon name="chevron" size={16} /></button>
				</div>
				<div className="workspace-label">YOUR SPACE</div>
				<nav className="side-nav" aria-label="Main navigation">
					{navItems.map((item) => <button key={item.label} aria-label={item.label} title={item.label} className={`nav-item ${activeNav === item.label ? 'nav-active' : ''}`} onClick={() => { setActiveNav(item.label); setMobileMenuOpen(false) }}><Icon name={item.icon} size={19} /><span>{item.label}</span>{item.label === 'My vitals' && <span className="nav-dot" />}</button>)}
				</nav>
				<div className="sidebar-divider" />
				<button className="new-chat" aria-label="New conversation" title="New conversation" onClick={() => { setMessages([]); setActiveNav('Chat') }}><Icon name="plus" size={17} /> New conversation</button>
				<div className="sidebar-spacer" />
				<button className="profile-row" aria-label="Guest profile" title="Guest profile" onClick={() => setActiveNav('Profile')}><span className="avatar avatar-you">G</span><span className="profile-copy"><strong>Guest</strong><small>No account connected</small></span></button>
			</aside>

			<section className="main-area" id="home">
				<header className="topbar">
					<button className="icon-button mobile-menu-button" aria-label="Open menu" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Icon name="menu" /></button>
					<div className="breadcrumb"><span>Workspace</span><Icon name="chevron" size={14} /><strong>{activeNav}</strong></div>
					</header>

				<div className="content-grid">
					<section className="conversation-column">
						<div className="conversation-heading">
							<div><div className="eyebrow"><span className="eyebrow-mark"><Icon name="sparkle" size={13} /></span> YOUR HEART HEALTH, IN CONTEXT</div><h1>A thoughtful space<br className="desktop-break" /> for your heart.</h1><p>A helpful starting point for heart-health questions.</p></div>
							<button className="conversation-menu" aria-label="Conversation options">···</button>
						</div>

						<div className="conversation-meta"><span><Icon name="sparkle" size={14} /> OpenAI + Astra RAG</span><span className="meta-divider" /><span>{backendStatus === 'checking' ? 'Checking backend setup…' : backendStatus === 'configured' ? 'Astra DB connected · automatic resource indexing enabled' : backendStatus === 'astra-unavailable' ? 'Astra DB unavailable · check endpoint, token, and database status' : backendStatus === 'collection-missing' ? 'Astra collection missing · see RAG_SETUP.md' : 'Setup required · see RAG_SETUP.md'}</span></div>
						<div className="message-list" aria-live="polite">
							{messages.length === 0 && <div className="empty-chat"><span className="empty-chat-icon"><Icon name="heart" size={20} /></span><strong>What would you like to understand?</strong><p>Ask a question to search the indexed heart-health documents and get an answer with source links.</p></div>}
							{messages.map((message, index) => <article key={`${message.time}-${index}`} className={`message-row ${message.role === 'user' ? 'message-user-row' : ''}`}>
								{message.role === 'assistant' && <div className="assistant-avatar"><Icon name="heart" size={16} /></div>}
								<div className={`message-content ${message.role === 'user' ? 'user-content' : ''}`}>
									{message.role === 'assistant' && <div className="message-author">Cardia <span>RAG assistant</span></div>}
									<div className={`message-bubble ${message.role === 'user' ? 'user-bubble' : 'assistant-bubble'}`}>{message.text}</div>
									{message.sources && message.sources.length > 0 && <div className="source-wrap"><span className="source-caption">RETRIEVED SOURCES</span><div className="source-chips">{message.sources.map((source, sourceIndex) => source.url ? <a className="source-chip" href={source.url} key={`${source.title}-${sourceIndex}`} target="_blank" rel="noreferrer"><Icon name="book" size={12} />{source.title}<Icon name="chevron" size={12} /></a> : <span className="source-chip" key={`${source.title}-${sourceIndex}`}><Icon name="book" size={12} />{source.title}</span>)}</div></div>}
									<time className="message-time">{message.time}</time>
								</div>
								{message.role === 'user' && <div className="avatar avatar-you message-user-avatar">G</div>}
							</article>)}
							{isSending && <div className="message-row" role="status"><div className="assistant-avatar"><Icon name="heart" size={16} /></div><div className="message-content"><div className="message-author">Cardia <span>searching indexed sources…</span></div></div></div>}
						</div>

						<div className="suggestions"><span>{messages.length === 0 ? 'START WITH A QUESTION' : 'TRY ANOTHER QUESTION'}</span><div>{suggestions.map((suggestion) => <button key={suggestion} disabled={isSending} onClick={() => void askQuestion(suggestion)}>{suggestion}<Icon name="arrow" size={13} /></button>)}</div></div>

						<form className="composer" onSubmit={sendMessage}>
							<div className="ask-input-row">
								<button type="button" className={`ask-plus ${showAttachmentMenu ? 'ask-plus-open' : ''}`} aria-label="Toggle attachment options" aria-expanded={showAttachmentMenu} onClick={() => setShowAttachmentMenu((current) => !current)}>+</button>
								<textarea ref={questionInputRef} aria-label="Ask a heart health question" placeholder="Ask Cardia" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} rows={1} />
								<button className="send-button" type="submit" aria-label="Send message" disabled={!draft.trim() || isSending}><Icon name="send" size={17} /></button>
							</div>

							{(attachedFiles.length > 0 || showLinkInput) && <div className="attachment-list">
								{attachedFiles.map((file, index) => <span className="attachment-chip" key={`${file.name}-${index}`}><Icon name="paperclip" size={12} />{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttachedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button></span>)}
								{showLinkInput && <span className="link-chip"><Icon name="book" size={12} /><input className="link-input" type="url" aria-label="Web page link" placeholder="Paste a public web link…" value={attachmentLink} onChange={(event) => setAttachmentLink(event.target.value)} /><button type="button" aria-label="Remove web link" onClick={() => { setAttachmentLink(''); setShowLinkInput(false) }}>×</button></span>}
							</div>}

							{showAttachmentMenu && <div className="attachment-popover">
								<input ref={fileInputRef} className="hidden-file-input" type="file" accept="application/pdf,image/*" multiple onChange={selectAttachments} />
								<button type="button" className="attachment-upload" onClick={() => fileInputRef.current?.click()}>
									<span className="attachment-upload-icon"><Icon name="paperclip" size={19} /></span>
									<span className="attachment-upload-copy"><strong>Add photos &amp; files</strong><small>Upload from computer</small></span>
								</button>
								<button type="button" className="attachment-link-button" aria-label="Add web link" onClick={() => { setShowLinkInput((current) => !current); setShowAttachmentMenu(false) }}><Icon name="book" size={16} /><span>Link</span></button>
							</div>}
						</form>
						<div className="bottom-note"><Icon name="shield" size={13} /> General education only—not a diagnosis or emergency service.</div>
					</section>

					<aside className="insights-column">
						<div className="side-card welcome-card"><div className="section-card-heading"><span className="card-icon mint"><Icon name="activity" size={18} /></span><div><h2>Your readings</h2><p>No device or health account connected.</p></div></div><div className="vitals-empty"><Icon name="heart" size={18} /><p>Your vitals will appear here once a secure health-data connection is available.</p></div><span className="connection-note">CONNECTION NOT CONFIGURED</span></div>

						<div className="side-card trust-card"><div className="section-card-heading"><span className="card-icon lavender"><Icon name="sparkle" size={17} /></span><div><h2>How answers work</h2><p>Retrieval-augmented generation.</p></div></div><div className="preview-detail"><strong>Find relevant passages</strong><p>Your question is embedded and matched against indexed source chunks in the vector database.</p></div><div className="preview-detail"><strong>Generate with citations</strong><p>The model receives retrieved passages and returns an answer with source links when available.</p></div></div>

						<div className="safety-card"><div className="safety-icon"><Icon name="heart" size={17} /></div><div><strong>Need urgent help?</strong><p>If you have chest pain, severe shortness of breath, fainting, or other emergency symptoms, call your local emergency number now.</p></div></div>
						</aside>
				</div>

				<nav className="mobile-nav" aria-label="Mobile navigation">{navItems.map((item) => <button key={item.label} className={activeNav === item.label ? 'mobile-nav-active' : ''} onClick={() => setActiveNav(item.label)}><Icon name={item.icon} size={19} /><span>{item.label === 'My vitals' ? 'Vitals' : item.label}</span></button>)}</nav>
			</section>
		</main>
	)
}
