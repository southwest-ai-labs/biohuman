import { test, expect } from '@playwright/test';

// Wave 1 personal-training flow: optional onboarding, an editable weekly plan and the
// off-catalogue handstand mark. All of it must survive a reload, and none of it may log
// console errors or overflow a phone viewport.
test('onboarding opcional → plan semanal editable → marca de pino libre persistente', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/entrenar');
  await expect(page.getByRole('heading', { name: 'Tu semana, sin adivinar' })).toBeVisible();
  await expect(page.getByText('nunca lesiones, diagnósticos, edad ni sexo')).toBeVisible();
  await page.getByLabel('Días por semana').fill('3');
  await page.getByLabel('Minutos por sesión').fill('40');
  await page.getByRole('button', { name: 'Crear mi programa' }).click();

  await expect(page.getByRole('heading', { name: 'Tu plan semanal' })).toBeVisible();
  await expect(page.getByText('Propuesta editable a partir de tus rutinas')).toBeVisible();
  await expect(page.getByText('Semana 1', { exact: true })).toBeVisible();
  // Cuatro semanas × tres días: un selector de rutina por día planificado.
  await expect(page.getByLabel('Rutina 1.1')).toBeVisible();
  await expect(page.getByLabel('Rutina 4.3')).toBeVisible();

  // Editar un día concreto y comprobar que sobrevive a la recarga.
  const day = page.getByLabel('Rutina 1.1');
  const options = await day.locator('option').allTextContents();
  expect(options.length).toBeGreaterThan(1);
  await day.selectOption({ index: 1 });
  const chosen = await day.inputValue();
  await expect(page.getByText('Día actualizado.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Rutina 1.1')).toHaveValue(chosen);

  // Empezar desde el plan abre una sesión real y deja volver al plan al cancelarla.
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Entrenar', exact: true })).toBeVisible();
  await expect(page.getByLabel('Ejercicio actual')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar sesión' }).click();
  await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tu plan semanal' })).toBeVisible();

  // Marca de habilidad fuera de catálogo: se guarda, se muestra y persiste.
  await page.goto('/historial');
  await page.getByLabel('Tiempo mantenido (s)').fill('12.5');
  await page.getByRole('button', { name: 'Guardar marca' }).click();
  await expect(page.getByText('Mejor: 12.5 s')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Mejor: 12.5 s')).toBeVisible();
  await expect(page.getByText('Todavía no hay marcas.')).toHaveCount(0);

  // La portada anuncia la próxima sesión planificada.
  await page.goto('/');
  await expect(page.getByText('Próxima sesión del plan')).toBeVisible();

  // Móvil: el plan no desborda horizontalmente.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/entrenar');
  await expect(page.getByRole('heading', { name: 'Tu plan semanal' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/plan-mobile-light.png', fullPage: true });

  await expect(page.locator('[role="alert"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});
