import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { completarOnboarding, adjuntarEvidencia } from './helpers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test.describe('Evidencias - Gestión de archivos', () => {
  const archivoPrueba = path.join(__dirname, '..', 'fixtures', 'test-evidence.txt');

  test.beforeAll(() => {
    if (!fs.existsSync(archivoPrueba)) {
      fs.mkdirSync(path.dirname(archivoPrueba), { recursive: true });
      fs.writeFileSync(archivoPrueba, 'Contenido de prueba para evidencia');
    }
  });

  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page);
    await page.goto('/#/evidencias');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('#dropzone');
  });

  test('subir archivo por dropzone calcula SHA-256', async ({ page }) => {
    await adjuntarEvidencia(page, { archivo: archivoPrueba, descripcion: 'Inventario de prueba' });

    await expect(page.locator('.toast')).toContainText('SHA-256');
    await expect(page.locator('text=test-evidence.txt')).toBeVisible();
  });

  test('modal de metadatos al subir archivo', async ({ page }) => {
    const elegido = page.waitForEvent('filechooser');
    await page.click('#dropzone');
    const fileChooser = await elegido;
    await fileChooser.setFiles(archivoPrueba);

    const modal = page.locator('.modal');
    await expect(modal).toBeVisible();
    await expect(page.locator('#ev-salvaguarda')).toBeVisible();
    await expect(page.locator('#ev-descripcion')).toBeVisible();
    await expect(page.locator('#ev-vence')).toBeVisible();

    await page.selectOption('#ev-salvaguarda', '1.1');
    await page.fill('#ev-descripcion', 'Evidencia de prueba automatizada');
    await page.click('.modal [data-guardar]');

    await expect(modal).not.toBeVisible();
    await expect(page.locator('.toast')).toContainText(/evidencia guardada/);
  });

  test('la descripción es obligatoria', async ({ page }) => {
    const elegido = page.waitForEvent('filechooser');
    await page.click('#dropzone');
    const fileChooser = await elegido;
    await fileChooser.setFiles(archivoPrueba);

    await page.click('.modal [data-guardar]');
    await expect(page.locator('.toast.error')).toContainText('Escribe qué demuestra');
    await expect(page.locator('.modal')).toBeVisible();
  });

  test('filtrar por texto', async ({ page }) => {
    await adjuntarEvidencia(page, { archivo: archivoPrueba, descripcion: 'Inventario de prueba' });

    await page.fill('#q-evidencia', 'test-evidence');
    await expect(page.locator('text=test-evidence.txt')).toBeVisible({ timeout: 5000 });

    await page.fill('#q-evidencia', 'sin-coincidencias');
    await expect(page.locator('text=test-evidence.txt')).not.toBeVisible({ timeout: 5000 });
  });

  test('cobertura de evidencia muestra porcentaje', async ({ page }) => {
    await expect(page.locator('h2:has-text("Cobertura de evidencia")')).toBeVisible();
    await expect(page.locator('text=salvaguardas evaluadas como cumple o parcial')).toBeVisible();
  });
});
