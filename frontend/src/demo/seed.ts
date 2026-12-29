import type { Item, Me, Message, Reminder } from '../shared/types'

export type Store = {
  profiles: Me[]
  items: Item[]
  messages: Record<string, Message[]>
  reminders: Record<string, Reminder[]>
  hidden: string[]
  read: string[]
}
export const now = () => new Date().toISOString()
export const id = () => crypto.randomUUID()
export function future(hour: number, days = 1) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}
export function seed(): Store {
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
  // Relative dates keep the walkthrough useful whenever the APK is opened.
  function story(owner: string, summary: string, age: number, event_time: string | null = null): Item {
    return {
      id: id(),
      owner_id: owner,
      subject_id: owner,
      kind: event_time ? 'event' : 'memory',
      event_time,
      created_at: new Date(Date.now() - age * 86400000).toISOString(),
      status: 'shared',
      recipient_ids: profiles.map((p) => p.id).filter((key) => key !== owner),
      summary,
    }
  }
  return {
    profiles,
    items: [
      story('grandpa', 'Grandpa used to write poetry in college.', 1),
      story('dad', 'Dad has an important presentation at work.', 2, future(10)),
      story('mom', 'Mom is starting pottery classes.', 4, future(16, 3)),
      story('dad', 'Dad spent childhood summers exploring the backwaters of Kerala.', 8),
      story('mom', 'Mom learned her mango pickle recipe from her grandmother.', 16),
      story('dad', 'Dad still has the radio he built with Grandpa.', 21),
      story('mom', 'Mom sang her first solo at the school festival.', 28),
    ],
    messages: {},
    reminders: {
      adarsh: [
        { id: id(), text: 'Call Grandpa', due_at: future(18), done: false },
        { id: id(), text: 'Scan the old family photos', due_at: future(11, 2), done: false },
        { id: id(), text: 'Ask Mom for her mango pickle recipe', due_at: future(17, 4), done: false },
      ],
    },
    hidden: [],
    read: [],
  }
}
