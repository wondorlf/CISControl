import { test, expect } from '@playwright/test';
import { completarOnboarding } from './helpers.js';

test.describe('Mapeos normativos', () => {
  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page);
    await page.goto('/#/mapeos');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('[data-control]');
  });

  test('muestra los 18 controles con los tres marcos', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Mapeos normativos');
    await expect(page.locator('[data-control]')).toHaveCount(18);

    const control1 = page.locator('[data-control="1"]');
    await expect(control1).toContainText('ISO 27001');
    await expect(control1).toContainText('NIST CSF 2.0');
    await expect(control1).toContainText('Ley 1581');
    await expect(control1).toContainText('A.5.9');
    await expect(control1).toContainText('ID.AM-01');
  });

  test('filtra por marco y oculta las otras columnas', async ({ page }) => {
    await page.click('[data-marco="iso27001"]');
    await expect(page.locator('[data-columna="iso27001"]')).toHaveCount(18);
    await expect(page.locator('[data-columna="nistcsf"]')).toHaveCount(0);
    await expect(page.locator('[data-columna="ley1581"]')).toHaveCount(0);
  });

  test('busca por referencia normativa', async ({ page }) => {
    await page.fill('#q-mapeos', 'A.8.13');
    await expect(page.locator('[data-control="11"]')).toBeVisible();
    await expect(page.locator('[data-control="1"]')).toHaveCount(0);
    await expect(page.locator('text=Copias de seguridad').first()).toBeVisible();
  });

  test('muestra estado vacío y permite limpiar', async ({ page }) => {
    await page.fill('#q-mapeos', 'referencia-inexistente');
    await expect(page.locator('text=Sin coincidencias')).toBeVisible();

    await page.click('[data-limpiar]');
    await expect(page.locator('[data-control]')).toHaveCount(18);
  });

  test('cita las fuentes oficiales de los tres marcos', async ({ page }) => {
    await expect(page.locator('a:has-text("Fuente oficial")')).toHaveCount(3);
    await expect(page.locator('a[href*="iso.org"]')).toBeVisible();
    await expect(page.locator('a[href*="nist.gov"]')).toBeVisible();
    await expect(page.locator('a[href*="funcionpublica.gov.co"]')).toBeVisible();
  });
});
