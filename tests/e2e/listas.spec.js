import { test, expect } from '@playwright/test';
import { completarOnboarding } from './helpers.js';

test.describe('Listas largas - carga progresiva', () => {
  test.beforeEach(async ({ page }) => {
    await completarOnboarding(page, { nombre: 'Entidad Listas', sector: 'salud', ig: 3 });
  });

  test('biblia pinta una tanda y añade más al pedirlo', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('.details');

    await expect(page.locator('.details')).toHaveCount(24);
    await expect(page.locator('[data-ver-mas]')).toBeVisible();

    await page.click('[data-ver-mas]');
    await expect(page.locator('.details')).toHaveCount(48);
  });

  test('checklist reinicia la tanda al cambiar de filtro', async ({ page }) => {
    await page.goto('/#/checklist');
    await page.waitForSelector('.list-row');

    await expect(page.locator('.list-row')).toHaveCount(24);
    await page.click('[data-ver-mas]');
    await expect(page.locator('.list-row')).toHaveCount(48);

    await page.click('[data-fest="sin"]');
    await expect(page.locator('.list-row')).toHaveCount(24);
  });

  test('checklist muestra el flujo y la barra de contexto al filtrar un control', async ({ page }) => {
    await page.goto('/#/checklist');
    await page.waitForSelector('.list-row');

    await expect(page.locator('.flujo-paso[aria-current="step"]')).toContainText('Elige el control');

    await page.selectOption('#f-control', '5');
    const barra = page.locator('#barra-contexto');
    await expect(barra).toBeVisible();
    await expect(barra).toContainText('Control 5');
    await expect(page.locator('.flujo-paso[aria-current="step"]')).toContainText('Marca el estado');
    await expect(page.locator('.card-foco')).toHaveCount(1);

    // Salta a la primera pendiente y la resalta sobre el resto.
    await barra.locator('[data-ir-pendiente]').click();
    const fila = page.locator('.list-row.fila-destacada');
    await expect(fila).toHaveCount(1);

    // Desde la barra se abre esa misma ficha en la Biblia.
    const id = await fila.getAttribute('data-fila');
    await barra.locator('[data-ver-biblia]').click();
    await page.waitForURL(`**/#/biblia/${id}`);
    await expect(page.locator(`details[data-detalle="${id}"]`)).toHaveAttribute('open', '');
  });

  test('biblia responde una pregunta y abre la mejor coincidencia', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('#q-biblia');

    await page.fill('#q-biblia', '¿cómo protejo las copias de seguridad?');
    await expect(page.locator('#panel-busqueda')).toBeVisible();
    await expect(page.locator('#panel-busqueda')).toContainText('Respuesta sugerida');
    await expect(page.locator('#panel-busqueda')).toContainText('11.2');

    await page.locator('#panel-busqueda [data-abrir-resultado="11.2"]').click();
    await page.waitForURL('**/#/biblia/11.2');
    await expect(page.locator('details[data-detalle="11.2"]')).toHaveAttribute('open', '');
  });

  test('toda la fila del resultado abre la ficha completa', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('#q-biblia');

    await page.fill('#q-biblia', '¿cómo protejo las copias de seguridad?');
    await page.locator('#panel-busqueda [data-resultado="11.2"] .list-title').click();
    await page.waitForURL('**/#/biblia/11.2');

    const ficha = page.locator('details[data-detalle="11.2"]');
    await expect(ficha).toHaveAttribute('open', '');
    for (const campo of ['Norma / numeral', 'Objetivo de control', 'Evidencia esperada', 'Prueba recomendada', 'Riesgo asociado', 'Cómo cumplirlo']) {
      await expect(ficha).toContainText(campo);
    }
  });

  test('la vista rápida muestra la ficha sin salir de la búsqueda', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('#q-biblia');

    const consulta = '¿cómo protejo las copias de seguridad?';
    await page.fill('#q-biblia', consulta);
    await page.locator('#panel-busqueda [data-vista-rapida="11.2"]').click();

    const dialogo = page.locator('.modal');
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText('Objetivo de control');
    await expect(dialogo).toContainText('Evidencia esperada');
    await expect(dialogo).toContainText('Riesgo asociado');
    await expect(dialogo).toContainText('Cómo cumplirlo');
    await expect(dialogo).toContainText('Error común');
    await expect(dialogo).toContainText('Ejemplo');

    // El foco se queda dentro del modal mientras se recorre con Tab.
    await page.keyboard.press('Tab');
    await expect(page.locator('.modal :focus')).toHaveCount(1);

    // Al abrir la ficha completa, el modal se cierra y la búsqueda sigue activa.
    await dialogo.locator('[data-abrir-completa]').click();
    await page.waitForURL('**/#/biblia/11.2');
    await expect(page.locator('details[data-detalle="11.2"]')).toHaveAttribute('open', '');
    await expect(page.locator('#q-biblia')).toHaveValue(consulta);
  });

  test('al abrir una ficha se conserva la búsqueda y se puede volver a ella', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('#q-biblia');

    const consulta = '¿cómo protejo las copias de seguridad?';
    await page.fill('#q-biblia', consulta);
    await page.locator('#panel-busqueda [data-abrir-resultado="11.2"]').click();
    await page.waitForURL('**/#/biblia/11.2');

    // La búsqueda sigue activa y la ficha abierta se anuncia en una barra de contexto.
    await expect(page.locator('#q-biblia')).toHaveValue(consulta);
    await expect(page.locator('.flujo-paso[aria-current="step"]')).toContainText('Marca el estado');
    await expect(page.locator('#ficha-abierta')).toContainText(`Resultado de «${consulta}»`);

    // El encabezado de la ficha queda a la vista, debajo de la barra sticky:
    // se puede leer desde el principio y volver a cerrar con su propio resumen.
    const resumen = page.locator('details[data-detalle="11.2"] > summary');
    await expect(resumen).toBeInViewport();
    const [cajaResumen, cajaBarra] = await Promise.all([
      resumen.boundingBox(),
      page.locator('#ficha-abierta').boundingBox(),
    ]);
    expect(cajaResumen.y).toBeGreaterThanOrEqual(cajaBarra.y + cajaBarra.height - 2);

    // "Volver a los resultados" cierra la ficha y deja de nuevo la búsqueda a la vista.
    await page.locator('#ficha-abierta [data-volver-busqueda]').click();
    await page.waitForURL('**/#/biblia');
    await expect(page.locator('#panel-busqueda')).toBeVisible();
    await expect(page.locator('#q-biblia')).toHaveValue(consulta);
    await expect(page.locator('details[data-detalle="11.2"]')).not.toHaveAttribute('open', '');
  });

  test('el índice de palabras clave lleva a fichas con los cinco campos', async ({ page }) => {
    await page.goto('/#/biblia');
    await page.waitForSelector('#q-biblia');

    await expect(page.locator('[data-clave]')).toHaveCount(30);
    await page.locator('[data-clave="copias de seguridad"]').click();
    await expect(page.locator('#panel-busqueda')).toContainText('11.2');

    await page.locator('#panel-busqueda [data-abrir-resultado="11.2"]').click();
    const ficha = page.locator('details[data-detalle="11.2"]');
    await expect(ficha).toContainText('Norma / numeral');
    await expect(ficha).toContainText('Objetivo de control');
    await expect(ficha).toContainText('Evidencia esperada');
    await expect(ficha).toContainText('Prueba recomendada');
    await expect(ficha).toContainText('Riesgo asociado');
  });

  test('una ficha abierta desde la guía queda visible en biblia', async ({ page }) => {
    await page.goto('/#/guia');
    await page.waitForSelector('[data-ficha]');

    const id = await page.locator('[data-ficha]').first().getAttribute('data-ficha');
    await page.click('[data-ficha]');
    await page.waitForURL(`**/#/biblia/${id}`);

    await expect(page.locator(`details[data-detalle="${id}"]`)).toHaveAttribute('open', '');
  });
});
