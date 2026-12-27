// Session-only fixture for the standalone Android walkthrough. Never imported by the hosted app.
import type { Item, Me, Message, Nudge, Reminder, State } from './types'

type Store = {
  profiles: Me[]
  items: Item[]
  messages: Record<string, Message[]>
  reminders: Record<string, Reminder[]>
  hidden: string[]
  read: string[]
}
const now = () => new Date().toISOString()
const id = () => crypto.randomUUID()
function tomorrow(hour: number) {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}
function seed(): Store {
  const profiles = [
    ['Adarsh', 'Son'],
    ['Grandpa', 'Grandfather'],
    ['Mom', 'Mother'],
    ['Dad', 'Father'],
  ].map(([name, relation]): Me => ({
    id: name.toLowerCase(),
    name,
    relation,
    avatar: name.toLowerCase(),
    phone: null,
    language: name === 'Grandpa' ? 'hi' : 'en',
    elder: name === 'Grandpa',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    muted_ids: [],
    quiet_start: '22:00',
    quiet_end: '07:00',
    checkins: false,
    checkin_time: '10:00',
  }))
  return {
    profiles,
    items: [
      {
        id: id(),
        owner_id: 'grandpa',
        subject_id: 'grandpa',
        kind: 'memory',
        event_time: null,
        created_at: now(),
        status: 'shared',
        recipient_ids: ['adarsh'],
        summary: 'Grandpa used to write poetry in college.',
      },
    ],
    messages: {},
    reminders: {},
    hidden: [],
    read: [],
  }
}
export function preview(user: string, path: string, method: string, body?: object) {
  const key = 'vayam:preview-v1'
  const data: Store = JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? seed()
  const { profiles, items } = data
  const me = profiles.find((p) => p.id === user)!
  const messages = (data.messages[user] ??= [])
  const reminders = (data.reminders[user] ??= [])
  const input = (body ?? {}) as Partial<Item & Reminder & Me>
  const [, resource, target, action] = path.split('/')
  const hi = me.language === 'hi'
  function save(result?: object) {
    sessionStorage.setItem(key, JSON.stringify(data))
    return result
  }
  function draft(summary: string, event_time: string | null, subject_id = user) {
    const item: Item = {
      id: id(),
      kind: event_time ? 'event' : 'memory',
      owner_id: user,
      subject_id,
      summary,
      event_time,
      created_at: now(),
      status: 'draft',
      recipient_ids: [],
    }
    items.unshift(item)
    return item
  }
  function remind(text: string, due_at: string | null) {
    reminders.unshift({ id: id(), text, due_at, done: false })
  }
  if (resource === 'config') return save({ demo: true, sarvam: false, profiles })
  if (resource === 'state') {
    const visible = items.filter(
      (i) =>
        i.owner_id === user ||
        (i.subject_id === user && ['pending', 'shared'].includes(i.status)) ||
        (i.status === 'shared' && i.recipient_ids.includes(user)),
    )
    const inbox = visible
      .filter(
        (i) =>
          i.status === 'shared' &&
          i.recipient_ids.includes(user) &&
          !me.muted_ids.includes(i.subject_id) &&
          !data.hidden.includes(user + i.id),
      )
      .map((i): Nudge => {
        const name = profiles.find((p) => p.id === i.subject_id)?.name
        const summary = hi && i.summary === 'First job interview' ? 'नौकरी का पहला इंटरव्यू' : i.summary
        const text =
          i.kind === 'event'
            ? hi
              ? summary + '। ' + name + ' को शुभकामनाएँ देना चाहेंगे?'
              : summary + '. Wish ' + name + ' good luck.'
            : hi
              ? summary + '। इसके बारे में पूछें।'
              : summary + ' Ask ' + name + ' about it.'
        return {
          id: i.id,
          kind: i.kind,
          phase: i.kind === 'event' ? 'before' : 'memory',
          text,
          person_id: i.subject_id,
          item_id: i.id,
          created_at: i.created_at,
          read: data.read.includes(user + i.id),
        }
      })
    return {
      me,
      members: profiles,
      family: { id: 'demo', name: 'The Sharma family' },
      messages,
      items: visible,
      inbox,
      reminders,
    } satisfies State
  }
  if (resource === 'me') {
    Object.assign(me, body)
    return save()
  }
  if (resource === 'messages') {
    messages.length = 0
    return save()
  }
  if (resource === 'chat') {
    const text = input.text ?? ''
    let reply = hi
      ? 'डेमो में ऊपर दिए गए उदाहरण आज़माएँ।'
      : 'Try a sample prompt in this preview. Live chat needs a connected account.'
    if (/interview tomorrow at 10 AM|कल सुबह 10 बजे मेरा पहला इंटरव्यू/i.test(text)) {
      draft(hi ? 'नौकरी का पहला इंटरव्यू' : 'First job interview', tomorrow(10))
      reply = hi
        ? 'अपने बारे में एक छोटा परिचय तैयार करें।'
        : 'Try a 30-second introduction. What project are you most proud of?'
    } else if (/write poetry in college|कॉलेज में कविताएँ/i.test(text)) {
      draft(hi ? 'कॉलेज में कविताएँ लिखना' : 'Writing poetry in college', null)
      reply = hi ? 'आपकी पसंदीदा कविता कौन सी थी?' : 'What was your favourite poem?'
    } else if (/call home tomorrow at 6 PM|कल शाम 6 बजे घर/i.test(text)) {
      remind(hi ? 'घर फ़ोन करें' : 'Call home', tomorrow(18))
      reply = hi ? 'रिमाइंडर सहेजा गया।' : 'Added to your preview reminders.'
    } else if (/about my day|आज के दिन/i.test(text))
      reply = hi ? 'आज की सबसे अच्छी बात क्या थी?' : 'What was the best part of your day?'
    messages.push(
      { id: id(), role: 'user', text, created_at: now() },
      { id: id(), role: 'assistant', text: reply, created_at: now() },
    )
    return save({ reply })
  }
  if (resource === 'reminders') {
    if (!target) remind(input.text!, input.due_at ?? null)
    else if (method === 'DELETE') data.reminders[user] = reminders.filter((r) => r.id !== target)
    else {
      const r = reminders.find((r) => r.id === target)
      if (r) r.done = !!input.done
    }
    return save()
  }
  const item = items.find((i) => i.id === target)
  if (resource === 'items') {
    if (!target)
      return save({ id: draft(input.summary!, input.event_time ?? null, input.subject_id).id })
    if (item && (item.owner_id === user || item.subject_id === user)) {
      if (method === 'DELETE') data.items = items.filter((i) => i !== item)
      else if (action === 'share' || action === 'private') {
        Object.assign(item, body)
        item.status = action === 'private' ? 'private' : item.subject_id === user ? 'shared' : 'pending'
      } else if (action === 'approve' && item.subject_id === user) item.status = 'shared'
      else item.status = action === 'revoke' ? 'revoked' : 'private'
      return save()
    }
  }
  if (resource === 'inbox' && item && action !== 'snooze') {
    data.read.push(user + target)
    if (action === 'dismiss') data.hidden.push(user + target)
    if (action === 'mute') me.muted_ids.push(item.subject_id)
    return save()
  }
  throw new Error('This feature needs the connected version of Vayam.')
}
