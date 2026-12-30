import { expect, test } from '@playwright/test'

import { calls } from '../src/i18n/calls'
import { languages, languageCodes } from '../src/i18n/languages'

test.use({
  launchOptions: {
    executablePath: process.env.CHROME_PATH,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
})

test('guest dictation, playback and approved translations use anonymous media routes', async ({
  page,
}) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { demo: false, guest_media: true, profiles: [] } }),
  )
  const actions: string[] = []
  await page.route('**/api/demo/**', (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBeUndefined()
    const url = new URL(req.url())
    actions.push(url.pathname)
    if (url.pathname.endsWith('/transcribe')) {
      expect(url.searchParams.get('language')).toBe('en')
      expect(req.headers()['content-type']).toContain('multipart/form-data')
      return route.fulfill({ json: { text: 'Our old piano' } })
    }
    if (url.pathname.endsWith('/speak')) {
      expect(req.postDataJSON().language).toBe('en')
      return route.fulfill({ status: 429, json: { detail: 'Demo media is busy' } })
    }
    if (url.pathname.endsWith('/chat'))
      return route.fulfill({
        json: {
          reply: 'Tell me more.',
          candidate: { kind: 'memory', summary: 'Our old piano', event_time: null },
        },
      })
    expect(req.postDataJSON()).toEqual({ text: 'Our old piano', language: 'hi' })
    return route.fulfill({ json: { text: 'हमारा पुराना पियानो' } })
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account/ }).click()
  await click('Type instead')
  await click('Dictate a message')
  await click('Start recording')
  await click('Finish')
  await expect(page.locator('textarea')).toHaveValue('Our old piano')
  await click('Send message')
  await click('Listen')
  await click('Review sharing')
  await page.getByRole('checkbox', { name: 'Grandpa' }).check()
  expect(actions).not.toContain('/api/demo/translate')
  await click('Share with selected')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await click('Home')
  await click('Switch demo profile')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Grandpa/ })
    .click()
  await expect(page.locator('.nudge').filter({ hasText: 'हमारा पुराना पियानो' })).toBeVisible()
  expect(actions).toEqual([
    '/api/demo/transcribe',
    '/api/demo/chat',
    '/api/demo/speak',
    '/api/demo/translate',
  ])
})

test('guest calls use the separate voice route without a session and release the mic', async ({
  page,
}) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { demo: false, guest_voice: true, guest_media: true, profiles: [] } }),
  )
  let requests = 0
  await page.route('**/api/demo/voice/**', (route) => {
    requests++
    expect(route.request().headers().authorization).toBeUndefined()
    return route.fulfill({ json: { url: 'wss://voice.invalid/session', reference_id: 'guest' } })
  })
  await page.routeWebSocket('wss://voice.invalid/**', (ws) => ws.onMessage(() => {}))
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account/ }).click()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Type instead')
  await click('Live voice')
  await expect(page.getByText(/Demo calls last/)).toBeVisible()
  expect(requests).toBe(0)
  await click('Start call')
  await expect(page.getByText(calls.en.live, { exact: true })).toBeVisible({ timeout: 12000 })
  expect(requests).toBe(1)
  await click('End call')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('live voice requires consent, opens a session and releases microphone on hangup in every language', async ({
  page,
}) => {
  // Keep the real SDK and browser audio interface. Simulate the signed-in app and provider.
  await page.route('**/src/shared/api.ts*', async (route) => {
    const res = await route.fetch()
    const code = await res.text()
    await route.fulfill({
      response: res,
      body: code.replace(
        'async function initAuth() {',
        `async function initAuth() {
      return {auth:{
        getSession:async()=>({data:{session:{user:{id:'mock'},access_token:'mock-token'}}}),
        onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})
      }}
    `,
      ),
    })
  })
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { demo: false, sarvam: true, voice_agent: true, profiles: [] } }),
  )
  let requests = 0
  await page.route('**/api/voice/**', (route) => {
    requests++
    expect(route.request().headers().authorization).toBe('Bearer mock-token')
    expect(route.request().url()).toContain(
      '/orgs/vayam/workspaces/vayam/apps/vayam/url?interaction_type=call',
    )
    return route.fulfill({
      json: { url: 'wss://voice.invalid/session?token=private-fixture', reference_id: 'ref' },
    })
  })
  test.setTimeout(90000)
  const starts: object[] = []
  await page.routeWebSocket('wss://voice.invalid/**', (ws) => {
    ws.onMessage((msg) => {
      const data = JSON.parse(msg.toString())
      if (data.initial_language_name) starts.push(data)
    })
  })
  const logs: string[] = []
  page.on('console', (msg) => logs.push(msg.text()))
  await page.addInitScript(() => {
    const media = navigator.mediaDevices
    const capture = media.getUserMedia.bind(media)
    media.getUserMedia = async (constraints) => {
      const stream = await capture(constraints)
      Object.assign(window, { testMic: stream.getAudioTracks()[0] })
      return stream
    }
  })
  await page.goto('/#assistant')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  for (const [index, code] of languageCodes.entries()) {
    const copy = calls[code]
    if (index > 0) {
      await page.locator('.language-btn').click()
      await page.getByRole('searchbox').fill(languages[code][1])
      await page
        .locator('.language-picker button')
        .filter({ hasText: languages[code][0] })
        .first()
        .click()
    }
    await expect(page.locator('html')).toHaveAttribute('lang', code)
    await click(copy.title)
    expect(requests).toBe(index)
    await click(copy.start)
    await expect(page.getByText(copy.live, { exact: true })).toBeVisible({ timeout: 12000 })
    await expect
      .poll(() => starts[index])
      .toMatchObject({
        initial_language_name: code === 'bho' ? 'Hindi' : languages[code][1],
        initial_bot_message: copy.greeting,
      })
    if (index === 0) {
      await click(copy.mute)
      await click(copy.unmute)
    }
    await click(copy.end)
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, 'testMic')?.readyState))
      .toBe('ended')
  }
  expect(requests).toBe(languageCodes.length)
  expect(logs.join(' ')).not.toContain('private-fixture')
})
