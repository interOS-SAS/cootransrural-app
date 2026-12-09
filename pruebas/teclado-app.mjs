// El teclado en la app nativa (9-dic-2026, Oscar: «cuando sale el teclado casi todos los contenidos suben y se ve feo»;
// nucleo/plataforma.js, «Teclado en la app nativa»). Con la app nativa (TaxiCun-App en el agente) y el teclado simulado
// (html.con-teclado y --a-teclado, como lo pone plataforma.js):
//  1) Tocar el campo de correo del ingreso del conductor (TaxiCun Facatativá), que ya se ve encima del teclado: NO se mueve nada (ni la pantalla de
//     ingreso ni la página). Antes se llevaba siempre al centro y el encabezado quedaba debajo de la barra de estado.
//  2) Si el teclado tapa el campo (lo visible más bajo): se corre solo la pantalla de ingreso, lo justo para que el campo
//     quede encima del teclado; la página no.
//  3) La página nunca queda corrida.
// Uso: node pruebas/teclado-app.mjs [url_base]   (estático del repositorio: servidor-local.mjs)
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';

const BASE = process.argv[2] || 'http://localhost:5241/';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TaxiCun-App/1.0';
const TECLADO = 336;
const b = await chromium.launch({ executablePath: '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome' });
let bien = 0;
let fallas = 0;
const ok = (c, m) => {
  console.log(`${c ? '✔' : '✘'} ${m}`);
  if (c) bien++;
  else fallas++;
};
const errores = [];
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, locale: 'es-CO' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}taxicun/conductor/?e=taxicun-facatativa`);
  const CAMPO = '.a-ingreso input[type=email]';
  await p.waitForSelector(CAMPO, { timeout: 30000 });
  await p.waitForTimeout(900);
  const estado = () => p.evaluate((s) => {
    const c = document.querySelector('.a-ingreso');
    const r = document.querySelector(s).getBoundingClientRect();
    return { scroll: Math.round(c.scrollTop), pagina: Math.round(scrollY), arriba: Math.round(r.top), abajo: Math.round(r.bottom) };
  }, CAMPO);
  // El teclado abierto, como lo publica plataforma.js.
  await p.evaluate((t) => {
    document.documentElement.style.setProperty('--a-teclado', `${t}px`);
    document.documentElement.classList.add('con-teclado');
  }, TECLADO);
  const antes = await estado();
  console.log('antes', JSON.stringify(antes));
  // 1) Tocar el campo (ya se ve encima del teclado): nada se mueve.
  await p.click(CAMPO);
  await p.waitForTimeout(1000);
  const tocado = await estado();
  console.log('al tocarlo', JSON.stringify(tocado));
  ok(antes.abajo < 844 - TECLADO, `el campo se ve encima del teclado (abajo ${antes.abajo} < ${844 - TECLADO})`);
  ok(tocado.scroll === antes.scroll && tocado.pagina === 0, 'al tocarlo no se corre la pantalla de ingreso ni la página (el encabezado se queda)');
  await p.screenshot({ path: `${process.env.CAPTURAS || '/tmp'}/teclado-1.png` });
  // 2) Con menos espacio visible (el teclado tapa el campo): se corre lo justo y solo la pantalla de ingreso.
  const visible = antes.abajo - 60;
  const corrio = await p.evaluate(async ({ s, visible }) => {
    const P = await import('/nucleo/plataforma.js');
    return P.llevarALaVista(document.querySelector(s), { visible, desde: 0 });
  }, { s: CAMPO, visible });
  await p.waitForTimeout(800);
  const tapado = await estado();
  console.log('tapado', JSON.stringify({ corrio, ...tapado }));
  ok(corrio > 0 && tapado.scroll > antes.scroll, `si el teclado lo tapa, se corre la pantalla de ingreso (${Math.round(corrio)} px)`);
  ok(tapado.abajo <= visible - 14 && tapado.abajo >= visible - 40, `lo justo: el campo queda encima del teclado (abajo ${tapado.abajo}, visible ${visible})`);
  ok(tapado.pagina === 0, 'la página no se corre');
  // 3) Un campo que ya se ve: llevarALaVista no hace nada.
  const nada = await p.evaluate(async (s) => {
    const P = await import('/nucleo/plataforma.js');
    return P.llevarALaVista(document.querySelector(s), { visible: 800, desde: 0 });
  }, CAMPO);
  ok(nada === 0, 'con el campo a la vista, no corre nada');
  await ctx.close();
} catch (e) {
  ok(false, `la prueba se detuvo: ${e.message.split('\n')[0]}`);
} finally {
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
  await b.close();
}
console.log(`\n${fallas ? 'FALLÓ' : 'PASÓ'}: ${bien} ✔, ${fallas} ✘`);
process.exitCode = fallas ? 1 : 0;
