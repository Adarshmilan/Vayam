import { expect, test, type Page } from '@playwright/test'

async function switchProfile(page: Page, name: string) {
  await page.locator('.account').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click()
  await expect(page.locator('.account')).toContainText(name)
}
async function nav(page: Page, name: string) {
  await page.locator('.sidebar').getByRole('button', { name, exact: true }).click()
}

test('private assistant to a Hindi suggestion, restricted audience and revocation', async ({
  page,
  request,
}) => {
  // Keep this test independent of the hour it runs.
  await request.patch('/api/me', {
    headers: { 'X-Demo-User': 'grandpa' },
    data: { quiet_start: '00:00', quiet_end: '00:00' },
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Adarsh/ })).toBeVisible()
  await page.getByRole('button', { name: 'Type instead' }).click()
  await page.getByRole('button', { name: 'Family video call' }).click()
  await page.getByRole('button', { name: 'Send message' }).click()
  await page.getByRole('button', { name: 'Review sharing' }).click()
  const dialog = page.getByRole('dialog')
  const share = dialog.getByRole('button', { name: 'Share with selected' })
  await expect(share).toBeDisabled()
  const read = async (user: string) =>
    (await request.get('/api/state', { headers: { 'X-Demo-User': user } })).json()
  const owner = await read('adarsh')
  const eventId = owner.items[0].id
  expect(JSON.stringify(await read('grandpa'))).not.toContain(eventId)
  await dialog.getByRole('checkbox', { name: 'Grandpa' }).check()
  await share.click()
  await expect(dialog).toHaveCount(0)
  expect(JSON.stringify(await read('dad'))).not.toContain(eventId)
  await switchProfile(page, 'Grandpa')
  await expect(page.locator('.nudge').filter({ hasText: 'वीडियो कॉल' })).toBeVisible()
  await expect(page.getByText(/Everyone will bring/)).toHaveCount(0)
  await switchProfile(page, 'Adarsh')
  await nav(page, 'Privacy')
  await page
    .locator('.item')
    .filter({ hasText: /family video call/i })
    .click()
  await dialog.getByRole('button', { name: 'Revoke sharing' }).click()
  await expect(dialog).toHaveCount(0)
  expect(JSON.stringify(await read('grandpa'))).not.toContain(eventId)
})

test('editing a private memory and obtaining third-party consent', async ({ page }) => {
  await page.goto('/#memories')
  await page.getByRole('button', { name: 'Add memory' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('The school play')
  await dialog.getByRole('button', { name: 'Save and review' }).click()
  await dialog.getByRole('button', { name: 'Keep private' }).waitFor()
  await dialog.getByRole('textbox').fill('The school play in 1998')
  await dialog.getByRole('button', { name: 'Keep private' }).click()
  const item = page.locator('.item').filter({ hasText: 'The school play in 1998' })
  await item.click()
  await dialog.getByRole('combobox').selectOption('mom')
  await dialog.getByRole('checkbox', { name: 'Dad' }).check()
  await dialog.getByRole('button', { name: 'Request approval' }).click()
  await expect(item).toContainText('Awaiting approval')
  await switchProfile(page, 'Dad')
  await nav(page, 'Memories')
  await expect(item).toHaveCount(0)
  await switchProfile(page, 'Mom')
  await page.getByRole('button', { name: /needs your approval/ }).click()
  await dialog.getByRole('button', { name: 'Approve sharing' }).click()
  await expect(dialog).toHaveCount(0)
  await switchProfile(page, 'Dad')
  await nav(page, 'Memories')
  await expect(item).toBeVisible()
})

test('family setup, invitation redemption and private reminder', async ({ page }) => {
  await page.goto('/')
  await switchProfile(page, 'Priya')
  await page.getByRole('button', { name: 'Create or join a family' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Family name').fill('Patel family')
  await dialog.getByLabel('Your role').fill('Daughter')
  await dialog.locator('form button').click()
  await page.getByRole('button', { name: 'Invite member' }).click()
  await dialog.getByRole('button', { name: 'Generate invite code' }).click()
  const code = await dialog.locator('output').innerText()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await switchProfile(page, 'Arjun')
  await page.getByRole('button', { name: 'Create or join a family' }).click()
  await dialog.getByRole('button', { name: 'Join family' }).click()
  await dialog.getByLabel('Invite code').fill(code)
  await dialog.getByLabel('Your role').fill('Son')
  await dialog.locator('form button').click()
  await expect(page.getByRole('heading', { name: 'Patel family' })).toBeVisible()
  await nav(page, 'Reminders')
  await page.getByRole('button', { name: 'Add reminder' }).click()
  await dialog.getByLabel('Remind me to').fill('Water plants')
  await dialog.getByRole('button', { name: 'Save reminder' }).click()
  await page.getByRole('button', { name: /Water plants/ }).click()
  await expect(page.locator('.reminder-item')).toHaveAttribute('aria-pressed', 'true')
  await switchProfile(page, 'Priya')
  await nav(page, 'Reminders')
  await expect(page.getByText('Water plants')).toHaveCount(0)
})

test('phone layout, language switch and elder mode', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Profile' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Grandpa/ })
    .click()
  await expect(page.locator('.elder')).toBeVisible()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360)
  await page.locator('.mobile-nav button').nth(1).click()
  await expect(page.getByRole('textbox', { name: 'संदेश' })).toBeVisible()
  await page.locator('.mobile-nav button').last().click()
  await page.getByRole('dialog').getByRole('button', { name: 'भाषा' }).click()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible()
})

test('phone language search accepts native names and aliases and persists per profile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Language', exact: true }).click()
  const search = page.getByRole('searchbox')
  await search.fill('xyz')
  await expect(page.getByText('No languages found')).toBeVisible()
  await search.fill('বাংলা')
  await page.getByRole('button', { name: /Bengali/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn')
  await page.reload()
  await expect(page.getByText('কী ভাবছেন?')).toBeVisible()
  await page.getByRole('button', { name: 'ভাষা', exact: true }).click()
  await search.fill(' BoJpuri ')
  await page.getByRole('button', { name: /Bhojpuri/ }).click()
  await expect(page.getByText('का सोचत बानी?')).toBeVisible()
  await page.goto('/#settings')
  await page.locator('.language-settings summary').click()
  await search.fill('english')
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('message handoff stays local and requires an explicit action', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Message', exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Your message').fill('Thinking of you & sending love.')
  await expect(dialog.getByRole('link')).toHaveCount(0)
  await dialog.locator('input[type=tel]').fill('+91 00000 00000')
  await expect(dialog.getByRole('link')).toHaveAttribute(
    'href',
    'sms:+910000000000?body=Thinking%20of%20you%20%26%20sending%20love.',
  )
  await dialog.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Call', exact: true }).first().click()
  await expect(dialog.locator('input[type=tel]')).toHaveValue('')
})
