import { translate } from './i18n/labels'
import { languages, locale } from './i18n/languages'
import { createRoot } from 'react-dom/client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { MotionConfig, motion } from 'motion/react'
import {
  AudioLines,
  Bell,
  BookHeart,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleAlert,
  Ellipsis,
  Globe2,
  House,
  LoaderCircle,
  LockKeyhole,
  Moon,
  Settings,
  Sun,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { api, initAuth, offlineDemo, previewOnly, toggleDemo, usbTest } from './shared/api'
import { Data, describe, useApp, type Dialog, type Page, type Translator } from './shared/context'
import type { Config, State } from './shared/types'
import { Avatar, Brand } from './shared/ui'
import Assistant from './features/Assistant'
import { Home, HomeDialog, Inbox, Reminders } from './features/Home'
import { Auth } from './features/Auth'
import { Family, Preferences, ProfileDialog } from './features/Family'
import { Collection, SharingDialog } from './features/Sharing'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import './styles.css'

const pages: Record<Page, [LucideIcon, string, string]> = {
  home: [House, 'Home', 'होम'],
  assistant: [AudioLines, 'Assistant', 'सहायक'],
  family: [UsersRound, 'My family', 'मेरा परिवार'],
  memories: [BookHeart, 'Memories', 'यादें'],
  reminders: [CalendarCheck, 'Reminders', 'रिमाइंडर'],
  inbox: [Bell, 'Inbox', 'इनबॉक्स'],
  privacy: [LockKeyhole, 'Privacy', 'गोपनीयता'],
  settings: [Settings, 'Settings', 'सेटिंग्स'],
}
const nav = Object.keys(pages) as Page[]
function currentPage(): Page {
  const hash = window.location.hash.slice(1) as Page
  return nav.includes(hash) ? hash : 'home'
}
const label = (page: Page, t: Translator) => t(pages[page][1], pages[page][2])

function Navigation({ page }: { page: Page }) {
  const {
    state: { me },
    go,
    show,
    t,
    config,
  } = useApp()
  function navItem(id: Page) {
    const Icon = pages[id][0]
    return (
      <button
        className="nav-link"
        aria-current={id === page ? 'page' : undefined}
        key={id}
        onClick={() => go(id)}
      >
        <Icon size={21} />
        <span>{label(id, t)}</span>
      </button>
    )
  }
  return (
    <>
      <aside className="sidebar">
        <button onClick={() => go('home')}>
          <Brand />
        </button>
        <nav>{nav.slice(0, 6).map(navItem)}</nav>
        <div className="nav-bottom">
          {nav.slice(6).map(navItem)}
          <button className="account" onClick={() => show({ kind: 'account' })}>
            <Avatar member={me} size={42} />
            <span className="truncate">
              {me.name}
              <small>
                {config.demo ? t('Demo profile', 'डेमो प्रोफ़ाइल') : t('My profile', 'मेरी प्रोफ़ाइल')}
              </small>
            </span>
            <ChevronsUpDown size={17} />
          </button>
        </div>
      </aside>
      <nav className="mobile-nav">
        {nav.slice(0, 4).map(navItem)}
        <button
          className="nav-link"
          onClick={() => show({ kind: 'more' })}
          aria-current={nav.indexOf(page) > 3 ? 'page' : undefined}
        >
          <Ellipsis size={22} />
          {t('More', 'और')}
        </button>
      </nav>
    </>
  )
}

function Top({ page }: { page: Page }) {
  const {
    state: { me, inbox, items },
    show,
    go,
    t,
  } = useApp()
  const now = new Date()
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: me.timezone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  )
  const greeting =
    hour < 12
      ? t('Good morning', 'सुप्रभात')
      : hour < 17
        ? t('Good afternoon', 'नमस्ते')
        : t('Good evening', 'शुभ संध्या')
  const date = now.toLocaleDateString(locale(me.language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: me.timezone,
  })
  const unread =
    inbox.some((n) => !n.read) || items.some((i) => i.status === 'pending' && i.subject_id === me.id)
  const DayIcon = hour >= 18 || hour < 5 ? Moon : Sun
  return (
    <header className={page === 'home' ? 'main-top home-top' : 'main-top'}>
      {page === 'home' && (
        <div className="mobile-brand">
          <Brand />
        </div>
      )}
      {page === 'home' ? (
        <div className="greeting">
          <h1>
            {greeting}, {me.name.split(' ')[0]} <DayIcon size={31} className="day-icon" />
          </h1>
          <p className="date">{date}</p>
        </div>
      ) : (
        <h1>{label(page, t)}</h1>
      )}
      <div className="row header-actions">
        <button
          className="language-btn"
          aria-label={t('Language', 'भाषा')}
          onClick={() => show({ kind: 'language' })}
        >
          <Globe2 size={18} />
          <span>{languages[me.language][0]}</span>
          <ChevronDown size={14} />
        </button>
        <button
          className="icon-btn outlined bell"
          aria-label={t('Notifications', 'सूचनाएँ')}
          onClick={() => go('inbox')}
        >
          <Bell size={20} />
          {unread && <i />}
        </button>
        <button
          className="mobile-user"
          aria-label={t('Profile', 'प्रोफ़ाइल')}
          onClick={() => show({ kind: 'account' })}
        >
          <Avatar member={me} size={39} />
        </button>
      </div>
    </header>
  )
}

function Dialogs({ dialog }: { dialog: Dialog }) {
  switch (dialog.kind) {
    case 'review':
    case 'create':
      return <SharingDialog dialog={dialog} />
    case 'reminder':
    case 'nudge':
    case 'contact':
      return <HomeDialog dialog={dialog} />
    default:
      return <ProfileDialog dialog={dialog} pages={pages} />
  }
}

function Shell({ config }: { config: Config }) {
  const [state, setState] = useState<State>()
  const [page, setPage] = useState<Page>(currentPage)
  const [start, setStart] = useState<{ text?: string; voice?: boolean }>({})
  const [dialog, show] = useState<Dialog | null>(null)
  const [message, setMessage] = useState({ text: '', error: false })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dark, setDark] = useState(localStorage.getItem('theme') === 'dark')
  const requests = useRef(0)
  const pending = useRef(false)
  useEffect(() => {
    if (!['android', 'preview-apk', 'usb-apk'].includes(import.meta.env.MODE)) return
    const listener = import('@capacitor/app').then(({ App }) =>
      App.addListener('backButton', ({ canGoBack }) => {
        const modal = document.querySelector('dialog[open]')
        if (modal) modal.dispatchEvent(new Event('cancel'))
        else if (canGoBack) history.back()
        else if (location.hash && location.hash !== '#home') location.hash = 'home'
        else void App.minimizeApp()
      }),
    )
    return () => {
      void listener.then((handle) => handle.remove())
    }
  }, [])
  const refresh = useCallback(async () => {
    const req = ++requests.current
    const data = await api<State>('/state')
    if (req === requests.current) {
      setState(data)
      setError('')
    }
  }, [])
  useEffect(() => {
    const update = () => refresh().catch((e) => setError(describe(e)))
    update()
    function poll() {
      if (document.visibilityState === 'visible' && !pending.current) update()
    }
    const timer = window.setInterval(poll, 30000)
    const changePage = () => {
      show(null)
      setStart({})
      setPage(currentPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', changePage)
    document.addEventListener('visibilitychange', poll)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('popstate', changePage)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [refresh])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    document.documentElement.lang = state?.me.language || 'en'
    document.title = translate(state?.me.language ?? 'en', pages[page][1], pages[page][2]) + ' · Vayam'
  }, [state?.me.language, page])
  useEffect(() => {
    if (!message.text) return
    const timer = setTimeout(() => setMessage({ text: '', error: false }), 5000)
    return () => clearTimeout(timer)
  }, [message])
  const notify = (text: string) => setMessage({ text, error: false })
  async function mutate(path: string, body?: object, method = 'POST', success?: string) {
    if (pending.current) return false
    setBusy(true)
    pending.current = true
    try {
      await api(path, method, body)
      await refresh()
      if (success) notify(success)
      return true
    } catch (e) {
      setMessage({ text: describe(e), error: true })
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  if (!state) return <Loading error={error} />
  const { me } = state
  const t: Translator = (en, hi) => translate(me.language, en, hi)
  const go = (next: Page, options = {}) => {
    show(null)
    setStart(options)
    if (next !== page) history.pushState({}, '', '#' + next)
    setPage(next)
    window.scrollTo(0, 0)
  }
  const value = {
    state,
    config,
    show,
    go,
    t,
    refresh,
    mutate,
    busy,
    notify,
    dark,
    toggleTheme: () => setDark(!dark),
    alert: message,
  }
  return (
    <Data.Provider value={value}>
      <div className={'app' + (me.elder ? ' elder' : '')}>
        <Navigation page={page} />
        <main>
          <Top page={page} />
          {offlineDemo && !previewOnly && page === 'home' && (
            <div className="guest-bar">
              <button onClick={() => show({ kind: 'account' })}>
                <UsersRound size={18} />
                {t('Switch demo profile', 'डेमो प्रोफ़ाइल बदलें')}
                <ChevronsUpDown size={16} />
              </button>
              <button onClick={toggleDemo}>{t('Exit demo', 'डेमो बंद करें')}</button>
            </div>
          )}
          {error && (
            <div role="alert" className="error row between">
              {error}
              <button onClick={() => location.reload()}>{t('Retry', 'फिर से')}</button>
            </div>
          )}
          <motion.div
            key={page}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {page === 'home' && <Home />}
            {page === 'assistant' && (
              // Discard unsent text and audio when the active profile changes.
              <Assistant key={me.id} initialText={start.text} voiceOpen={start.voice} />
            )}
            {page === 'family' && <Family />}
            {page === 'memories' && <Collection />}
            {page === 'reminders' && <Reminders />}
            {page === 'inbox' && <Inbox />}
            {page === 'privacy' && <Collection privacy />}
            {page === 'settings' && <Preferences key={me.language} />}
          </motion.div>
        </main>
        {dialog && <Dialogs dialog={dialog} key={dialog.kind} />}
        {message.text && !dialog && (
          <div className={'toast' + (message.error ? ' bad' : '')} role="status">
            {message.error ? <CircleAlert size={19} /> : <Check size={19} />} {message.text}
            <button onClick={() => notify('')} aria-label={t('Close', 'बंद करें')}>
              <X size={18} />
            </button>
          </div>
        )}
      </div>
    </Data.Provider>
  )
}

function Loading({ error }: { error: string }) {
  return (
    <div className="center-screen">
      <Brand />
      {error ? (
        <>
          <p>{error}</p>
          <p className="muted">
            {usbTest
              ? 'Connect your phone to the laptop and run Start-Vayam-USB.cmd.'
              : 'Check that the API is running and try again.'}
          </p>
          <button className="btn primary" onClick={() => location.reload()}>
            Retry
          </button>
          {offlineDemo && !previewOnly && (
            <button className="btn soft" onClick={toggleDemo}>
              Exit demo
            </button>
          )}
        </>
      ) : (
        <LoaderCircle className="animate-spin" aria-label="Loading" />
      )}
    </div>
  )
}

function App() {
  const connectedAndroid = import.meta.env.MODE === 'android' && !offlineDemo
  const [waiting, setWaiting] = useState(false)
  const [welcome, setWelcome] = useState(previewOnly && !sessionStorage.getItem('preview-started'))
  const [config, setConfig] = useState<Config>()
  const [error, setError] = useState('')
  const [user, setUser] = useState<string>()
  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    // A sleeping host can take a minute to answer. Keep the local demo available.
    const timer = connectedAndroid ? setTimeout(() => setWaiting(true), 2000) : undefined
    async function load() {
      const data = await api<Config>(
        '/config',
        'GET',
        undefined,
        typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(connectedAndroid ? 90000 : 12000)
          : undefined,
      )
      if (!data.demo) {
        const client = await initAuth()
        const auth = client.auth.onAuthStateChange((_event, session) => setUser(session?.user.id))
        unsubscribe = () => auth.data.subscription.unsubscribe()
        setUser((await client.auth.getSession()).data.session?.user.id)
      }
      setConfig(data)
    }
    load()
      .catch((e) => setError(describe(e)))
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      unsubscribe?.()
    }
  }, [])
  if (welcome)
    return (
      <div className="center-screen">
        <Brand />
        <h1>Family preview</h1>
        <p>Try the interview prompt, share it with Grandpa and switch profiles to see his inbox.</p>
        <p className="muted">
          Fictional profiles on this phone only. Use sample details. No live AI or sync. Changes reset
          when the session ends.
        </p>
        <button
          className="btn primary"
          onClick={() => {
            sessionStorage.setItem('preview-started', '1')
            setWelcome(false)
          }}
        >
          Explore Vayam
        </button>
      </div>
    )
  if (!config && waiting && !error) return <Auth connecting />
  if (!config) return error && !offlineDemo ? <Auth unavailable /> : <Loading error={error} />
  if (!offlineDemo && (usbTest || import.meta.env.MODE === 'android') && config.demo)
    return <Loading error="This server must have private sign-in enabled." />
  if (!config.demo && !user) return <Auth />
  return <Shell config={config} key={user} />
}

createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)

if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Online operation does not require installation support.
    })
  })
}
