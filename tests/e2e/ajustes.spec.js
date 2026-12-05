import { test, expect } from '@playwright/test';
import { completarOnboarding } from './helpers.js';

test.describe('Ajustes - Configuración de la entidad', () => {
  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page, { nombre: 'Entidad Ajustes', sector: 'comercio', ig: 1 });
    await page.goto('/#/ajustes');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('#org-nombre');
  });

  test('muestra entidad actual y permite editar', async ({ page }) => {
    await expect(page.locator('h2:has-text("Perfil de la entidad")')).toBeVisible();
    await expect(page.locator('#org-nombre')).toHaveValue('Entidad Ajustes');
    await expect(page.locator('#org-sector')).toHaveValue('comercio');
  });

  test('sectores agrupados por naturaleza', async ({ page }) => {
    await expect(page.locator('#org-sector optgroup')).toHaveCount(3);
    await expect(page.locator('#org-sector optgroup[label="Sector público"]')).toHaveCount(1);
    await expect(page.locator('#org-sector optgroup[label="Sector privado"]')).toHaveCount(1);
    await expect(page.locator('#org-sector optgroup[label="Mixta o especializada"]')).toHaveCount(1);
  });

  test('cambiar sector muestra enfoque y riesgos', async ({ page }) => {
    await page.selectOption('#org-sector', 'salud');
    await expect(page.locator('text=Prioriza historia clínica')).toBeVisible();
    await expect(page.locator('text=Continuidad asistencial').first()).toBeVisible();
  });

  test('nivel IG meta con conteos', async ({ page }) => {
    await expect(page.locator('h2:has-text("Nivel meta")')).toBeVisible();
    await expect(page.locator('[data-ig="1"]')).toContainText('56 salvaguardas acumuladas');
    await expect(page.locator('[data-ig="2"]')).toContainText('130 salvaguardas acumuladas');
    await expect(page.locator('[data-ig="3"]')).toContainText('153 salvaguardas acumuladas');
  });

  test('umbrales de veredicto editables', async ({ page }) => {
    await expect(page.locator('#umbral-cumple')).toBeVisible();
    await expect(page.locator('#umbral-obs')).toBeVisible();

    await page.fill('#umbral-cumple', '90');
    await page.click('[data-guardar-umbrales]');
    await expect(page.locator('.toast')).toContainText('Umbrales actualizados');
  });

  test('estado de auditoría: cerrar y reabrir', async ({ page }) => {
    await expect(page.locator('h2:has-text("Auditoría")')).toBeVisible();
    await page.click('[data-cerrar]');
    await expect(page.locator('.modal')).toBeVisible();
    await page.click('.modal [data-r="1"]');
    await expect(page.locator('[data-abrir]')).toBeVisible();
    await page.click('[data-abrir]');
    await page.click('.modal [data-r="1"]');
    await expect(page.locator('[data-cerrar]')).toBeVisible();
  });

  test('exportar JSON descarga respaldo', async ({ page }) => {
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-exportar]');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cisbiblia-.*\.json$/);
  });

  test('uso de almacenamiento visible', async ({ page }) => {
    await expect(page.locator('text=Espacio usado en el navegador')).toBeVisible();
    await expect(page.locator('#uso-almacenamiento')).not.toHaveText('Calculando…');
  });

  test('borrado total con doble confirmación', async ({ page }) => {
    await page.click('[data-borrar-todo]');
    await expect(page.locator('.modal')).toBeVisible();
    await expect(page.locator('text=Esta acción no se puede deshacer')).toBeVisible();
    await page.click('.modal [data-r="0"]');
    await expect(page.locator('.modal')).not.toBeVisible();
  });

  test('tema y acerca de', async ({ page }) => {
    await expect(page.locator('h2:has-text("Apariencia")')).toBeVisible();
    await expect(page.locator('h2:has-text("Acerca de CISBiblia")')).toBeVisible();
  });
});
