import { test, expect } from '@playwright/test';
import { completarOnboarding } from './helpers.js';

test.describe('CISBiblia - Tests básicos de navegación', () => {
  test('la app carga y muestra el título', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveTitle(/CISBiblia/);
  });

  test('onboarding se muestra si no hay entidad', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toContainText('Configura tu entidad');
  });

  test('navegación directa a vistas principales', async ({ page }) => {
    await completarOnboarding(page, { nombre: 'Entidad Nav', sector: 'comercio', ig: 1 });

    const vistas = [
      ['inicio', 'Inicio'],
      ['guia', 'Guía'],
      ['biblia', 'Biblia'],
      ['checklist', 'Checklist'],
      ['evidencias', 'Evidencias'],
      ['veredicto', 'Veredicto'],
      ['ajustes', 'Ajustes'],
    ];

    for (const [vista, titulo] of vistas) {
      await page.goto(`/#/${vista}`);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('#app')).toBeVisible();
      await expect(page.locator('#titulo-vista')).toContainText(titulo);
    }
  });

  test('API endpoints responden', async ({ page }) => {
    const endpoints = [
      '/api/salud',
      '/api/meta',
      '/api/catalogo',
      '/api/sectores',
      '/api/glosario',
      '/api/contenido',
    ];

    for (const endpoint of endpoints) {
      const response = await page.request.get(endpoint);
      expect(response.status(), endpoint).toBe(200);
      const data = await response.json();
      expect(data, endpoint).toBeTruthy();
    }
  });

  test('POST /api/veredicto calcula correctamente', async ({ page }) => {
    const catalogoResp = await page.request.get('/api/catalogo');
    const catalogo = await catalogoResp.json();
    const ig1 = catalogo.salvaguardas.filter((s) => s.ig === 1).map((s) => s.id);

    const respuestas = Object.fromEntries(ig1.map((id) => [id, { estado: 'cumple', evidencias: 1 }]));

    const response = await page.request.post('/api/veredicto', {
      data: { targetIG: 1, respuestas, umbrales: { cumple: 95, observaciones: 70 } },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.puntaje).toBe(100);
    expect(data.veredicto).toBe('cumple');
    expect(data.confianza).toBe(100);
  });
});
