import { expect, test } from '@playwright/test';

const SAMPLE_PLAN = {
  schema: 'biohuman/agent-plan-v1',
  generatedAt: '2026-12-18T19:00:00Z',
  generatedBy: 'e2e-agent',
  summary: 'Bloque E2E de espalda media y postura cervical.',
  safetyNotes: ['Propuesta editable de entrenamiento general.'],
  customExercises: [
    {
      slug: 'wall-chin-tuck',
      name: 'Wall Chin Tuck',
      name_es: 'Retracción cervical en pared',
      muscleGroup: 'neck',
      equipment: 'Wall',
      exerciseType: 'duration',
      instructions: 'Apoya cabeza y espalda alta contra la pared y retrae suave el mentón.',
    },
  ],
  routines: [
    {
      v: 2,
      id: 'e2e-espalda-postura',
      name: 'E2E Espalda y Postura',
      kind: 'calisthenics',
      updatedAt: '2026-12-18T19:00:00Z',
      items: [
        {
          ref: 'wg:pull-up',
          mode: 'reps',
          sets: 3,
          repsMin: 6,
          reps: 10,
          weightKg: 0,
          durationS: 0,
          distanceM: 0,
          restS: 120,
          prog: 'double',
          goal: 'strength',
        },
        {
          ref: 'custom:wall-chin-tuck',
          mode: 'time',
          sets: 3,
          reps: 0,
          weightKg: 0,
          durationS: 20,
          distanceM: 0,
          restS: 45,
          prog: 'time',
          goal: 'mobility',
        },
      ],
    },
  ],
};

test.describe('BioHuman F4 — Agentic UI & /agente end-to-end', () => {
  test('imports agent-plan-v1 with custom exercise, approves diff, persists across reload, and supports undo on mobile 390x844', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/agente');

    await expect(page.getByTestId('agent-settings-panel')).toBeVisible();

    // Verify 0 horizontal overflow on mobile 390x844
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // 1. Invalid JSON shows validation errors + repair report button
    await page.getByTestId('agent-json-textarea').fill(
      JSON.stringify({
        schema: 'biohuman/agent-plan-v1',
        generatedAt: '2026-12-18T19:00:00Z',
        generatedBy: 'broken',
        summary: 'Plan con slug inventado',
        routines: [
          {
            v: 2,
            id: 'bad-rt',
            name: 'Mala',
            kind: 'strength',
            updatedAt: '2026-12-18T19:00:00Z',
            items: [
              {
                ref: 'wg:no-existe-slug',
                mode: 'reps',
                sets: 3,
                reps: 8,
                weightKg: 0,
                durationS: 0,
                distanceM: 0,
                restS: 90,
                prog: 'double',
                goal: 'strength',
              },
            ],
          },
        ],
      }),
    );
    await page.getByTestId('agent-validate-btn').click();
    await expect(page.getByTestId('agent-validation-errors')).toBeVisible();
    await expect(page.getByTestId('copy-repair-report-btn')).toBeVisible();

    // 2. Valid JSON creates a ProposalDiffCard
    await page.getByTestId('agent-json-textarea').fill(JSON.stringify(SAMPLE_PLAN, null, 2));
    await page.getByTestId('agent-validate-btn').click();

    const diffCard = page.getByTestId('proposal-diff-card').first();
    await expect(diffCard).toBeVisible();
    await expect(diffCard).toContainText('E2E Espalda y Postura');
    await expect(diffCard).toContainText('custom:wall-chin-tuck');

    // 3. Approve proposal and verify persistence in /rutinas
    await page.getByTestId('proposal-approve-btn').first().click();
    await expect(page.getByTestId('agent-status-banner')).toContainText('aplicados');

    await page.goto('/rutinas');
    await expect(page.locator('body')).toContainText('E2E Espalda y Postura');

    // 4. Reload /agente and verify Undo reverts cleanly
    await page.goto('/agente');
    const undoBtn = page.getByTestId('audit-undo-btn').first();
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.getByTestId('agent-status-banner')).toContainText('revertido');
  });

  test('renders AgentBar on desktop 1440x900 and handles Tier 1 offline intent', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const bar = page.getByTestId('agent-bar');
    await expect(bar).toBeVisible();
    await expect(page.getByTestId('agent-tier-badge')).toContainText('Local');

    await page.locator('#bh-agent-input').fill('analiza mi semana');
    await page.getByTestId('agent-bar-submit').click();
    await expect(page.getByTestId('agent-bar-reply')).toContainText('Últimos 7 días');
  });
});
