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
  await click('Switch demo profile')
  const dialog = page.getByRole('dialog')
  for (const name of ['Grandpa', 'Adarsh', 'Mom', 'Dad'])
    await expect(dialog.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  await dialog.getByRole('button', { name: /Grandpa/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  expect(requests).toEqual(['/api/config'])
  await click('डेमो बंद करें')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  expect(
    await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('vayam:'))),
  ).toEqual([])
})
test('guest mode still opens when the backend is unreachable', async ({ page }) => {
  await page.route('**/api/config', (route) => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: /Try demo account/ }).click()
  await expect(page.getByRole('heading', { name: /Adarsh/ })).toBeVisible()
})
