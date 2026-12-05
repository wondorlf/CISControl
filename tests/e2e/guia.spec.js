import { test, expect } from '@playwright/test';
import { completarOnboarding } from './helpers.js';

test.describe('Guía - Wizard por prioridad', () => {
  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page);
    await page.goto('/#/guia');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-estado]');
  });

  const salvaguardaActual = (page) => page.locator('#app h1 .mono').first();

  test('muestra la primera salvaguarda pendiente con su ficha', async ({ page }) => {
    await expect(page.locator('text=Qué significa')).toBeVisible();
    await expect(page.locator('text=Cómo cumplirla')).toBeVisible();
    await expect(page.locator('text=Evidencia que sirve')).toBeVisible();
    await expect(page.locator('text=Error común')).toBeVisible();
    await expect(page.locator('text=Ejemplo').first()).toBeVisible();
  });

  test('cambiar estado a Cumple avanza a la siguiente', async ({ page }) => {
    const antes = await salvaguardaActual(page).textContent();

    await page.click('[data-v="cumple"]');
    await expect(page.locator('.toast')).toContainText('Estado guardado');

    await expect
      .poll(async () => (await salvaguardaActual(page).textContent().catch(() => null)))
      .not.toBe(antes);
  });

  test('Anterior vuelve a la salvaguarda ya evaluada', async ({ page }) => {
    const primera = await salvaguardaActual(page).textContent();

    await page.click('[data-v="cumple"]');
    await expect(page.locator('[data-atras]')).toBeVisible();
    await page.click('[data-atras]');
    await expect(page.locator('#app h1 .mono').first()).toHaveText(primera.trim());

    await page.click('[data-adelante]');
    await expect
      .poll(async () => (await salvaguardaActual(page).textContent().catch(() => null)))
      .not.toBe(primera);
  });

  test('botón Saltar omite la salvaguarda actual', async ({ page }) => {
    const antes = await salvaguardaActual(page).textContent();

    await page.click('[data-saltar]');
    await expect
      .poll(async () => (await salvaguardaActual(page).textContent().catch(() => null)))
      .not.toBe(antes);
  });

  test('guardar nota persiste', async ({ page }) => {
    await page.fill('#nota-guia', 'Revisar trimestralmente');
    await page.click('[data-guardar-nota]');
    await expect(page.locator('.toast')).toContainText('Nota guardada');

    await page.reload();
    await page.waitForSelector('#nota-guia');
    await expect(page.locator('#nota-guia')).toHaveValue('Revisar trimestralmente');
  });

  test('muestra prioridad sectorial y motivo', async ({ page }) => {
    await expect(page.locator('.badge:has-text("Prioridad")')).toBeVisible();
    await expect(page.locator('text=Por qué ahora')).toBeVisible();
  });
});
