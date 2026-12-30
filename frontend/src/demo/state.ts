import { familyCall } from '../shared/prompts'
import { household } from './households'
import type { Item, Me, Nudge, State } from '../shared/types'
import { pickle, poetry, type Store } from './seed'

function suggestion(item: Item, name: string, me: Me, translated?: string) {
  const hi = me.language === 'hi'
  const { event_time } = item
  const summary = translated || item.summary
  if (event_time && Date.parse(event_time) < Date.now())
    return hi ? `${name} से पूछें कि कैसा रहा — ${summary}` : `Ask ${name} how it went — ${summary}`
  if (!hi && me.language !== 'en' && !event_time) return summary
  if (summary === poetry && !event_time)
    return hi
      ? 'दादाजी से पूछें कि उन्हें कॉलेज की कौन सी कविता आज भी याद है।'
      : 'Ask Grandpa if he remembers a line from a poem he wrote in college.'
  if (!event_time)
    return hi ? name + ' से इस बारे में पूछें — ' + summary : 'Ask ' + name + ' about this — ' + summary

  // Translate only a known sample title. Never copy the sender's chat into the inbox.
  const call = summary === familyCall.en || summary === familyCall.hi
  const when = new Date(event_time).toLocaleString(hi ? 'hi-IN' : 'en-IN', {
    timeZone: me.timezone,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
  if (hi && summary === pickle) return 'पापा और माँ मिलकर आम का अचार बनाने वाले हैं। (' + when + ')'
  if (call)
    return hi
      ? `परिवार का वीडियो कॉल (${when})। ${name} को किसी पुरानी तस्वीर की कहानी सुनाएँ।`
      : `Family video call (${when}). Tell ${name} the story behind an old photo.`
  return `${summary} (${when})`
}

// Build the selected person's view without changing the shared demo session.
export function demoState(data: Store, me: Me): State {
  const { profiles, items } = data
  const user = me.id
  const hi = me.language === 'hi'
  const group = household(data, user)
  const members = profiles.filter((p) => p.id === user || group?.members.includes(p.id))
  const visible = items.filter(
    (i) =>
      i.owner_id === user ||
      (group?.members.includes(i.owner_id) &&
        ((i.subject_id === user && ['pending', 'shared'].includes(i.status)) ||
          (i.status === 'shared' && i.recipient_ids.includes(user)))),
  )
  const hour = 3600000
  const clock = Date.now()
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: me.timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(clock)
  const time = local.slice(-5)
  const quiet = (t: string) =>
    me.quiet_start > me.quiet_end
      ? t >= me.quiet_start || t < me.quiet_end
      : t >= me.quiet_start && t < me.quiet_end
  function due(i: Item) {
    if (!i.event_time) return Date.parse(i.created_at) >= clock - 72 * hour
    const until = Date.parse(i.event_time) - clock
    return (until > 0 && until <= 36 * hour) || (until <= -2 * hour && until > -48 * hour)
  }
  const inbox = visible
    .filter(
      (i) =>
        i.status === 'shared' &&
        i.recipient_ids.includes(user) &&
        i.subject_id !== user &&
        due(i) &&
        !me.muted_ids.includes(i.subject_id),
    )
    .map((i): Nudge => {
      const name = profiles.find((p) => p.id === i.subject_id)?.name
      return {
        id: i.event_time && Date.parse(i.event_time) < clock ? i.id + '-after' : i.id,
        kind: i.kind,
        phase: !i.event_time ? 'memory' : Date.parse(i.event_time) < clock ? 'after' : 'before',
        text: suggestion(i, name ?? '', me, data.translations?.[i.id]?.[me.language]),
        person_id: i.subject_id,
        item_id: i.id,
        created_at: i.created_at,
        read: false,
      }
    })
  function personal(kind: 'checkin' | 'reminder', id: string, text: string, created_at: string) {
    inbox.push({ id, text, kind, phase: kind, created_at, read: false, person_id: null, item_id: null })
  }
  for (const r of data.reminders[user] ?? []) {
    if (r.due_at && !r.done && Date.parse(r.due_at) <= clock)
      personal('reminder', r.id, r.text, r.due_at)
  }
  if (me.checkins && time >= (quiet(me.checkin_time) ? me.quiet_end : me.checkin_time))
    personal(
      'checkin',
      'daily-' + local.slice(0, 10),
      hi ? 'आज आपका दिन कैसा रहा?' : 'How is your day going? Let’s talk.',
      new Date(clock).toISOString(),
    )

  const delivered = inbox.filter((n) => {
    const key = user + n.id
    n.read = data.read.includes(key)
    return (
      !data.hidden.includes(key) && (data.snoozedUntil?.[key] ?? 0) <= clock && (!quiet(time) || n.read)
    )
  })
  return {
    me,
    members,
    family: group ? { id: group.id, name: group.name } : null,
    messages: data.messages[user] ?? [],
    items: visible.map((i) =>
      i.owner_id === user || i.subject_id === user ? i : { ...i, recipient_ids: [] },
    ),
    inbox: delivered,
    reminders: data.reminders[user] ?? [],
  }
}
