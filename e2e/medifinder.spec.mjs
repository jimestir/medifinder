import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const button = (page, name) => page.getByRole('button', {name, exact:true});
const row = (page, name) => page.getByRole('row').filter({hasText:name});
async function login(page, pharmacy = false) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(pharmacy ? 'farmacia.central@demo.local' : 'maria.garcia@demo.local');
  await page.getByLabel('Contraseña').fill('Demo1234!');
  await button(page, 'Entrar').click();
  await expect(page).toHaveURL('http://127.0.0.1:5284/');
}
async function inventory(page) {
  await login(page, true);
  await page.goto('/inventory');
  await expect(page.getByText('Actualización en directo')).toBeVisible();
  await expect(row(page, 'Paracetamol')).toBeVisible();
}
async function search(page, q) {
  await page.goto('/');
  await page.getByPlaceholder(/Ej. vitamina/).fill(q);
  await button(page, 'Comparar').click();
}
async function cart(page, name = 'Paracetamol') {
  await login(page);
  await search(page, name);
  await button(row(page, 'Farmacia Central'), 'Al carrito').click();
  await expect(page.getByText(/Añadido al carrito/)).toBeVisible();
  await page.goto('/cart');
  await expect(row(page,name)).toBeVisible();
}
async function edit(page, name, field, value) {
  await button(page,'Editar ' + name).click();
  await page.getByLabel(field, {exact:true}).fill(value);
  await button(page,'Guardar cambios').click();
  await expect(page.getByText(/Se han guardado/)).toBeVisible();
}

test('CP-01 · Comparar precios disponibles', async ({page}) => {
  await search(page,'Protector solar');
  await expect(row(page,'Protector solar')).toHaveCount(3);
  await expect(row(page,'Chamberí')).toContainText('Ahorras 2,30');
});
test('CP-02 · Sin resultados', async ({page}) => {
  await search(page,'inexistenteXYZ');
  await expect(page.getByText(/No encontramos ofertas/)).toBeVisible();
});
test('CP-03 · Excluir agotados', async ({page}) => {
  await search(page,'Paracetamol');
  await expect(row(page,'Paracetamol')).toHaveCount(3);
  await expect(page.getByLabel('Solo productos con stock')).toHaveCount(0);
  await expect(row(page,'Retiro')).toHaveCount(0);
  await page.goto('/?q=Paracetamol&inStock=false');
  await expect(row(page,'Paracetamol')).toHaveCount(3);
  await expect(row(page,'Retiro')).toHaveCount(0);
});
test('Recuperar la búsqueda tras una interrupción de red', async ({page}) => {
  await page.route('**/api/search?*', route => route.abort('failed'), { times: 1 });
  await search(page,'Paracetamol');
  await expect(page.getByText(/No se pudo conectar con el buscador/)).toBeVisible();
  await button(page,'Comparar').click();
  await expect(row(page,'Paracetamol')).toHaveCount(3);
  await expect(page.getByText(/No se pudo conectar con el buscador/)).toHaveCount(0);
});
test('CP-04 · Añadir y modificar cantidad', async ({page}) => {
  await cart(page);
  await page.getByRole('spinbutton').fill('2');
  await page.getByRole('spinbutton').press('Enter');
  await expect(row(page,'Paracetamol')).toContainText('9.90');
});
test('CP-05 · Reservar y filtrar activas', async ({page}) => {
  await cart(page,'Protector solar');
  await button(page,'Reservar conjunto').click();
  await page.getByLabel('Estado de la reserva').selectOption('CONFIRMED');
  await page.getByLabel('Buscar producto').fill('solar');
  await expect(page.locator('.reservation-group')).toContainText('Protector solar');
  await expect(page.getByText(/Caduca en/)).toBeVisible();
});
test('CP-06 · Reserva y cancelación reflejadas en directo', async ({page,browser}) => {
  const panel = await browser.newPage();
  try {
    await inventory(panel);
    await cart(page);
    await button(page,'Reservar conjunto').click();
    await expect(row(panel,'Paracetamol')).toContainText('39 unidades');
    page.once('dialog', d => d.accept());
    await page.locator('.reservation-group').filter({hasText:'Paracetamol'}).getByText('Cancelar todo').click();
    await expect(row(panel,'Paracetamol')).toContainText('40 unidades');
    await page.getByLabel('Estado de la reserva').selectOption('CANCELLED');
    await expect(page.locator('.reservation-group')).toContainText('Paracetamol');
    await panel.locator('summary').click();
    await expect(panel.getByText('Canceladas',{exact:true}).locator('..')).toContainText('1');
    await test.info().attach('Resumen en directo', {body:await panel.screenshot(), contentType:'image/png'});
  } finally { await panel.close(); }
});
test('CP-07 · Editar inventario', async ({page}) => {
  await inventory(page);
  await edit(page,'Amoxicilina 500 mg','Stock','4');
  await expect(row(page,'Amoxicilina')).toContainText('4 · Últimas unidades');
});
test('CP-08 · Conservar borrador ante edición simultánea', async ({page,context}) => {
  await inventory(page);
  const other = await context.newPage();
  await other.goto('/inventory');
  await button(other,'Editar Paracetamol 500 mg').click();
  await other.getByLabel('Precio (€)').fill('5.20');
  await edit(page,'Paracetamol 500 mg','Stock','38');
  await expect(other.getByRole('alert')).toContainText('borrador');
  await expect(other.getByLabel('Precio (€)')).toHaveValue('5.20');
  await test.info().attach('Conflicto', {body:await other.screenshot(), contentType:'image/png'});
  other.once('dialog', d => d.accept());
  await button(other,'Recargar datos actuales').click();
  await expect(other.getByLabel('Stock',{exact:true})).toHaveValue('38');
  await expect(other.getByLabel('Precio (€)')).toHaveValue('4.95');
});
test('CP-09 · Rechazar existencias negativas', async ({page}) => {
  await inventory(page);
  await button(page,'Editar Ibuprofeno 400 mg').click();
  const stock = page.getByLabel('Stock',{exact:true});
  await stock.fill('-1');
  await button(page,'Guardar cambios').click();
  await expect(page.locator('input:invalid')).toHaveCount(1);
  await expect(row(page,'Ibuprofeno')).toContainText('25 unidades');
});
test('CP-10 · Revisar el nuevo precio antes de confirmar', async ({page,browser}) => {
  await cart(page,'Ibuprofeno');
  const panel = await browser.newPage();
  try {
    await inventory(panel);
    await edit(panel,'Ibuprofeno 400 mg','Precio (€)','7.20');
    await button(page,'Reservar conjunto').click();
    await expect(page.getByText(/6,50 € a 7,20 €/)).toBeVisible();
    await expect(row(page,'Ibuprofeno')).toContainText('7.20');
    await expect(row(panel,'Ibuprofeno')).toContainText('25 unidades');
    await test.info().attach('Revisión de precio',{body:await page.screenshot(),contentType:'image/png'});
    await button(page,'Reservar conjunto').click();
    await expect(row(panel,'Ibuprofeno')).toContainText('24 unidades');
  } finally { await panel.close(); }
});
test('CP-11 · Exportar solo las filas filtradas', async ({page}) => {
  await inventory(page);
  await page.getByPlaceholder('Nombre o código EAN').fill('Omeprazol');
  const file = page.waitForEvent('download');
  await button(page,'Exportar CSV (1)').click();
  const csv = await readFile(await (await file).path(),'utf8');
  expect(csv.split('\r\n')).toHaveLength(2);
  expect(csv).toContain('Omeprazol 20 mg');
});
test('CP-12 · Agotado después de añadirlo al carrito', async ({page,browser}) => {
  await cart(page,'Omeprazol');
  const panel = await browser.newPage();
  try {
    await inventory(panel);
    await edit(panel,'Omeprazol 20 mg','Stock','0');
    await button(page,'Reservar conjunto').click();
    await expect(page.getByText(/Unidades disponibles: 0/)).toBeVisible();
    await expect(button(page,'Reservar conjunto')).toBeDisabled();
  } finally { await panel.close(); }
});
