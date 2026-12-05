import { expect } from '@playwright/test';

/**
 * Completa el onboarding actual (nombre → tarjeta de sector → nivel IG → resumen).
 * Deja la app en `#/inicio` con la auditoría creada en el navegador.
 */
export async function completarOnboarding(page, { nombre = 'Entidad E2E', sector = 'salud', ig = 2 } = {}) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.waitForSelector('#ob-nombre', { state: 'visible' });

  await page.fill('#ob-nombre', nombre);
  await page.click(`[data-sector="${sector}"]`);
  await page.click('[data-siguiente]');

  await page.waitForSelector('[data-ig]');
  await page.click(`[data-ig="${ig}"]`);
  await page.click('[data-siguiente]');

  await page.waitForSelector('[data-empezar]');
  await page.click('[data-empezar]');

  await page.waitForURL('**/#/inicio');
  await expect(page.locator('#titulo-vista')).toContainText('Inicio');
}

/** Registra una evaluación para que el veredicto deje de estar vacío. */
export async function evaluarSalvaguarda(page, valor = 'cumple') {
  await page.goto('/#/guia');
  await page.waitForSelector('[data-estado]');
  await page.click(`[data-v="${valor}"]`);
  await expect(page.locator('.toast')).toBeVisible();
}

/** Sube un archivo por la dropzone y completa el modal de metadatos. */
export async function adjuntarEvidencia(page, { archivo, descripcion = 'Evidencia E2E', salvaguarda } = {}) {
  const selector = page.waitForEvent('filechooser');
  await page.click('#dropzone');
  const fileChooser = await selector;
  if (typeof archivo === 'string') await fileChooser.setFiles(archivo);
  else await fileChooser.setFiles(archivo);

  const modal = page.locator('.modal');
  await expect(modal).toBeVisible();
  if (salvaguarda) await page.selectOption('#ev-salvaguarda', salvaguarda);
  await page.fill('#ev-descripcion', descripcion);
  await page.click('.modal [data-guardar]');
  await expect(modal).not.toBeVisible({ timeout: 15000 });
}
