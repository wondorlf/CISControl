import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { completarOnboarding } from './helpers.js';

const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function auditar(page) {
  return new AxeBuilder({ page }).withTags(ETIQUETAS).analyze();
}

test.describe.configure({ timeout: 180000 });

test.describe('Accesibilidad WCAG 2.1 AA', () => {
  test('onboarding no tiene violaciones', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('#ob-nombre', { state: 'visible' });

    const { violations } = await auditar(page);
    expect(violations).toEqual([]);
  });

  test('vistas principales no tienen violaciones tras onboarding', async ({ page }) => {
    await completarOnboarding(page, { nombre: 'Entidad Accesible', sector: 'salud', ig: 2 });

    for (const vista of ['inicio', 'guia', 'biblia', 'mapeos', 'checklist', 'evidencias', 'veredicto', 'ajustes']) {
      await page.goto(`/#/${vista}`);
      await page.waitForSelector('#app h1, #app h2');

      const { violations } = await auditar(page);
      const resumen = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} nodos — ${v.help}`);
      expect(resumen, `Vista ${vista}`).toEqual([]);
    }
  });
});
