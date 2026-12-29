import { expect, test } from '@playwright/test';

test.describe('BioHuman F7 — Camera & Posture Lab (/postura)', () => {
  test('runs static 3-view demo capture and switches between all 3 local privacy levels on mobile 390x844 with 0 overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/postura');

    await expect(page.getByTestId('camera-posture-lab')).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Run 3-view static posture demo capture
    await page.getByTestId('posture-demo-capture-btn').click();
    await expect(page.getByTestId('posture-results-section')).toBeVisible();
    await expect(page.getByTestId('keyframe-card')).toHaveCount(3);
    await expect(page.getByTestId('metric-cervical')).toContainText('°');
    await expect(page.getByTestId('posture-motor-cues')).toBeVisible();

    // Default Level 1: face-blurred local canvas image
    await expect(page.getByTestId('keyframe-blurred-img')).toHaveCount(3);

    // Switch to Level 0: pure SVG skeleton (0 pixels)
    await page.getByTestId('privacy-level-0').check();
    await expect(page.getByTestId('keyframe-svg-preview')).toHaveCount(3);

    // Switch to Level 2: full overlay
    await page.getByTestId('privacy-level-2').check();
    await expect(page.getByTestId('keyframe-full-img')).toHaveCount(3);
  });

  test('captures 4 automatic dynamic movement keyframes on desktop 1440x900', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/postura');

    await page.getByTestId('mode-dynamic-btn').click();
    await page.getByTestId('posture-demo-capture-btn').click();

    await expect(page.getByTestId('keyframe-card')).toHaveCount(4);
    await expect(page.getByTestId('keyframes-strip')).toContainText('1. Inicio');
    await expect(page.getByTestId('keyframes-strip')).toContainText('4. Bloqueo');
  });
});
