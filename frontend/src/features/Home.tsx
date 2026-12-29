import { useState } from 'react'
import {
  AudioLines,
  Bell,
  BellOff,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  Clock3,
  Ellipsis,
  Heart,
  LockKeyhole,
  MessageCircle,
  Mic,
  Phone,
  Plus,
  ShieldCheck,
  Square,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { useApp, when, type Dialog } from '../shared/context'
import { offlineDemo } from '../shared/api'
import { Avatar, Empty, Modal, Section } from '../shared/ui'
import { usePlayback } from '../voice/speech'
import type { Member, Nudge, Reminder } from '../shared/types'

export function Home() {
  const {
    state: { me, members, family, items, reminders },
    go,
    show,
    t,
  } = useApp()
  // In the offline demo the fourth slot belongs to a relative instead of Invite.
  const others = members.filter((p) => p.id !== me.id)
  const upcoming = [
    ...items
      .filter(
        (i) =>
          i.kind === 'event' &&
          i.event_time &&
          Date.parse(i.event_time) > Date.now() &&
          ['shared', 'private'].includes(i.status),
      )
      .map((i) => ({ id: i.id, time: i.event_time!, title: i.summary, kind: 'event' })),
    ...reminders
      .filter((r) => !r.done)
      .map((r) => ({ id: r.id, time: r.due_at, title: r.text, kind: 'reminder' })),
  ].sort((a, b) => (a.time || 'zzz').localeCompare(b.time || 'zzz'))
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <AudioLines size={20} />
            {t('Personal assistant', 'निजी सहायक')}
          </div>
          <h2>
            {me.elder
              ? t('How was your day?', 'आज आपका दिन कैसा रहा?')
              : t('What’s on your mind?', 'आप क्या सोच रहे हैं?')}
          </h2>
          <p>
            {me.elder
              ? t('Tell me a story or share a memory.', 'कोई कहानी या याद साझा करें।')
              : t(
                  'Plan your day, share an update, or just chat.',
                  'अपना दिन प्लान करें या थोड़ी बात करें।',
                )}
          </p>
          <div className="hero-buttons">
            <button className="btn primary" onClick={() => go('assistant', { voice: true })}>
              <Mic size={19} />
              {t('Talk to assistant', 'बात करें')}
            </button>
            <button className="btn" onClick={() => go('assistant')}>
              <MessageCircle size={18} />
              {t('Type instead', 'लिखें')}
            </button>
          </div>
        </div>
      </section>
      <div className="home-grid">
        <section>
          <Section title={t('Ways to connect', 'जुड़ने के तरीके')} page="inbox" />
          <Inbox preview />
        </section>
        <aside className="home-side">
          <section>
            <Section title={t('My family', 'मेरा परिवार')} page="family" />
            <div className="card family-preview">
              {(offlineDemo ? others : others.slice(0, 3)).map((person) => (
                <button
                  className="face"
                  key={person.id}
                  onClick={() => show({ kind: 'member', id: person.id })}
                >
                  <Avatar member={person} size={53} />
                  <span className="truncate">{person.name}</span>
                </button>
              ))}
              {family && !offlineDemo && (
                <button className="face add-face" onClick={() => show({ kind: 'invite' })}>
                  <span className="add-ring">
                    <Plus size={23} />
                  </span>
                  {t('Invite', 'आमंत्रण')}
                </button>
              )}
              {!family && (
                <button className="btn soft" onClick={() => show({ kind: 'setup' })}>
                  <Plus size={18} />
                  {t('Create or join a family', 'परिवार बनाएँ या जुड़ें')}
                </button>
              )}
            </div>
          </section>
          <section>
            <Section title={t('Coming up', 'आने वाले दिन')}>
              <button
                className="icon-btn add-button"
                aria-label={t('Add reminder', 'रिमाइंडर जोड़ें')}
                onClick={() => show({ kind: 'reminder' })}
              >
                <Plus size={21} />
              </button>
            </Section>
            {!upcoming.length ? (
              <Empty icon={CalendarDays} title={t('No plans yet', 'अभी कोई योजना नहीं')} />
            ) : (
              <div className="card plans">
                {upcoming.slice(0, 4).map((u) => (
                  <button
                    className="plan"
                    key={u.id}
                    onClick={() =>
                      u.kind === 'event' ? show({ kind: 'review', id: u.id }) : go('reminders')
                    }
                  >
                    <span className={'icon-box ' + u.kind}>
                      {u.kind === 'event' ? <CalendarDays size={19} /> : <Bell size={19} />}
                    </span>
                    <span>
                      {u.title}
                      <small>{u.time ? when(u.time, me) : t('Anytime', 'कभी भी')}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  )
}

export function Contacts({ person }: { person: Member }) {
  const { show, t } = useApp()
  if (!person.phone)
    return <span className="muted">{t('No phone number shared', 'फ़ोन नंबर साझा नहीं किया है')}</span>
  return (
    <div className="row contact-actions">
      <button
        className="btn soft small"
        onClick={() => show({ kind: 'contact', id: person.id, method: 'call' })}
      >
        <Phone size={16} />
        {t('Call', 'कॉल करें')}
      </button>
      <button
        className="btn small"
        onClick={() => show({ kind: 'contact', id: person.id, method: 'message' })}
      >
        <MessageCircle size={16} />
        {t('Message', 'संदेश')}
      </button>
    </div>
  )
}

export function Inbox({ preview = false }: { preview?: boolean }) {
  const {
    state: { me, inbox, items, members },
    config,
    t,
    show,
    go,
    mutate,
  } = useApp()
  const player = usePlayback(me.language, config.sarvam)
  const pending = items.filter((i) => i.status === 'pending' && i.subject_id === me.id)
  return (
    <div className={'stack ' + (preview ? '' : 'narrow')}>
      {pending.map((item) => (
        <button
          className="approval card row"
          key={item.id}
          onClick={() => show({ kind: 'review', id: item.id })}
        >
          <ShieldCheck />
          {t('A family update needs your approval', 'आपकी सहमति की ज़रूरत है')}
          <ChevronRight size={18} />
        </button>
      ))}
      {!inbox.length && !pending.length && (
        <Empty icon={Heart} title={t('You’re all caught up', 'आपने सब देख लिया')}>
          <p className="muted">
            {t(
              'Family suggestions and check-ins will appear here.',
              'परिवार के सुझाव और बातचीत के निमंत्रण यहाँ दिखेंगे।',
            )}
          </p>
          <button className="btn soft" onClick={() => go('family')}>
            {t('Visit my family', 'मेरा परिवार')}
          </button>
        </Empty>
      )}
      {inbox.slice(0, preview ? 3 : undefined).map((n) => {
        const person = members.find((p) => p.id === n.person_id)
        const isMemory = n.kind === 'memory'
        const isCheckin = n.kind === 'checkin'
        const title =
          person?.name ?? (isCheckin ? t('Daily check-in', 'आज की बातचीत') : t('Reminder', 'रिमाइंडर'))
        const playing = player.current === n.text
        return (
          <article className="card nudge" key={n.id}>
            {person ? (
              <Avatar member={person} size={51} />
            ) : (
              <span className="icon-box">{isCheckin ? <AudioLines /> : <Bell />}</span>
            )}
            <div className="nudge-body">
              <div className="row nudge-title">
                <h3>{title}</h3>
                {person && (
                  <span className={'tag ' + n.kind}>
                    {isMemory ? <BookOpen size={14} /> : <CalendarDays size={14} />}
                    {isMemory
                      ? t('Memory', 'याद')
                      : n.phase === 'after'
                        ? t('Follow-up', 'बाद में बात करें')
                        : t('Upcoming event', 'कार्यक्रम')}
                  </span>
                )}
                {!preview && !n.read && <i className="unread" />}
                <button
                  className="icon-btn options"
                  aria-label={t('Options for ', 'विकल्प ') + title}
                  onClick={() => show({ kind: 'nudge', id: n.id })}
                >
                  <Ellipsis size={21} />
                </button>
              </div>
              <p>{n.text}</p>
              <div className="row between">
                {person ? (
                  <Contacts person={person} />
                ) : (
                  <button
                    className="btn soft small"
                    onClick={() => {
                      void mutate('/inbox/' + n.id + '/read')
                      if (isCheckin) go('assistant', { voice: true })
                      else go('reminders')
                    }}
                  >
                    {isCheckin ? t('Start talking', 'बात करें') : t('View reminders', 'रिमाइंडर देखें')}
                  </button>
                )}
                <button
                  className="icon-btn"
                  title={t('Listen', 'सुनें')}
                  aria-label={t('Listen', 'सुनें')}
                  onClick={() => void player.play(n.text)}
                >
                  {playing ? <Square size={16} /> : <Volume2 size={19} />}
                </button>
              </div>
            </div>
          </article>
        )
      })}
      {player.error && (
        <p className="error" role="alert">
          {player.error}
        </p>
      )}
    </div>
  )
}

function NudgeActions({ n }: { n: Nudge }) {
  const {
    t,
    show,
    mutate,
    busy,
    state: { members },
  } = useApp()
  const person = members.find((p) => p.id === n.person_id)
  async function act(action: string, msg: string) {
    if (await mutate('/inbox/' + n.id + '/' + action, undefined, 'POST', msg)) show(null)
  }
  return (
    <Modal title={t('Suggestion options', 'सुझाव के विकल्प')}>
      <p className="muted">{n.text}</p>
      <fieldset disabled={busy} className="menu-list">
        {n.item_id && (
          <button onClick={() => show({ kind: 'review', id: n.item_id! })}>
            <BookOpen />
            {t('View shared update', 'अपडेट देखें')}
          </button>
        )}
        {!n.read && (
          <button onClick={() => act('read', t('Marked as read', 'पढ़ लिया'))}>
            <CheckCheck />
            {t('Mark as read', 'पढ़ लिया')}
          </button>
        )}
        <button onClick={() => act('snooze', t('Snoozed for an hour', 'एक घंटे बाद'))}>
          <Clock3 />
          {t('Remind me in an hour', 'एक घंटे बाद बताएँ')}
        </button>
        <button onClick={() => act('useful', t('Feedback saved', 'प्रतिक्रिया सहेजी'))}>
          <ThumbsUp />
          {t('This was helpful', 'यह उपयोगी था')}
        </button>
        {person && (
          <>
            <button onClick={() => act('connected', t('Thanks for letting us know', 'धन्यवाद'))}>
              <Heart />
              {t('We connected', 'हमारी बात हुई')}
            </button>
            <button
              onClick={() =>
                act('mute', t('Muted. Change this in Settings.', 'म्यूट किया, सेटिंग्स में बदलें।'))
              }
            >
              <BellOff />
              {t('Mute suggestions about ', 'इनके सुझाव बंद करें ')}
              {person.name}
            </button>
          </>
        )}
        <button onClick={() => act('dismiss', t('Dismissed', 'हटा दिया'))}>
          <X />
          {t('Dismiss', 'हटाएँ')}
        </button>
      </fieldset>
    </Modal>
  )
}

export function Reminders() {
  const {
    state: { reminders, me },
    show,
    t,
    mutate,
    busy,
  } = useApp()
  const [deleting, setDeleting] = useState<string>()
  const sorted = [...reminders].sort(
    (a, b) => Number(a.done) - Number(b.done) || (a.due_at || 'z').localeCompare(b.due_at || 'z'),
  )
  function toggle(r: Reminder) {
    void mutate('/reminders/' + r.id, { done: !r.done }, 'PATCH')
  }
  return (
    <div className="stack narrow">
      <div className="toolbar">
        <p className="hint">
          <LockKeyhole size={16} />
          {t('Only you can see these.', 'इन्हें केवल आप देख सकते हैं।')}
        </p>
        <button className="btn primary" onClick={() => show({ kind: 'reminder' })}>
          <Plus />
          {t('Add reminder', 'रिमाइंडर जोड़ें')}
        </button>
      </div>
      {!sorted.length && <Empty icon={Bell} title={t('No reminders yet', 'कोई रिमाइंडर नहीं')} />}
      {sorted.map((r) => (
        <div className="card list-entry" key={r.id}>
          <button
            className={'row grow reminder-item' + (r.done ? ' done' : '')}
            aria-pressed={r.done}
            onClick={() => toggle(r)}
            disabled={busy}
          >
            <span className="checkbox">{r.done && <Check size={16} />}</span>
            <span>
              {r.text}
              <small>{r.due_at ? when(r.due_at, me) : t('Anytime', 'कभी भी')}</small>
            </span>
          </button>
          {deleting === r.id ? (
            <div className="row">
              <button
                className="danger"
                onClick={() => void mutate('/reminders/' + r.id, undefined, 'DELETE')}
              >
                {t('Delete', 'मिटाएँ')}
              </button>
              <button
                className="icon-btn"
                aria-label={t('Cancel', 'रद्द करें')}
                onClick={() => setDeleting(undefined)}
              >
                <X size={19} />
              </button>
            </div>
          ) : (
            <button
              className="icon-btn"
              aria-label={t('Remove reminder', 'रिमाइंडर हटाएँ')}
              onClick={() => setDeleting(r.id)}
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

function AddReminder() {
  const { t, mutate, show, busy } = useApp()
  const [text, setText] = useState('')
  const [time, setTime] = useState('')
  return (
    <Modal title={t('New reminder', 'नया रिमाइंडर')}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await mutate(
              '/reminders',
              { text, due_at: time ? new Date(time).toISOString() : null },
              'POST',
              t('Reminder saved', 'रिमाइंडर सहेजा'),
            )
          )
            show(null)
        }}
      >
        <label>
          {t('Remind me to', 'मुझे याद दिलाएँ')}
          <input
            required
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('Call home', 'घर पर फ़ोन करें')}
          />
        </label>
        <label>
          {t('When (optional, device time)', 'कब (डिवाइस के समय पर)')}
          <input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <p className="hint">
          <LockKeyhole size={15} />
          {t('Private to you', 'केवल आपके लिए')}
        </p>
        <button className="btn primary" disabled={!text.trim() || busy}>
          {t('Save reminder', 'सहेजें')}
        </button>
      </form>
    </Modal>
  )
}

function Contact({ person, call }: { person: Member; call: boolean }) {
  const { config, t } = useApp()
  const [text, setText] = useState('')
  const [dial, setDial] = useState('')
  const number = person.phone?.replace(/[^+0-9]/g, '')
  const sample = config.demo && number?.startsWith('+91000000000')
  const target = sample ? dial.replace(/[^+0-9]/g, '') : number
  const uri = call ? 'tel:' + target : 'sms:' + target + '?body=' + encodeURIComponent(text)
  return (
    <Modal title={(call ? t('Call ', 'कॉल करें ') : t('Message ', 'संदेश भेजें ')) + person.name}>
      <div className="row">
        <Avatar member={person} />
        <strong>{person.phone}</strong>
      </div>
      {!call && (
        <label className="field">
          {t('Your message', 'आपका संदेश')}
          <textarea
            rows={3}
            placeholder={t('Write a message…', 'लिखें…')}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      )}
      {sample && (
        <label className="field">
          {t('Try with a number on your device', 'अपने डिवाइस पर नंबर डालें')}
          <input
            type="tel"
            autoComplete="off"
            maxLength={22}
            value={dial}
            onChange={(e) => setDial(e.target.value)}
            placeholder="+91 …"
          />
          <small>
            {t(
              'This profile uses a sample number. Vayam won’t save the number you enter.',
              'यह एक डेमो नंबर है। आपका दिया हुआ नंबर सहेजा नहीं जाएगा।',
            )}
          </small>
        </label>
      )}
      {target && /^\+?\d{6,15}$/.test(target) && (
        <a className="btn primary" href={uri}>
          {call ? t('Open dialler', 'डायलर खोलें') : t('Open messages', 'मैसेज ऐप खोलें')}
        </a>
      )}
      {!call && <CopyMessage text={text} />}
    </Modal>
  )
}

function CopyMessage({ text }: { text: string }) {
  const { notify, t } = useApp()
  return (
    <button
      className="btn"
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          notify(t('Message copied', 'संदेश कॉपी किया'))
        } catch {
          notify(t('Select the text to copy manually.', 'संदेश चुनकर कॉपी करें।'))
        }
      }}
    >
      {t('Copy message', 'संदेश कॉपी करें')}
    </button>
  )
}

export function HomeDialog({ dialog }: { dialog: Dialog }) {
  const { state, t } = useApp()
  if (dialog.kind === 'reminder') return <AddReminder />
  if (dialog.kind === 'nudge') {
    const n = state.inbox.find((n) => n.id === dialog.id)
    if (n) return <NudgeActions n={n} />
  }
  if (dialog.kind === 'contact') {
    const person = state.members.find((p) => p.id === dialog.id)
    if (person?.phone) return <Contact person={person} call={dialog.method === 'call'} />
  }
  return <Modal title={t('No longer available', 'अब उपलब्ध नहीं')} />
}
