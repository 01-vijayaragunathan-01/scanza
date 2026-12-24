import { randomBytes } from 'node:crypto';
import { devices, expect, test, type Browser, type Page } from '@playwright/test';

/**
 * The whole money path, through the real UI (SCANZAA.md Prompt 20):
 * admin creates the website → owner adds a dish → a guest scans the table's QR URL and orders →
 * the owner accepts → the chef marks it ready → the waiter marks it served → the guest sees "Served".
 */

type Account = { name: string; email: string; password: string };
type Accounts = { admin: Account; chef: Account; waiter: Account };

const accounts = (): Accounts => {
  const raw = process.env.E2E_ACCOUNTS;
  if (!raw)
    throw new Error('E2E_ACCOUNTS missing: run through playwright.config.ts (global setup)');
  return JSON.parse(raw) as Accounts;
};

const APP = process.env.E2E_APP_URL ?? 'http://app.localhost:3000';
const tenantUrl = (slug: string, path: string) => {
  const u = new URL(APP);
  return `${u.protocol}//${slug}.${u.host.replace(/^app\./, '')}${path}`;
};

async function newPage(browser: Browser, phone = false): Promise<Page> {
  const ctx = await browser.newContext(phone ? { ...devices['Pixel 7'] } : {});
  return ctx.newPage();
}

/** The Scanzaa team signs in on the app (`/login`); restaurant staff on their restaurant's site (`at`). */
async function logIn(page: Page, email: string, password: string, at = '/login') {
  await page.goto(at);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** POST to the API from inside the page (its cookies, its host: Node can't resolve *.localhost). */
async function apiPost<T>(page: Page, path: string, data: unknown): Promise<T> {
  const res = await page.evaluate(
    async ([url, body]) => {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: r.status, text: await r.text() };
    },
    [`/api/v1${path}`, data] as const,
  );
  expect(res.status, `${path}: ${res.text}`).toBeLessThan(300);
  return (JSON.parse(res.text) as { data: T }).data;
}

test('admin creates a website → owner adds a dish → guest orders by QR → chef → waiter', async ({
  browser,
}) => {
  const acc = accounts();
  const stamp = Date.now().toString(36);
  const slug = `e2e-${stamp}`;
  const name = `E2E Bistro ${stamp}`;
  const ownerEmail = `e2e-owner-${stamp}@test.scanzaa.local`;
  const ownerPassword = `E2e-${randomBytes(12).toString('base64url')}-9a`;
  const dish = 'E2E Paneer Tikka';

  // 1. The Scanzaa admin creates and publishes the website.
  const admin = await newPage(browser);
  await logIn(admin, acc.admin.email, acc.admin.password);
  await admin.goto('/dashboard/restaurants/new');
  await admin.getByLabel('Restaurant name').fill(name);
  await admin.getByLabel('Web address').fill(slug);
  const ownerName = admin.getByLabel('Owner name');
  for (let i = 0; i < 8 && !(await ownerName.isVisible()); i++) {
    await admin.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await ownerName.fill('E2E Owner');
  await admin.getByLabel('Owner email').fill(ownerEmail);
  await admin.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(admin.getByRole('heading', { name: `${name} is live` })).toBeVisible();
  const tempPassword = (
    await admin
      .getByText('Owner’s temporary password', { exact: true })
      .locator('xpath=following-sibling::div//output')
      .innerText()
  ).trim();
  expect(tempPassword.length).toBeGreaterThan(7);

  // 2. The owner signs in on the restaurant's own website (/staff), picks a password, adds a category and a dish.
  const owner = await newPage(browser);
  const site = (path: string) => tenantUrl(slug, path);
  await logIn(owner, ownerEmail, tempPassword, site('/staff'));
  await expect(owner).toHaveURL(/\/change-password/);
  await owner.getByLabel('Temporary password').fill(tempPassword);
  await owner.getByLabel('New password', { exact: true }).fill(ownerPassword);
  await owner.getByLabel('Confirm new password').fill(ownerPassword);
  await owner.getByRole('button', { name: 'Save and continue' }).click();
  await expect(owner).toHaveURL(/\/r\/[^/]+/);
  const rid = /\/r\/([^/?#]+)/.exec(owner.url())![1]!;

  await owner.goto(site(`/r/${rid}/menu`));
  await owner.getByLabel('New category').fill('Starters');
  await owner.getByRole('button', { name: 'Add category' }).click();
  await expect(owner.getByText('Starters').first()).toBeVisible();
  await owner.getByRole('button', { name: 'Add dish' }).first().click();
  // The open native <dialog> (Chromium names it "Add a dish"; Playwright's own role engine doesn't).
  const drawer = owner.locator('dialog[open]');
  await expect(drawer.getByRole('heading', { name: 'Add a dish' })).toBeVisible();
  await drawer.getByLabel('Name').fill(dish);
  await drawer.getByLabel('Price').fill('249');
  await drawer.getByRole('button', { name: 'Add dish' }).click();
  await expect(drawer).toBeHidden();
  await expect(owner.getByText(dish).first()).toBeVisible();

  // Set-up the flow needs but doesn't test: a table and two staff accounts (existing users keep their password).
  const table = await apiPost<{ qrToken: string }>(owner, `/restaurants/${rid}/tables`, {
    label: 'T1',
  });
  for (const [who, role] of [
    [acc.chef, 'CHEF'],
    [acc.waiter, 'WAITER'],
  ] as const) {
    await apiPost(owner, `/restaurants/${rid}/staff`, { name: who.name, email: who.email, role });
  }

  // 3. A guest scans the table's QR code on a phone and orders.
  const guest = await newPage(browser, true);
  await guest.goto(tenantUrl(slug, `/t/${table.qrToken}`));
  await guest.getByRole('button', { name: `Add ${dish}` }).click();
  await guest.getByRole('button', { name: /Add 1 to order/ }).click();
  await guest.getByRole('button', { name: /View cart/ }).click();
  await guest.getByRole('button', { name: 'Place order' }).click();
  await expect(guest.getByText('Waiting for the restaurant to accept')).toBeVisible();

  // 4. The owner accepts it on the live board.
  await owner.goto(site(`/r/${rid}/orders`));
  await owner.getByRole('button', { name: 'Accept' }).first().click();
  await expect(guest.getByText('Accepted — the kitchen will start soon')).toBeVisible();

  // 5. The chef marks everything ready on the kitchen screen.
  const chef = await newPage(browser);
  await logIn(chef, acc.chef.email, acc.chef.password, site('/staff'));
  await chef.goto(site(`/r/${rid}/kitchen`));
  await chef.getByRole('button', { name: 'Start all' }).first().click();
  await chef.getByRole('button', { name: 'All ready' }).first().click();
  await expect(chef.getByText('Waiting for a waiter to serve.')).toBeVisible();

  // 6. The waiter serves it.
  const waiter = await newPage(browser);
  await logIn(waiter, acc.waiter.email, acc.waiter.password, site('/staff'));
  await waiter.goto(site(`/r/${rid}/waiter/orders`));
  await waiter.getByRole('button', { name: /All active/ }).click();
  await waiter.getByRole('button', { name: 'Mark served' }).first().click();
  await expect(waiter.getByText('No active orders')).toBeVisible();

  // 7. The guest's tracker shows it served (live over the socket).
  await expect(guest.getByText('Served. Enjoy your meal!')).toBeVisible();
});
