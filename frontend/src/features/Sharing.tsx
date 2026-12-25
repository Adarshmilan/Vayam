import { useState } from 'react'
import {
  BookHeart,
  CalendarDays,
  Check,
  ChevronRight,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { describe, localInput, useApp, when, type Dialog, type Translator } from '../shared/context'
import { api } from '../shared/api'
import type { Item } from '../shared/types'
import { Avatar, Empty, InlineError, Modal } from '../shared/ui'

function statusLabel(status: Item['status'], t: Translator) {
  return {
    draft: t('Private draft', 'निजी ड्राफ़्ट'),
    private: t('Private', 'निजी'),
    shared: t('Shared', 'साझा'),
    pending: t('Awaiting approval', 'सहमति बाकी'),
    revoked: t('Withdrawn', 'वापस लिया'),
  }[status]
}

export function ItemList({ items }: { items: Item[] }) {
  const {
    state: { me, members },
    show,
    t,
  } = useApp()
  if (!items.length)
    return (
      <Empty icon={BookHeart} title={t('Nothing here yet', 'यहाँ अभी कुछ नहीं है')}>
        <button className="text-link" onClick={() => show({ kind: 'create' })}>
          {t('Write an update', 'अपडेट लिखें')}
          <ChevronRight size={17} />
        </button>
      </Empty>
    )
  return (
    <div className="item-grid">
      {items.map((i) => {
        const person = members.find((m) => m.id === i.subject_id) || me
        return (
          <button className="card item" key={i.id} onClick={() => show({ kind: 'review', id: i.id })}>
            <div className="row">
              <Avatar member={person} size={42} />
              <strong>{person.name}</strong>
              <span className={'tag ml-auto ' + i.kind}>
                {i.kind === 'memory' ? <BookHeart size={15} /> : <CalendarDays size={15} />}
                {i.kind === 'memory' ? t('Memory', 'याद') : t('Event', 'कार्यक्रम')}
              </span>
            </div>
            <p>{i.summary}</p>
            <div className="row between">
              <small>{when(i.event_time || i.created_at, me, !!i.event_time)}</small>
              <span className="hint">
                {i.status === 'shared' ? <UsersRound size={15} /> : <LockKeyhole size={14} />}
                {statusLabel(i.status, t)}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

export function Collection({ privacy = false }: { privacy?: boolean }) {
  const {
    state: { me, items },
    t,
    show,
    go,
  } = useApp()
  const [filter, setFilter] = useState(0)
  const visible = items.filter((i) =>
    privacy ? i.owner_id === me.id || i.subject_id === me.id : i.kind === 'memory',
  )
  const tabs = privacy
    ? [t('All', 'सभी'), t('Private', 'निजी'), t('Pending', 'सहमति बाकी'), t('Shared', 'साझा')]
    : [t('All', 'सभी'), t('My memories', 'मेरी यादें'), t('From family', 'परिवार की')]
  const filtered = visible.filter((i) => {
    if (!filter) return true
    if (!privacy) return (i.owner_id === me.id) === (filter === 1)
    if (filter === 1) return !['pending', 'shared'].includes(i.status)
    return i.status === (filter === 2 ? 'pending' : 'shared')
  })
  return (
    <div className="stack roomy">
      {privacy && (
        <div className="card privacy-note row">
          <ShieldCheck size={28} />
          <div>
            <h3>{t('You choose what to share', 'आपकी सहमति से ही साझा होगा')}</h3>
            <p className="muted">
              {t(
                'Chats stay private. Review individual updates, see who has access, or withdraw sharing. You can clear chat history in Assistant.',
                'चैट निजी है। अपडेट देखें, अनुमति वापस लें या सहायक में चैट हटाएँ।',
              )}
            </p>
            <button className="text-link" onClick={() => go('assistant')}>
              {t('Open assistant', 'सहायक खोलें')}
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="toolbar">
        <div className="segmented">
          {tabs.map((tab, index) => (
            <button key={tab} aria-pressed={index === filter} onClick={() => setFilter(index)}>
              {tab}
            </button>
          ))}
        </div>
        <button className="btn primary" onClick={() => show({ kind: 'create' })}>
          <Plus size={18} />
          {privacy ? t('Add update', 'अपडेट जोड़ें') : t('Add memory', 'याद जोड़ें')}
        </button>
      </div>
      <ItemList items={filtered} />
    </div>
  )
}

function Editor({ item }: { item?: Item }) {
  const {
    state: { me, members, family },
    show,
    notify,
    t,
    mutate,
    refresh,
    busy,
  } = useApp()
  const [kind, setKind] = useState<Item['kind']>(item?.kind || 'memory')
  const [summary, setSummary] = useState(item?.summary || '')
  const [event, setEvent] = useState(localInput(item?.event_time))
  const [subject, setSubject] = useState(item?.subject_id || me.id)
  const [recipients, setRecipients] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const others = members.filter((m) => m.id !== me.id)
  const thirdParty = subject !== me.id
  const path = '/items/' + item?.id
  const fields = {
    kind,
    summary,
    subject_id: subject,
    event_time: kind === 'event' && event ? new Date(event).toISOString() : null,
  }

  async function createDraft() {
    setSaving(true)
    setError('')
    try {
      const { id } = await api<{ id: string }>('/items', 'POST', fields)
      await refresh()
      show({ kind: 'review', id })
    } catch (e) {
      setError(describe(e))
    } finally {
      setSaving(false)
    }
  }
  async function share() {
    if (!recipients.length || !item) return
    const ok = await mutate(path + '/share', {
      summary,
      subject_id: subject,
      event_time: fields.event_time,
      recipient_ids: recipients,
    })
    if (ok) {
      show(null)
      notify(
        thirdParty
          ? t('Sent for approval', 'सहमति के लिए भेजा')
          : t('Shared with selected family members', 'चुने गए सदस्यों से साझा किया'),
      )
    }
  }
  return (
    <Modal title={item ? t('Review sharing', 'साझा करने से पहले देखें') : t('New update', 'नया अपडेट')}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          if (item) void share()
          else void createDraft()
        }}
      >
        {!item && (
          <div className="segmented">
            <button type="button" aria-pressed={kind === 'memory'} onClick={() => setKind('memory')}>
              {t('Memory', 'याद')}
            </button>
            <button type="button" aria-pressed={kind === 'event'} onClick={() => setKind('event')}>
              {t('Event', 'कार्यक्रम')}
            </button>
          </div>
        )}
        <label>
          {t('Who is this about?', 'किसके बारे में है?')}
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === me.id ? t('Me', 'मैं') : m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {kind === 'memory'
            ? t('Memory teaser', 'याद की झलक')
            : t('Event summary', 'कार्यक्रम का विवरण')}
          <textarea
            maxLength={500}
            required
            rows={3}
            value={summary}
            placeholder={t(
              'Share just enough to start a conversation…',
              'बात शुरू करने के लिए थोड़ी सी जानकारी…',
            )}
            onChange={(e) => setSummary(e.target.value)}
          />
        </label>
        {kind === 'event' && (
          <label>
            {t('Date and time (device time)', 'तारीख और समय (डिवाइस का समय)')}
            <input
              required
              type="datetime-local"
              value={event}
              onChange={(e) => setEvent(e.target.value)}
            />
          </label>
        )}
        {!item ? (
          <>
            <p className="hint">
              <LockKeyhole size={16} />
              {t(
                'Saved privately first. Choose who can see it next.',
                'पहले निजी रूप से सहेजा जाएगा। फिर चुनें कि कौन देख सके।',
              )}
            </p>
            <InlineError error={error} />
            <button disabled={saving || !summary.trim()} className="btn primary">
              {t('Save and review', 'सहेजें और देखें')}
            </button>
          </>
        ) : (
          <>
            {!!others.length && (
              <fieldset className="selection">
                <legend>{t('Share with', 'इनके साथ साझा करें')}</legend>
                {others.map((p) => (
                  <label key={p.id} className="row">
                    <Avatar member={p} size={34} />
                    {p.name}
                    <input
                      type="checkbox"
                      checked={recipients.includes(p.id)}
                      onChange={(e) =>
                        setRecipients(
                          e.target.checked
                            ? [...recipients, p.id]
                            : recipients.filter((id) => p.id !== id),
                        )
                      }
                    />
                  </label>
                ))}
              </fieldset>
            )}
            <p className="hint">
              <ShieldCheck size={18} />
              {thirdParty
                ? t(
                    'This person must approve the summary and recipients before anyone else can see it.',
                    'पहले इस सदस्य की अनुमति ली जाएगी।',
                  )
                : t(
                    'Only this summary and event details will be shared. Your chat stays private.',
                    'केवल यह सारांश और तारीख साझा होगी। चैट निजी रहेगी।',
                  )}
            </p>
            {others.length ? (
              <button className="btn primary" disabled={!summary.trim() || !recipients.length || busy}>
                {thirdParty
                  ? t('Request approval', 'सहमति माँगें')
                  : t('Share with selected', 'चुने हुए लोगों से साझा करें')}
              </button>
            ) : (
              <button
                className="btn soft"
                type="button"
                onClick={() => show({ kind: family ? 'invite' : 'setup' })}
              >
                {t('Add family first', 'पहले परिवार जोड़ें')}
              </button>
            )}
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (
                  await mutate(
                    path + '/private',
                    { summary, subject_id: subject, event_time: fields.event_time },
                    'POST',
                    t('Kept private', 'निजी रखा'),
                  )
                )
                  show(null)
              }}
            >
              <LockKeyhole size={16} />
              {t('Keep private', 'निजी रखें')}
            </button>
            <DeleteItem item={item} />
          </>
        )}
      </form>
    </Modal>
  )
}

function DeleteItem({ item }: { item: Item }) {
  const { mutate, show, t, busy } = useApp()
  const [confirm, setConfirm] = useState(false)
  return confirm ? (
    <div className="row between">
      <button
        type="button"
        disabled={busy}
        className="danger"
        onClick={async () => {
          if (
            await mutate('/items/' + item.id, undefined, 'DELETE', t('Update deleted', 'अपडेट मिटाया'))
          )
            show(null)
        }}
      >
        {t('Delete permanently', 'हमेशा के लिए मिटाएँ')}
      </button>
      <button type="button" className="text-link" onClick={() => setConfirm(false)}>
        {t('Cancel', 'रद्द करें')}
      </button>
    </div>
  ) : (
    <button type="button" className="text-link danger" onClick={() => setConfirm(true)}>
      <Trash2 size={15} />
      {t('Delete update', 'अपडेट मिटाएँ')}
    </button>
  )
}

function Review({ item }: { item: Item }) {
  const {
    state: { me, members },
    mutate,
    show,
    t,
    busy,
  } = useApp()
  const author = item.owner_id === me.id
  const subject = item.subject_id === me.id
  const pending = item.status === 'pending'
  const by = members.find((p) => p.id === item.owner_id)
  if (author && !['pending', 'shared'].includes(item.status)) return <Editor item={item} />
  async function respond(action: string) {
    if (
      await mutate(
        '/items/' + item.id + '/' + action,
        undefined,
        'POST',
        t('Sharing updated', 'अनुमति बदल दी गई'),
      )
    )
      show(null)
  }
  return (
    <Modal title={statusLabel(item.status, t)}>
      {by && (
        <div className="row">
          <Avatar member={by} size={40} />
          <strong>{by.name}</strong>
        </div>
      )}
      <p>{item.summary}</p>
      {item.event_time && (
        <p className="hint">
          <CalendarDays size={16} />
          {when(item.event_time, me)}
        </p>
      )}
      {(author || subject) && (
        <>
          <div>
            <strong>{t('Recipients', 'प्राप्तकर्ता')}</strong>
            <p>
              {members
                .filter((m) => item.recipient_ids.includes(m.id))
                .map((m) => m.name)
                .join(', ')}
            </p>
          </div>
          {pending && subject ? (
            <>
              <button className="btn primary" disabled={busy} onClick={() => respond('approve')}>
                <Check size={18} />
                {t('Approve sharing', 'सहमति दें')}
              </button>
              <button className="btn" disabled={busy} onClick={() => respond('decline')}>
                {t('Decline', 'मना करें')}
              </button>
            </>
          ) : (
            <>
              <p className="hint">
                {t(
                  'Withdrawing removes access in this app and stops future suggestions. Previously seen copies may remain.',
                  'अनुमति वापस लेने से ऐप में पहुँच और आगे के सुझाव बंद हो जाएँगे।',
                )}
              </p>
              <button className="btn" disabled={busy} onClick={() => respond('revoke')}>
                {pending
                  ? t('Cancel request', 'अनुरोध रद्द करें')
                  : t('Revoke sharing', 'अनुमति वापस लें')}
              </button>
            </>
          )}
          {author && <DeleteItem item={item} />}
        </>
      )}
    </Modal>
  )
}

export function SharingDialog({ dialog }: { dialog: Dialog }) {
  const {
    state: { items },
    t,
  } = useApp()
  if (dialog.kind === 'create') return <Editor />
  const item = dialog.kind === 'review' ? items.find((i) => i.id === dialog.id) : null
  if (!item) return <Modal title={t('No longer available', 'अब उपलब्ध नहीं')} />
  return <Review item={item} key={item.id} />
}
