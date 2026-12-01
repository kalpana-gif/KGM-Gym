import { expect, test } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`desktop navigation with ${reducedMotion} motion`, () => {
    test.use({ viewport: { width: 1440, height: 1000 }, reducedMotion });
    test('selection settles on the current screen and handles rapid changes, keyboard and browser back', async ({ page }) => {
      await page.goto('/food');
      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      for (const label of ['Progress', 'History', 'Meal plan', 'Food']) {
        await nav.getByRole('button', { name: label, exact: true }).click();
      }
      await expect(page).toHaveURL(/\/food$/);
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
      await expect.poll(() => nav.evaluate(element => {
        const active = element.querySelector('[aria-current="page"]')!.getBoundingClientRect();
        const highlight = element.querySelector('[aria-current="page"] .nav-highlight')!.getBoundingClientRect();
        return Math.max(Math.abs(active.x - highlight.x), Math.abs(active.y - highlight.y),
          Math.abs(active.width - highlight.width), Math.abs(active.height - highlight.height));
      })).toBeLessThanOrEqual(2);
      await expect(page.locator('.page-transition')).toHaveCSS('transform', 'none');
      await expect(page.locator('.page-transition')).toHaveCSS('opacity', '1');
      await nav.screenshot({ path: `artifacts/sidebar-animation-${reducedMotion}.png` });

      const history = nav.getByRole('button', { name: 'History', exact: true });
      await history.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/history$/);
      await expect(history).toBeFocused();
      await expect(history).toHaveAttribute('aria-current', 'page');
      await history.click();
      await page.goBack();
      await expect(page).toHaveURL(/\/food$/);
      await expect(nav.getByRole('button', { name: 'Food', exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.page-transition')).toHaveCSS('transform', 'none');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      if (reducedMotion === 'reduce') {
        await expect(nav.locator('.nav-highlight')).not.toHaveAttribute('style');
        await expect(nav.locator('.sidebar-nav-icon').first()).toHaveCSS('transform', 'none');
      }
    });
  });
}
