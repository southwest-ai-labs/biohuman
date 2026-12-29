import { test, expect } from '@playwright/test';

// Wave 2 local community layer: a pseudonym independent from the health profile, an
// invitation-only activity with an explicit share allowlist, an RSVP and a cancellation.
// Everything must survive a reload, produce no console error, keep the phone viewport free of
// horizontal overflow — and make no outbound request at all.
test('perfil comunitario → actividad → invitación → respuesta → cancelación, sin red', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const errors: string[] = [];
  const outbound: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('data:') && !url.startsWith('blob:')) outbound.push(url);
  });

  await page.goto('/comunidad');
  await expect(page.getByRole('heading', { name: 'Comunidad', exact: true })).toBeVisible();
  await expect(page.getByText(/Nada de esto se publica todavía/)).toBeVisible();

  // Community profile: private until explicitly opened.
  await page.getByLabel('Alias visible').fill('Nube Temprana');
  await page.getByRole('button', { name: 'Crear perfil comunitario' }).click();
  await expect(page.getByText('Perfil comunitario creado en este dispositivo.')).toBeVisible();
  await expect(page.getByText('Nadie puede verte: la visibilidad está desactivada.')).toBeVisible();

  // Activity: invitation-only, coarse location, five default shared fields.
  await page.locator('#act-title').fill('Pino en el parque');

  // An exact address is refused: the place stays approximate.
  await page.locator('#act-place').fill('Calle 93 #11-27');
  await page.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(page.getByText(/no una dirección exacta/)).toBeVisible();

  await page.locator('#act-place').fill('Parque de la 93');
  await page.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(page.getByText('Actividad guardada en este dispositivo. Aún no se comparte con nadie.')).toBeVisible();
  await expect(page.getByText('Pino en el parque')).toBeVisible();
  await expect(page.getByText('Próxima')).toBeVisible();

  // Invitation with an expiry and a narrower allowlist, then revoke it.
  await page.getByRole('button', { name: 'Invitar' }).click();
  await page.getByLabel('Alias de la persona invitada').fill('Piedra Suave');
  await page.getByLabel('Caduca en días').fill('3');
  await page.getByRole('button', { name: 'Crear invitación' }).click();
  await expect(page.getByText('Invitación creada. Caduca sola y puedes revocarla cuando quieras.')).toBeVisible();
  await expect(page.getByText('Piedra Suave')).toBeVisible();
  await page.getByRole('button', { name: 'Revocar' }).click();
  await expect(page.getByText('Invitación revocada.')).toBeVisible();
  await expect(page.getByText(/^revoked · caduca/)).toBeVisible();

  // RSVP, then reload: the activity, the alias and the answer survive.
  await page.getByRole('button', { name: 'Voy', exact: true }).click();
  await expect(page.getByText('Respuesta guardada.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Pino en el parque')).toBeVisible();
  await expect(page.getByText(/1 \/ 6 confirmadas/)).toBeVisible();
  await expect(page.getByText(/tu respuesta: going/)).toBeVisible();
  await page.screenshot({ path: 'test-results/community-desktop-light.png', fullPage: true });

  // Cancelling keeps the responses as a record and stops new ones.
  await page.getByRole('button', { name: 'Cancelar actividad' }).click();
  await page.getByLabel('Motivo de la cancelación').fill('Lluvia');
  await page.getByRole('button', { name: 'Confirmar cancelación' }).click();
  await expect(page.getByText('Actividad cancelada. Las respuestas quedan como registro.')).toBeVisible();
  await expect(page.getByText('Cancelada', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Voy', exact: true })).toBeDisabled();

  // Blocking and reporting stay local and never accept contact details.
  await page.getByLabel('Alias a bloquear').fill('Ruido');
  await page.getByRole('button', { name: 'Bloquear alias' }).click();
  await expect(page.getByText('Alias bloqueado en este dispositivo.')).toBeVisible();
  await page.getByLabel('Alias a reportar').fill('Ruido');
  await page.getByLabel('Nota').fill('escribe a ana@example.com');
  await page.getByRole('button', { name: 'Reportar alias' }).click();
  await expect(page.getByText(/no puede contener datos de contacto/)).toBeVisible();

  expect(errors).toEqual([]);
  expect(outbound).toEqual([]);
});

test('la capa comunitaria cabe en un móvil y se puede borrar por completo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/comunidad');
  await page.getByLabel('Alias visible').fill('Piedra Suave');
  await page.getByRole('button', { name: 'Crear perfil comunitario' }).click();
  await expect(page.getByRole('heading', { name: 'Perfil comunitario' })).toBeVisible();

  const overflow = await page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'test-results/community-mobile-light.png', fullPage: true });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: 'test-results/community-mobile-dark.png', fullPage: true });

  await page.getByRole('button', { name: 'Borrar mi capa comunitaria' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Borrar todo' }).click();
  await expect(page.getByText('Capa comunitaria borrada de este dispositivo. Tus entrenamientos no se tocaron.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Crear perfil comunitario' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Alias visible')).toHaveValue('');
});
