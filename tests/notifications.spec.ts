import { expect, test, type Page } from '@playwright/test';

async function holdWrites(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => {
    const request = indexedDB.open('lankafit-v1', 1);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(['records', 'operations'], 'readwrite');
      let held = true;
      const pump = () => {
        if (held) tx.objectStore('records').get('notification-test-lock').onsuccess = pump;
      };
      pump();
      (window as unknown as { releaseWrites: () => void }).releaseWrites = () => { held = false; };
      tx.oncomplete = () => db.close();
      resolve();
    };
  }));
}

async function compactCorner(page: Page) {
  await expect.poll(() => page.locator('.Toastify__toast').last().evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const gap = innerWidth - bounds.right;
    const button = element.querySelector('button')?.getBoundingClientRect();
    return bounds.left >= 0 && gap >= 11 && gap <= 21 && bounds.width <= 320
      && bounds.bottom <= innerHeight && (!button || button.width >= 44 && button.height >= 44);
  })).toBe(true);
  await expect(page.locator('.Toastify__toast-container')).toHaveClass(/--bottom-right/);
  await expect(page.locator('.Toastify__progress-bar--wrp')).toHaveAttribute('data-hidden', 'true');
}

test('a slow failed save replaces its loader with an error and releases the working state', async ({ page }) => {
  await page.goto('/progress');
  await holdWrites(page);
  await page.getByRole('button', { name: 'Save weigh-in', exact: true }).click();
  const toast = page.locator('.Toastify__toast');
  await expect(toast.locator('.kgm-dot-spinner')).toBeVisible();
  const id = await toast.getAttribute('id');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, key) {
      if (this.name === 'records') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException('Storage is full. Free some space and try again.', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
    (window as unknown as { releaseWrites: () => void }).releaseWrites();
  });
  await expect(toast).toHaveAttribute('id', id!);
  await expect(toast).toHaveAttribute('role', 'alert');
  await expect(toast).toContainText('Storage is full.');
  await expect(toast.locator('.kgm-dot-spinner')).toHaveCount(0);
  await expect(toast.getByRole('button', { name: 'Dismiss message' })).toBeVisible();
  await expect(page.locator('.topbar .connection')).toHaveAttribute('aria-label', 'Saved on device');
  await expect(page.locator('.Toastify__toast--success')).toHaveCount(0);
});

for (const viewport of [
  { width: 280, height: 667 }, { width: 320, height: 667 }, { width: 390, height: 844 },
  { width: 667, height: 375 }, { width: 1440, height: 1000 },
]) {
  test.describe(`shared notifications at ${viewport.width}px`, () => {
    test.use({ viewport, reducedMotion: 'reduce' });
    test('validation messages stay accessible in dialogs, deduplicate and move back to the page', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('/progress');
      await page.getByRole('banner').getByRole('button', { name: 'Your profile', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Your profile' });
      await dialog.getByLabel('Weight · kg', { exact: true }).fill('20');
      const save = dialog.getByRole('button', { name: 'Save details · keep estimates as a range' });
      await save.click();
      const toast = dialog.locator('.Toastify__toast').filter({ hasText: 'Enter valid adult age, height and weight.' });
      await expect(toast).toHaveAttribute('role', 'alert');
      await expect(toast).toBeInViewport();
      await expect(toast.getByRole('button', { name: 'Dismiss message' })).toBeVisible();
      await compactCorner(page);
      await save.click();
      await expect(page.locator('.Toastify__toast')).toHaveCount(1);
      await compactCorner(page);
      await expect(page.getByRole('region', { name: 'Notifications', exact: true })).toHaveCount(1);
      await expect.poll(() => toast.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
      })).toBe(true);
      const footer = await dialog.locator('.profile-footer').boundingBox();
      const bounds = await toast.boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(footer!.y);
      await page.screenshot({ path: `artifacts/notification-error-${viewport.width}.png` });
      await dialog.getByRole('button', { name: 'Close dialog' }).click();
      await expect(page.locator('.Toastify__toast')).toHaveCount(1);
      await page.getByRole('button', { name: 'Dismiss message' }).click();
      await expect(page.locator('.Toastify__toast')).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test('slow saves use the shared loader, then become one dismissible success message', async ({ page }) => {
      await page.goto('/progress');
      await page.getByLabel('Weight · kg', { exact: true }).fill('100');
      await holdWrites(page);
      await page.getByRole('button', { name: 'Save weigh-in', exact: true }).click();
      const toast = page.locator('.Toastify__toast');
      await expect(toast).toContainText('Updating your space…');
      await expect(toast.locator('.kgm-dot-spinner')).toBeVisible();
      const id = await toast.getAttribute('id');
      await expect(toast.getByRole('button')).toHaveCount(0);
      await compactCorner(page);
      await page.screenshot({ path: `artifacts/notification-loading-${viewport.width}.png` });
      await page.evaluate(() => (window as unknown as { releaseWrites: () => void }).releaseWrites());
      await expect(toast).toContainText('Weigh-in saved.');
      await expect(toast).toHaveCount(1);
      await expect(toast).toHaveAttribute('id', id!);
      await expect(toast.locator('.kgm-dot-spinner')).toHaveCount(0);
      await expect(page.locator('.topbar .connection .kgm-dot-spinner')).toHaveCount(0);
      await expect(toast.getByRole('button', { name: 'Dismiss message' })).toBeVisible();
      await expect(toast).toHaveAttribute('role', 'status');
      await compactCorner(page);
      await expect.poll(() => toast.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const fab = document.querySelector('.meal-fab')!.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= fab.top;
      })).toBe(true);
      await page.screenshot({ path: `artifacts/notification-success-${viewport.width}.png` });
      await toast.getByRole('button', { name: 'Dismiss message' }).click();
      await expect(toast).toHaveCount(0);
    });
  });
}
