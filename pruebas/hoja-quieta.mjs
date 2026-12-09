// Uso: node pruebas/hoja-quieta.mjs [url_base] [carpeta de capturas]   (estático del repositorio: servidor-local.mjs)
// 9-dic-2026: el botón de «mi ubicación» y el letrero del mapa no se mueven cuando la persona arrastra o toca la hoja.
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
const pos = () => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return Math.round(x.top); };
  const h = document.querySelector('.a-hoja').getBoundingClientRect();
  return { ubicacion: r('.a-btn-ubicacion'), letrero: r('.leaflet-control-attribution'), hoja: Math.round(h.top + (parseFloat(getComputedStyle(document.querySelector('.a-hoja')).transform.split(',')[5]) || 0)), estado: document.querySelector('.a-hoja').dataset.estado };
});
await p.goto(`${BASE}taxicun/?e=cootransrural`);
await p.waitForSelector('.a-app[data-vista="inicio"]', { timeout: 30000 });
await p.waitForTimeout(1500);
for (const s of ['.a-toast .a-toast-cerrar']) for (const x of await p.$$(s)) await x.click().catch(() => {});
await p.waitForTimeout(500);
const antes = await pos();
console.log('al entrar', JSON.stringify(antes));
await p.screenshot({ path: `${DIR}/q1-inicio.png` });
// Arrastrar la hoja hacia arriba despacio, mirando en la mitad del arrastre.
const asa = await p.$eval('.a-hoja-asa', (x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.move(asa.x, asa.y);
await p.mouse.down();
let enMedio = null;
for (let i = 1; i <= 20; i++) {
  await p.mouse.move(asa.x, asa.y - i * 15);
  await p.waitForTimeout(16);
  if (i === 10) enMedio = await pos();
}
await p.mouse.up();
await p.waitForTimeout(700);
const arriba = await pos();
console.log('en medio del arrastre', JSON.stringify(enMedio));
console.log('arriba', JSON.stringify(arriba));
await p.screenshot({ path: `${DIR}/q2-arriba.png` });
ok(enMedio.ubicacion === antes.ubicacion && enMedio.letrero === antes.letrero, 'durante el arrastre, el botón y el letrero no se mueven');
ok(arriba.estado === 'completa' && arriba.ubicacion === antes.ubicacion && arriba.letrero === antes.letrero, 'con la hoja completa, siguen en su sitio (la hoja los tapa)');
// Tocar el asa: vuelve a media.
await p.click('.a-hoja-asa');
await p.waitForTimeout(700);
const media = await pos();
console.log('asa → media', JSON.stringify(media));
ok(media.ubicacion === antes.ubicacion && media.letrero === antes.letrero, 'al tocar el asa, tampoco se mueven');
// Arrastrar hacia abajo (contraída).
const asa2 = await p.$eval('.a-hoja-asa', (x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.move(asa2.x, asa2.y);
await p.mouse.down();
for (let i = 1; i <= 12; i++) {
  await p.mouse.move(asa2.x, asa2.y + i * 15);
  await p.waitForTimeout(16);
}
await p.mouse.up();
await p.waitForTimeout(700);
const abajo = await pos();
console.log('abajo', JSON.stringify(abajo));
await p.screenshot({ path: `${DIR}/q3-abajo.png` });
ok(abajo.ubicacion === antes.ubicacion && abajo.letrero === antes.letrero, 'con la hoja abajo, siguen en su sitio');
// Cambiar de vista (la app cambia la hoja): «¿A dónde vas?» y volver.
await p.click('.a-hoja-asa');
await p.waitForTimeout(600);
ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.join(' | ')}` : ''}`);
await b.close();
console.log(fallas ? `FALLÓ: ${fallas}` : 'PASÓ');
process.exitCode = fallas ? 1 : 0;
