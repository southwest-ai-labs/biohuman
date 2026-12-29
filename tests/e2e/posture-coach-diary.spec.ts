import { expect, test } from '@playwright/test';

test.describe('BioHuman F8 — Vision Coach -> ProposalDiffCard, Collage Export & Posture Diary', () => {
  test('analyzes demo capture into ProposalDiffCard, saves routine to /rutinas, persists Posture Diary across reload on mobile 390x844', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/postura');

    // 1. Run 3-view static posture demo
    await page.getByTestId('posture-demo-capture-btn').click();
    await expect(page.getByTestId('posture-results-section')).toBeVisible();

    // 2. Run Vision Coach (degrades cleanly to offline 3D analysis without BYOK) -> renders report + ProposalDiffCard
    await page.getByTestId('run-vision-coach-btn').click();
    await expect(page.getByTestId('vision-coach-report')).toBeVisible();
    const diffCard = page.getByTestId('proposal-diff-card').first();
    await expect(diffCard).toBeVisible();
    await expect(diffCard).toContainText('Ajuste Postural 3D');

    // 3. Approve corrective routine and verify Undo button appears
    await page.getByTestId('proposal-approve-btn').first().click();
    await expect(page.getByTestId('posture-action-banner')).toContainText('Rutina postural añadida');
    await expect(page.getByTestId('posture-undo-btn')).toBeVisible();

    // 4. Save snapshot into local Posture Diary and verify persistence across reload
    await page.getByTestId('diary-note-input').fill('Baseline escritorio semana 1');
    await page.getByTestId('save-posture-diary-btn').click();
    await expect(page.getByTestId('posture-diary-entry')).toHaveCount(1);
    await expect(page.getByTestId('posture-diary-panel')).toContainText('Baseline escritorio semana 1');

    // 5. Verify 1-click technical collage PNG download triggers cleanly
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-collage-png-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^biohuman-collage-\d{4}-\d{2}-\d{2}\.png$/);

    // 6. Verify 0 horizontal overflow on mobile 390x844
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // 7. Reload /postura -> diary entry persists in IndexedDB
    await page.reload();
    await expect(page.getByTestId('posture-diary-entry')).toHaveCount(1);
    await expect(page.getByTestId('posture-diary-panel')).toContainText('Baseline escritorio semana 1');

    // 8. Verify approved routine is live in /rutinas
    await page.goto('/rutinas');
    await expect(page.locator('body')).toContainText('Ajuste Postural 3D');
  });
});
