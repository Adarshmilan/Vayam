import {
  AudioLines,
  Bell,
  BookHeart,
  CalendarCheck,
  ChevronDown,
  ChevronsUpDown,
  Ellipsis,
  Globe2,
  House,
  LockKeyhole,
  Moon,
  Settings,
  Sun,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { languages, locale } from '../i18n/languages'
import { useApp, type Page, type Translator } from '../shared/context'
import { Avatar, Brand } from '../shared/ui'

// Desktop, mobile and the browser title all use the same page labels.
export const pages: Record<Page, [LucideIcon, string, string]> = {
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
export function currentPage(): Page {
  const hash = window.location.hash.slice(1) as Page
  return nav.includes(hash) ? hash : 'home'
}
const label = (page: Page, t: Translator) => t(pages[page][1], pages[page][2])

export function Navigation({ page }: { page: Page }) {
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

export function Top({ page }: { page: Page }) {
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
