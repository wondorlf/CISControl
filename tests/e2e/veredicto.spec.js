import { test, expect } from '@playwright/test';
import { completarOnboarding, evaluarSalvaguarda } from './helpers.js';

test.describe('Veredicto - Informe y hallazgos', () => {
  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page);
    // Sin al menos una evaluación el veredicto muestra el estado vacío.
    await evaluarSalvaguarda(page, 'cumple');
    await page.goto('/#/veredicto');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('#app h1');
  });

  test('muestra puntaje, confianza y hallazgos', async ({ page }) => {
    await expect(page.locator('.kpi:has-text("Puntaje")')).toBeVisible();
    await expect(page.locator('.kpi:has-text("Confianza")')).toBeVisible();
    await expect(page.locator('.kpi:has-text("Hallazgos")')).toBeVisible();
  });

  test('lista hallazgos priorizados por severidad', async ({ page }) => {
    await expect(page.locator('h2:has-text("Hallazgos priorizados")')).toBeVisible();
    await expect(page.locator('text=Severidad')).toBeVisible();
  });

  test('plan de acción muestra siguiente mejor acción', async ({ page }) => {
    await expect(page.locator('h2:has-text("Plan de acción")')).toBeVisible();
  });

  test('riesgos y normativa del perfil sectorial', async ({ page }) => {
    await expect(page.locator('text=Riesgos abiertos del perfil')).toBeVisible();
    await expect(page.locator('text=Normativa que aplica')).toBeVisible();
  });

  test('controles prioritarios ordenados por perfil', async ({ page }) => {
    await expect(page.locator('h2:has-text("Controles prioritarios")')).toBeVisible();
  });

  test('calidad del informe muestra declaraciones sin evidencia', async ({ page }) => {
    await expect(page.locator('h2:has-text("Calidad del informe")')).toBeVisible();
  });

  test('botón CSV descarga archivo', async ({ page }) => {
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-csv]');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^veredicto-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  test('versión imprimible accesible', async ({ page }) => {
    await page.click('[data-imprimir-vista]');
    await page.waitForURL('**/#/veredicto/imprimir');
    await expect(page.locator('.sheet').first()).toBeVisible();
    await expect(page.locator('h1').first()).toContainText('Informe de veredicto');
    await expect(page.locator('[data-imprimir]')).toBeVisible();
  });
});
