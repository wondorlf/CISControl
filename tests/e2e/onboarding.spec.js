import { test, expect } from '@playwright/test';

test.describe('Onboarding - Configuración inicial', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('#ob-nombre', { state: 'visible' });
  });

  test('flujo completo de onboarding: entidad + sector + IG + resumen', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Configura tu entidad');

    // Sin nombre ni sector el avance está bloqueado.
    await expect(page.locator('[data-siguiente]')).toBeDisabled();

    await page.fill('#ob-nombre', 'Hospital San José');
    await page.click('[data-sector="salud"]');
    await expect(page.locator('[data-siguiente]')).toBeEnabled();

    // El perfil seleccionado muestra enfoque y riesgos.
    await expect(page.locator('text=Prioriza historia clínica')).toBeVisible();

    await page.click('[data-siguiente]');
    await expect(page.locator('h1')).toContainText('Elige el nivel meta');
    await expect(page.locator('[data-ig="2"]')).toContainText('Recomendado para tu perfil');

    await page.click('[data-ig="2"]');
    await page.click('[data-siguiente]');

    await expect(page.locator('h1')).toContainText('Todo listo');
    await expect(page.locator('text=Hospital San José')).toBeVisible();
    await expect(page.locator('text=Salud (hospital, IPS, clínica)')).toBeVisible();
    await expect(page.locator('text=IG2 · 130 salvaguardas acumuladas')).toBeVisible();

    await page.click('[data-empezar]');
    await page.waitForURL('**/#/inicio');
    await expect(page.locator('#titulo-vista')).toContainText('Inicio');
    await expect(page.locator('#org-chip')).toContainText('Hospital San José');
  });

  test('cambiar sector actualiza el IG sugerido', async ({ page }) => {
    await page.fill('#ob-nombre', 'Empresa Tech');
    await page.click('[data-sector="tecnologia"]');
    await page.click('[data-siguiente]');

    // Tecnología sugiere IG2.
    await expect(page.locator('[data-ig="2"]')).toHaveAttribute('aria-pressed', 'true');

    await page.click('[data-atras]');
    await page.click('[data-sector="comercio"]');
    await page.click('[data-siguiente]');

    // Comercio sugiere IG1 y el IG manual no queda pegado.
    await expect(page.locator('[data-ig="1"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('importa un respaldo JSON desde la configuración inicial y continúa', async ({ page }) => {
    const respaldo = {
      formato: 'cisbiblia/estado',
      version: 1,
      exportado: new Date().toISOString(),
      contenido: {
        version: 1,
        org: { nombre: 'Entidad Importada', sector: 'salud', creado: new Date().toISOString() },
        auditoria: {
          id: 'importada-1',
          targetIG: 2,
          respuestas: { '1.1': { estado: 'cumple', evidencias: 0 } },
          umbrales: { cumple: 95, observaciones: 70 },
          creada: new Date().toISOString(),
          cerrada: false,
          cerradaEn: null,
        },
        evidencias: [],
        notas: {},
        favoritos: [],
        historial: [],
        tema: 'auto',
        ultimaVista: 'inicio',
      },
    };

    await page.setInputFiles('#file-importar-onb', {
      name: 'respaldo.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(respaldo)),
    });
    await expect(page.locator('.modal')).toBeVisible();
    await expect(page.locator('.modal')).toContainText('Entidad Importada');
    await page.click('.modal [data-r="1"]');

    await page.waitForURL('**/#/inicio');
    await expect(page.locator('#org-chip')).toContainText('Entidad Importada');
  });

  test('cambiar de nivel IG manual se conserva al volver atrás', async ({ page }) => {
    await page.fill('#ob-nombre', 'Comercio Central');
    await page.click('[data-sector="comercio"]');
    await page.click('[data-siguiente]');

    await page.click('[data-ig="3"]');
    await page.click('[data-atras]');
    await page.click('[data-siguiente]');

    await expect(page.locator('[data-ig="3"]')).toHaveAttribute('aria-pressed', 'true');
  });
});
