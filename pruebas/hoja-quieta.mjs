// Uso: node pruebas/hoja-quieta.mjs [url_base] [carpeta de capturas]   (estático del repositorio: servidor-local.mjs)
// La hoja de abajo y lo que sigue su borde (el botón de «mi ubicación», el letrero Leaflet/Mapbox), 9-dic-2026, Oscar:
//  - al SUBIR la hoja (arrastre, asa) el botón y el letrero se quedan quietos: la hoja pasa por encima y los tapa;
//  - al BAJARLA, bajan pegados a su borde (la misma distancia), también en la mitad del arrastre;
//  - abajo (contraída) no se asoma un bloque cortado (antes, media tarjeta del valor en «Confirma tu viaje»): en el
//    inicio y al confirmar el viaje.
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';

const BASE = process.argv[2] || 'http://localhost:5261/';
const DIR = process.argv[3] || '/tmp';
const b = await chromium.launch({ executablePath: '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false });
await ctx.addInitScript(() => { localStorage.setItem('ct.pasajero', JSON.stringify({ nombre: 'Ana Pérez', celular: '3001234567' })); });
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', (e) => errores.push(e.message));
let fallas = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fallas++; };
// Posiciones en pantalla (con lo que mueve el transform de la hoja y el translate de los seguidores).
const pos = () => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : null; };
  return { ubicacion: r('.a-btn-ubicacion'), letrero: r('.leaflet-control-attribution'), hoja: r('.a-hoja'), estado: document.querySelector('.a-hoja').dataset.estado };
});
// Bloques del contenido de la hoja cortados por el pie («Pedir taxi») o por el borde de abajo de la pantalla.
const cortados = () => p.evaluate(() => {
  const h = document.querySelector('.a-hoja');
  const pie = h.querySelector('.a-hoja-pie');
  const tope = pie && pie.offsetHeight ? pie.getBoundingClientRect().top : innerHeight;
  return [...h.querySelector('.a-hoja-contenido').children].filter((x) => x.offsetHeight).map((x) => {
    const r = x.getBoundingClientRect();
    return r.top < tope - 1 && r.bottom > tope + 1 ? `${x.className || x.tagName} (${Math.round(tope - r.top)} de ${Math.round(r.height)} px)` : null;
  }).filter(Boolean);
});
async function arrastrar(dy, { pasos = 20, mirarEn = 10 } = {}) {
  const asa = await p.$eval('.a-hoja-asa', (x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.mouse.move(asa.x, asa.y);
  await p.mouse.down();
  let enMedio = null;
  for (let i = 1; i <= pasos; i++) {
    await p.mouse.move(asa.x, asa.y + (dy * i) / pasos);
    await p.waitForTimeout(16);
    if (i === mirarEn) enMedio = await pos();
  }
  await p.mouse.up();
  await p.waitForTimeout(700);
  return enMedio;
}

await p.goto(`${BASE}taxicun/?e=cootransrural`);
await p.waitForSelector('.a-app[data-vista="inicio"]', { timeout: 30000 });
await p.waitForTimeout(1500);
for (const x of await p.$$('.a-toast .a-toast-cerrar')) await x.click().catch(() => {});
await p.waitForTimeout(500);
const antes = await pos();
const sep = antes.hoja - antes.ubicacion; // del botón al borde de la hoja
console.log('al entrar', JSON.stringify(antes));
await p.screenshot({ path: `${DIR}/q1-inicio.png` });

// Subir: quietos.
const subiendo = await arrastrar(-300);
const arriba = await pos();
await p.screenshot({ path: `${DIR}/q2-arriba.png` });
ok(subiendo.ubicacion === antes.ubicacion && subiendo.letrero === antes.letrero, 'subiendo la hoja (arrastre), el botón y el letrero se quedan quietos');
ok(arriba.estado === 'completa' && arriba.ubicacion === antes.ubicacion && arriba.letrero === antes.letrero, 'con la hoja completa, siguen en su sitio (la hoja los tapa)');
await p.click('.a-hoja-asa');
await p.waitForTimeout(700);
const media = await pos();
ok(media.estado === 'media' && media.ubicacion === antes.ubicacion && media.letrero === antes.letrero, 'el asa la devuelve a media y no se movieron');

// Bajar: pegados al borde.
const bajando = await arrastrar(180, { pasos: 12, mirarEn: 6 });
const abajo = await pos();
console.log('bajando', JSON.stringify(bajando), 'abajo', JSON.stringify(abajo));
await p.screenshot({ path: `${DIR}/q3-abajo.png` });
ok(Math.abs((bajando.hoja - bajando.ubicacion) - sep) <= 2, `bajando (arrastre), el botón baja pegado a la hoja (${bajando.hoja - bajando.ubicacion} px, al entrar ${sep})`);
ok(abajo.estado === 'contraida' && Math.abs((abajo.hoja - abajo.ubicacion) - sep) <= 2 && abajo.letrero > antes.letrero, `con la hoja abajo, el botón y el letrero bajaron con ella (${abajo.hoja - abajo.ubicacion} px)`);
const cortes1 = await cortados();
ok(cortes1.length === 0, `abajo, en el inicio, ningún bloque cortado${cortes1.length ? ` (${cortes1.join(', ')})` : ''}`);
// Volver a media con el asa: el botón sube con ella.
await p.click('.a-hoja-asa');
await p.waitForTimeout(700);
const otraVez = await pos();
ok(otraVez.ubicacion === antes.ubicacion, 'al subirla otra vez a media, el botón vuelve a su sitio');

// «Confirma tu viaje» abajo: ni media tarjeta del valor.
await p.click('[data-buscar]');
await p.waitForSelector('.a-buscador.a-abierto');
await p.fill('[data-q]', 'Tierra Grata');
await p.waitForSelector('.a-buscador .a-fila:has-text("Tierra Grata")');
await p.click('.a-buscador .a-fila:has-text("Tierra Grata")');
await p.waitForSelector('.a-app[data-vista="confirmar"]', { timeout: 15000 });
await p.waitForSelector('[data-pedir]:not([disabled])', { timeout: 20000 });
await p.waitForTimeout(1200);
const conf = await pos();
await arrastrar(260, { pasos: 12, mirarEn: 6 });
const confAbajo = await pos();
await p.screenshot({ path: `${DIR}/q4-confirmar-abajo.png` });
const cortes2 = await cortados();
ok(confAbajo.estado === 'contraida', '«Confirma tu viaje»: la hoja quedó abajo');
ok(cortes2.length === 0, `abajo, en «Confirma tu viaje», ningún bloque cortado (antes, media tarjeta del valor)${cortes2.length ? ` (${cortes2.join(', ')})` : ''}`);
ok(Math.abs((confAbajo.hoja - confAbajo.ubicacion) - (conf.hoja - conf.ubicacion)) <= 2, 'y el botón de «mi ubicación» bajó con la hoja');
ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.join(' | ')}` : ''}`);
await b.close();
console.log(fallas ? `FALLÓ: ${fallas}` : 'PASÓ');
process.exitCode = fallas ? 1 : 0;
