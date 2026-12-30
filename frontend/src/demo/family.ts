import type { Me } from '../shared/types'

// Stable IDs keep private notes and reminders attached to the right profile after a rename.
export const family = [
  { id: 'adarsh', name: 'Adarsh', relation: 'Son', avatar: 'adarsh' },
  { id: 'grandpa', name: 'Grandpa', relation: 'Grandfather', avatar: 'grandpa' },
  { id: 'mom', name: 'Mom', relation: 'Mother', avatar: 'mom' },
  { id: 'dad', name: 'Dad', relation: 'Father', avatar: 'dad' },
  { id: 'arpan', name: 'Arpan', relation: 'Son', avatar: 'arpan' },
]

export const people = [
  ...family,
  { id: 'priya', name: 'Priya', relation: 'Member', avatar: null },
  { id: 'arjun', name: 'Arjun', relation: 'Member', avatar: null },
]

export function createProfile(person: (typeof people)[number]): Me {
  return {
    ...person,
    phone: '+91000000000' + (people.indexOf(person) + 1),
    language: person.id === 'grandpa' ? 'hi' : 'en',
    elder: person.id === 'grandpa',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    muted_ids: [],
    // Deliver immediately during a walkthrough unless the tester chooses quiet hours.
    quiet_start: '00:00',
    quiet_end: '00:00',
    checkins: false,
    checkin_time: '10:00',
  }
}
