const { test, expect } = require('@playwright/test');

test('member sign-in and password recovery controls render without horizontal overflow', async ({ page }) => {
  await page.goto('/member.html');
  await expect(page.getByRole('heading', { name: /เข้าสู่ห้องเรียน BIRD CHINESE/i })).toBeVisible();
  await expect(page.locator('#li-email')).toBeAttached();
  await expect(page.locator('#li-pass')).toBeAttached();
  await expect(page.getByRole('button', { name: /ลืมรหัสผ่าน/i })).toBeAttached();
  const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('password recovery form exists and starts hidden', async ({ page }) => {
  await page.goto('/member.html');
  await expect(page.locator('#recovery-form')).toBeAttached();
  await expect(page.locator('#recovery')).toBeHidden();
  await expect(page.locator('#forgot-password')).toBeEnabled();
});
