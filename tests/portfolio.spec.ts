import { test, expect } from '@playwright/test';

test('desktop project access, dialogs, clipboard and browser CSP', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  const violations: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Content Security Policy|Refused to|violates/.test(message.text())) violations.push(message.text());
  });
  await page.goto('/');
  const opening = page.locator('.ia-welcome').getByRole('link', { name: /^View Projects/ });
  await expect(opening).toBeVisible();
  const bounds = await opening.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(1000);
  await opening.click();
  // After checking the animated hero, exercise navigation without its continuous
  // WebGL rendering on CI's virtual GPU.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#top canvas')).toHaveCount(0);
  await expect(page.locator('#projects article h3').first()).toHaveText('RSNA Pneumonia Detection');
  await expect(page.locator('#projects article h3').nth(1)).toHaveText('Walmart Store Weekly Sales Forecasting');
  const trigger = page.getByRole('button', { name: 'Project Details — RSNA Pneumonia Detection', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  for (let index = 0; index < 12; index++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  expect(await page.locator('#contact').evaluate(element => element.hasAttribute("inert"))).toBe(true);
  await expect(dialog.getByText('My contribution', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.locator('#contact').evaluate(element => element.hasAttribute("inert"))).toBe(false);
  await page.getByRole('link', { name: 'RESUME', exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('link', { name: 'CONTACT', exact: true }).click();
  await page.getByRole('button', { name: 'Copy email' }).click();
  await expect(page.getByRole('status')).toHaveText('Email copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('charannaram1710@gmail.com');
  await expect(page.locator('#contact a[href^="mailto:"]')).toHaveAttribute('href', 'mailto:charannaram1710@gmail.com');
  expect(await page.locator('#projects img').evaluateAll(images => images.filter(image => !(image as HTMLImageElement).complete || !(image as HTMLImageElement).naturalWidth).length)).toBe(0);
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.injected="true"';
    document.body.append(script);
  });
  expect(await page.locator('html').getAttribute('data-injected')).toBeNull();
  expect(violations.some(message => message.includes('inline script'))).toBe(true);
  expect(violations.filter(message => !message.includes('inline script'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('mobile reading, dialog layout and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#top canvas')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: /^View Projects/ }).click();
  await page.getByRole('button', { name: 'Project Details — RSNA Pneumonia Detection', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await expect(page.locator('#contact a[href^="mailto:"]')).toBeVisible();
  await expect(page.locator('#contact a[href^="mailto:"]').locator('..')).toHaveCSS('opacity', '1');
  // Smaller phones must retain visible navigation controls rather than clipping them.
  await page.setViewportSize({ width: 320, height: 740 });
  const button = await page.getByRole('button', { name: 'Open menu' }).boundingBox();
  expect(button!.x + button!.width).toBeLessThanOrEqual(320);
});

test('entrances finish, restore their text, and never widen a phone page', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const read = () => page.evaluate(() => [...document.querySelectorAll('main h2, main article, #skills li, #how-i-think li, [data-terminal]')].map(element => element.textContent));
  const still = await read();
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Scroll like a reader, so every section gets to play.
  // Height is read every step: the page grows when the hero swaps to its animated version.
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= await height(); y += 500) {
    await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(120);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.locator('[data-await]')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('#contact a[href^="mailto:"]')).toBeVisible();
  // Letters are joined again, numbers settled, scrambles resolved.
  await expect.poll(read, { timeout: 20_000 }).toEqual(still);

  // Turning reduced motion on mid-visit leaves nothing hidden or half-drawn.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('[data-char], [data-word], main [stroke-dashoffset]')).toHaveCount(0);
  await expect(page.locator('[data-story] p').first()).toHaveCSS('opacity', '1');
  expect(errors).toEqual([]);
});

test('section links land on their section, from an address and from the phone menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const top = (id: string) => page.locator(`#${id}`).evaluate(section => Math.round(section.getBoundingClientRect().top));
  await page.goto('/#projects');
  await expect.poll(() => top('projects'), { timeout: 10_000 }).toBeLessThan(200);
  await page.goto('/');
  await page.locator('#top canvas').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('#mobile-nav a[href="#skills"]').click();
  await expect.poll(() => top('skills'), { timeout: 10_000 }).toBeLessThan(200);
  await expect(page.locator('#mobile-nav')).toHaveCount(0);
});

test('the project stage says what its data says, and its absence costs no content', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => { if (!/WebGL/.test(error.message)) errors.push(error.message); });
  await page.goto('/');
  const data = await (await page.request.get('/projects/holo.json')).json();
  const caption = (id: string) => page.locator(`.holo-row:has([data-holo="${id}"]) figcaption`);
  const months = [...Buffer.from(data.customers.b64, 'base64')];
  const left = months.filter(month => month >= 128);
  await expect(page.locator('[data-holo]')).toHaveCount(5);
  await expect(caption('walmart')).toContainText(`${data.sales.stores.length} stores and ${data.sales.weeks} weeks`);
  await expect(caption('walmart')).toContainText(`the ${data.sales.weeks - data.sales.heldOutFrom} weeks`);
  await expect(caption('churn')).toContainText(`${months.length.toLocaleString('en-US')} customers`);
  await expect(caption('churn')).toContainText(`${left.filter(month => month - 128 < 2).length} of ${left.length}`);
  await expect(caption('scraper')).toContainText(`${data.books.pence.length} books`);

  // No data, no stage: the empty slots go and every card is still there.
  await page.route('**/projects/holo.json', route => route.abort());
  await page.reload();
  await page.locator('#projects').scrollIntoViewIfNeeded();
  await expect(page.locator('#projects')).toHaveAttribute('data-stage', 'off', { timeout: 15_000 });
  await expect(page.locator('.holo-figure').first()).toBeHidden();
  await expect(page.locator('#projects article h3')).toHaveCount(5);
  expect(errors).toEqual([]);
});

test('the hero offers the live demo, and old armor links lead home', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/armor/');
  await page.waitForURL(url => url.pathname === '/');
  await expect(page.locator('a[href*="armor"]')).toHaveCount(0);
  const demo = page.locator('#top').getByRole('link', { name: /^Live Demo/ });
  await expect(demo).toHaveAttribute('href', /^https:/);
  await expect(demo).toHaveAccessibleDescription(/wake/);
});

test('the page opens with its animation, and only without one with the finished hero', async ({ page, browser }) => {
  const finished = async (hero: import('@playwright/test').Page, is: boolean) => {
    await expect(hero.locator('#top h1')).toBeVisible({ visible: is });
    await expect(hero.locator('.ia-welcome')).toBeVisible({ visible: !is });
  };
  // Scripts never arrive: what is left is what everybody sees before React takes over.
  await page.route(/\.js(\?|$)/, route => route.abort());
  await page.goto('/');
  await finished(page, false);
  await expect(page.locator('.ia-welcome').getByRole('link', { name: /^View Projects/ })).toBeVisible();
  expect(await page.locator('.boot-letter').count()).toBeGreaterThan(5);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await finished(page, true);

  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto('/');
  await finished(plain, true);
  await plain.close();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('pictures stand in for the 3D, and nothing of it is loaded on the way down', async ({ page }) => {
    const failed: string[] = [];
    const scripts: Promise<string>[] = [];
    page.on('response', response => {
      if (response.status() >= 400) failed.push(response.url());
      if (/\.js$/.test(new URL(response.url()).pathname)) scripts.push(response.text().catch(() => ''));
    });
    await page.goto('/');
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y);
      await page.waitForTimeout(120);
    }
    for (const name of ['reactor-core', 'project-rsna', 'project-scraper', 'emblem-brain', 'conduit', 'projector']) {
      const picture = page.locator(`img[src="/stills/${name}.webp"]`).first(); // copies of it fly in
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(300);
    }
    expect((await Promise.all(scripts)).filter(code => code.includes('WebGLRenderer'))).toEqual([]);
    await expect(page.locator('canvas[data-engine]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Turn it in 3D/ })).toHaveCount(5);
    expect(failed).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test('a picture is built from its blocks when it comes up, never shown finished first', async ({ page }) => {
    await page.goto('/');
    const slot = page.locator('[data-holo="rsna"]');
    await expect(slot).toHaveAttribute('data-await', '');
    // Looks at every frame from here until the picture stands.
    const seen = slot.evaluate(host => new Promise<string[]>(resolve => {
      const picture = host.querySelector('img')!;
      const states: string[] = [];
      const look = () => {
        const state = host.hasAttribute('data-await') ? 'waiting' : host.querySelector('canvas') ? 'building' : getComputedStyle(picture).opacity === '0' ? 'loading' : 'finished';
        if (states.at(-1) !== state) states.push(state);
        if (state === 'finished') resolve(states);
        else requestAnimationFrame(look);
      };
      look();
    }));
    await slot.evaluate(host => window.scrollTo({ top: host.getBoundingClientRect().top + scrollY - 100, behavior: 'instant' }));
    expect((await seen).filter(state => state !== 'loading')).toEqual(['waiting', 'building', 'finished']);
  });

  test('without a GPU the 3D button goes and the pictures stay', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Turn it in 3D: A real chest X-ray' }).click();
    await expect(page.getByRole('button', { name: /^Turn it in 3D/ })).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator('img[src="/stills/project-rsna.webp"]')).toBeVisible();
    await expect(page.locator('#projects')).not.toHaveAttribute('data-stage', 'off');
  });
});
