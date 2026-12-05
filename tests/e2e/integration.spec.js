import { test, expect } from '@playwright/test';
import { completarOnboarding, adjuntarEvidencia } from './helpers.js';

test.describe('Integración - Flujo completo auditoría', () => {
  test('onboarding → guía → evidencia → veredicto → ajustes → export', async ({ page }) => {
    // 1. Onboarding
    await completarOnboarding(page, { nombre: 'Entidad Prueba E2E', sector: 'salud', ig: 2 });

    // 2. Guía - marcar la primera pendiente como cumple
    await page.goto('/#/guia');
    await page.waitForSelector('[data-estado]');
    await page.click('[data-v="cumple"]');
    await expect(page.locator('.toast')).toContainText('Estado guardado');

    // 3. Evidencias - subir archivo y asociarlo a 1.1
    await page.goto('/#/evidencias');
    await page.waitForSelector('#dropzone');
    await adjuntarEvidencia(page, {
      archivo: { name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('contenido prueba') },
      descripcion: 'Evidencia E2E',
      salvaguarda: '1.1',
    });
    await expect(page.locator('.toast')).toContainText('SHA-256');

    // 4. Veredicto - el puntaje refleja la evaluación
    await page.goto('/#/veredicto');
    await page.waitForSelector('.kpi');
    await expect(page.locator('.kpi:has-text("Puntaje")')).toContainText('%');
    await expect(page.locator('.kpi:has-text("Confianza")')).toContainText('%');

    // 5. Ajustes - exportar JSON
    await page.goto('/#/ajustes');
    await page.waitForSelector('[data-exportar]');
    const downloadPromise = page.waitForEvent('download');
    await page.click('[data-exportar]');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^cisbiblia-.*\.json$/);

    // 6. Volver a inicio
    await page.goto('/#/inicio');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#titulo-vista')).toContainText('Inicio');
  });
});
