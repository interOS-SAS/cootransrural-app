// El mapa en blanco al abrir la app después de mucho tiempo sin usarla (8-dic-2026, Oscar; diagnóstico: «caja 440×564 →
// 440×0» con la app de 956): con el caché frío la hoja de estilos del diseño llegaba DESPUÉS del JS; Leaflet veía la caja
// «static» y le ponía «position: relative» en línea, y al llegar el CSS la caja quedaba en 0 de alto para siempre.
// Aquí la hoja (pasajero.css y su @import base.css) llega 3 s tarde y se revisa que el mapa quede del alto de la app, sin
// posición en línea, con teselas a la vista (OpenStreetMap simulado).
// Uso: node pruebas/mapa-estilos-tarde.mjs [url_base]
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';

const BASE = (process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://localhost:5241/').replace(/\/?$/, '/');
const EXE = process.env.CHROMIUM || '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
let bien = 0;
let fallas = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (c) bien += 1; else fallas += 1; };
const b = await chromium.launch({ executablePath: EXE });
const errores = [];
for (const [etiqueta, ruta] of [['pasajero', 'taxicun/?e=cootransrural'], ['conductor', 'taxicun/conductor/?e=cootransrural']]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 4.8526, longitude: -74.2606, accuracy: 10 }, permissions: ['geolocation'] });
  await ctx.route(/disenos\/a\/(pasajero|conductor|base)\.css/, async (r) => { await new Promise((ok2) => setTimeout(ok2, 3000)); await r.continue(); });
  await ctx.route(/tile\.openstreetmap\.org|api\.mapbox\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/nominatim|project-osrm/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`[${etiqueta}] ${e.message}`));
  await p.goto(`${BASE}${ruta}`);
  await p.waitForSelector('.a-mapa.leaflet-container', { state: 'attached', timeout: 30000 });
  await p.waitForTimeout(5000);
  const r = await p.evaluate(() => {
    const m = document.querySelector('.a-mapa');
    const app = m.offsetParent;
    return { alto: Math.round(m.getBoundingClientRect().height), app: Math.round(app?.getBoundingClientRect().height || 0), enLinea: m.style.position, pos: getComputedStyle(m).position };
  });
  console.log(`\n— ${etiqueta} con los estilos 3 s tarde`);
  ok(r.alto > 300 && r.alto === r.app, `el mapa mide lo que la app (${r.alto} de ${r.app})`);
  ok(!r.enLinea && r.pos === 'absolute', `sin posición en línea (${r.pos}${r.enLinea ? `, en línea ${r.enLinea}` : ''})`);
  await ctx.close();
}
ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.join(' | ')}` : ''}`);
await b.close();
console.log(`\n${fallas ? 'FALLÓ' : 'PASÓ'}: ${bien} ✔, ${fallas} ✘`);
process.exitCode = fallas ? 1 : 0;
