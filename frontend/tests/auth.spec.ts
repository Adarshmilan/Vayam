import { expect, test } from '@playwright/test'

const signedInConfig = { demo: false, sarvam: true, voice_agent: true, profiles: [] }

test('sign up, email confirmation notice and sign in use Supabase', async ({ page }) => {
  await page.route('**/api/config', (route) => route.fulfill({ json: signedInConfig }))
  const email = 'guest@example.org'
  const password = 'fictional-password'
  await page.route('https://auth.invalid/auth/v1/**', (route) => {
    const req = route.request()
    const body = req.postDataJSON()
    expect(body).toMatchObject({ email, password })
    if (req.url().includes('/signup')) {
      expect(body.data.name).toBe('Sam')
      return route.fulfill({ json: { id: 'sample-user', email } })
    }
    expect(req.url()).toContain('/token?grant_type=password')
    return route.fulfill({ status: 400, json: { message: 'Invalid login credentials' } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign up' }).click()
  await page.getByLabel('Your name').fill('Sam')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('status')).toContainText('Check your email')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid login credentials')
})

test('guest profiles switch locally, without cloud traffic, and exit clears session data', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  const requests: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/') || req.url().includes('auth.invalid'))
      requests.push(new URL(req.url()).pathname)
  })
  await page.route('**/api/config', (route) => route.fulfill({ json: signedInConfig }))
  await page.goto('/')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: /Try demo account/ }).click()
  await click('Type instead')
  await click('Family video call')
  await click('Send message')
  await click('Review sharing')
  await page.getByRole('checkbox', { name: 'Grandpa' }).check()
  await click('Share with selected')
  await click('Home')
  await click('Switch demo profile')
  const dialog = page.getByRole('dialog')
  for (const name of ['Grandpa', 'Adarsh', 'Mom', 'Dad', 'Arpan'])
    await expect(dialog.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  await expect(dialog.locator('.arpan-photo')).toHaveCSS('background-image', /arpan.webp/)
  await dialog.getByRole('button', { name: /Grandpa/ }).click()
  await expect(page.locator('.nudge').filter({ hasText: 'वीडियो कॉल' })).toContainText('10:00')
  await expect(page.getByText(/Everyone will bring/)).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  expect(requests).toEqual(['/api/config'])
  await click('डेमो बंद करें')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  expect(
    await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('vayam:'))),
  ).toEqual([])
})

test('Arpan has a separate inbox and can snooze without changing Adarsh’s view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.route('**/api/config', (route) => route.fulfill({ json: signedInConfig }))
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account.*7 sample profiles/ }).click()
  await expect(page.locator('.family-preview')).toContainText('Arpan')
  const switchTo = async (name: string) => {
    await page.getByRole('button', { name: 'Switch demo profile' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: new RegExp(name) })
      .click()
    await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible()
  }
  await switchTo('Arpan')
  await expect(page.getByText('Scan the old family photos')).toHaveCount(0)
  const options = page.getByRole('button', { name: 'Options for Grandpa' })
  await options.click()
  await page.getByRole('button', { name: 'Remind me in an hour' }).click()
  await expect(options).toHaveCount(0)
  await switchTo('Adarsh')
  await expect(options).toBeVisible()
  await switchTo('Arpan')
  await expect(options).toHaveCount(0)
  await page.clock.setFixedTime(new Date(Date.now() + 61 * 60 * 1000))
  await page.reload()
  await expect(options).toBeVisible()
})
test('guest codes work once, within this session, without sharing past family stories', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.route('**/api/config', (route) => route.fulfill({ json: signedInConfig }))
  await page.goto('/')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const dialog = page.getByRole('dialog')
  async function switchTo(name: string) {
    await click('Switch demo profile')
    await dialog.getByRole('button', { name: new RegExp(name) }).click()
    await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible()
  }
  await page.getByRole('button', { name: /Try demo account/ }).click()
  await click('Invite')
  await click('Generate invite code')
  const code = await dialog.locator('output').innerText()
  await click('Close')
  for (const name of ['Priya', 'Arjun']) {
    await switchTo(name)
    await expect(page.locator('.nudge')).toHaveCount(0)
    await click('Create or join a family')
    await click('Join family')
    await dialog.getByLabel('Invite code').fill(code)
    await dialog.getByLabel('Your role').fill('Cousin')
    await dialog.locator('form button').click()
    if (name === 'Priya') {
      await expect(page.getByRole('heading', { name: 'The Sharma family' })).toBeVisible()
      await click('Home')
      await expect(page.locator('.nudge')).toHaveCount(0)
    }
  }
  await expect(page.getByText(/Invite code expired or invalid/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Create family' }).click()
  await dialog.getByLabel('Family name').fill('Kapoor')
  await dialog.locator('form button').click()
  await expect(page.getByRole('heading', { name: 'Kapoor' })).toBeVisible()
  await expect(page.getByText('Adarsh')).toHaveCount(0)
})

test('guest mode still opens when the backend is unreachable', async ({ page }) => {
  await page.route('**/api/config', (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account/ }).click()
  await expect(page.getByRole('heading', { name: /Adarsh/ })).toBeVisible()
})

test('guests can chat freely, follow up and switch profiles without leaking history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.route('**/api/config', (route) => route.fulfill({ json: signedInConfig }))
  const turns: object[] = []
  await page.route('**/api/demo/chat', (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBeUndefined()
    expect(request.headers()['x-demo-user']).toBeUndefined()
    turns.push(request.postDataJSON())
    if (turns.length === 3) return route.fulfill({ status: 429, json: { detail: 'Demo chat is busy.' } })
    return route.fulfill({
      json: {
        reply: turns.length === 1 ? 'Try a family recipe.' : 'Try mango pickle!',
        candidate: null,
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account/ }).click()
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Type instead')
  await expect(page.getByText(/recent messages go to Sarvam/)).toBeVisible()
  const box = page.locator('textarea')
  await box.fill('What should I cook with Dad?')
  await click('Send message')
  await expect(page.getByText('Try a family recipe.')).toBeVisible()
  expect(turns[0]).toMatchObject({ history: [], language: 'en', elder: false })
  await box.fill('Which one?')
  await click('Send message')
  await expect(page.getByText('Try mango pickle!')).toBeVisible()
  expect(turns[1]).toMatchObject({
    history: [
      { role: 'user', content: 'What should I cook with Dad?' },
      { role: 'assistant', content: 'Try a family recipe.' },
    ],
  })
  await click('Home')
  await click('Switch demo profile')
  await page.getByRole('dialog').getByRole('button', { name: /Arpan/ }).click()
  await click('Type instead')
  await expect(page.getByText('Try mango pickle!')).toHaveCount(0)
  await box.fill('Give me another idea')
  await click('Send message')
  await expect(page.getByText('Demo chat is busy.')).toBeVisible()
  await expect(box).toHaveValue('Give me another idea')
  expect(turns[2]).toMatchObject({ history: [] })
})
