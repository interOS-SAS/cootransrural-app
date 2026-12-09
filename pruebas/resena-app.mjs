// «Califícanos en la tienda» (9-dic-2026, disenos/a/resena-app.js): la regla y el aviso, en el navegador.
//  1) La regla: solo modo real + app nativa + iPhone o Android + 5 estrellas + fuera del modo revisor; «Ahora no»
//     espera 120 días; si fue a la tienda, no se vuelve a pedir.
//  2) El aviso en un iPhone: el título, «Calificar TaxiCun» con el enlace fijo de la App Store (a escribir la reseña),
//     «Ahora no»; y en Android, el de Google Play.
// Uso: node pruebas/resena-app.mjs [url_base]   (estático del repositorio: servidor-local.mjs)
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';

const BASE = process.argv[2] || 'http://localhost:5241/';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const b = await chromium.launch({ executablePath: '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome' });
let bien = 0;
let fallas = 0;
const ok = (c, m) => {
  console.log(`${c ? '✔' : '✘'} ${m}`);
  if (c) bien++;
  else fallas++;
};
const errores = [];

async function pagina(ua) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: ua, locale: 'es-CO' });
  await ctx.addInitScript(() => { localStorage.setItem('ct.pasajero', JSON.stringify({ nombre: 'Ana Pérez', celular: '3001234567' })); });
  // Las tiendas no se abren de verdad en la prueba.
  await ctx.route(/^https:\/\/(apps\.apple\.com|play\.google\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>tienda</p>' }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(`${BASE}taxicun/?e=cootransrural`);
  await p.waitForSelector('.a-app[data-vista="inicio"]', { timeout: 30000 });
  await p.waitForTimeout(800);
  for (const x of await p.$$('.a-toast .a-toast-cerrar')) await x.click().catch(() => {});
  return { ctx, p };
}
const modulo = `${BASE}disenos/a/resena-app.js`;
const DIA = 864e5;

try {
  console.log('— 1) La regla y el aviso en un iPhone');
  const { ctx, p } = await pagina(IPHONE);
  const regla = await p.evaluate(async (m) => {
    const R = await import(m);
    localStorage.removeItem(R.CLAVE_RESENA);
    const base = { real: true, nativa: true, plataforma: 'ios' };
    return {
      plataforma: R.plataformaTienda(),
      cinco: R.tocaPedirResena({ estrellas: 5, ...base }),
      cuatro: R.tocaPedirResena({ estrellas: 4, ...base }),
      revisor: R.tocaPedirResena({ estrellas: 5, ...base, revision: true }),
      web: R.tocaPedirResena({ estrellas: 5, ...base, nativa: false }),
      demo: R.tocaPedirResena({ estrellas: 5, ...base, real: false }),
      computador: R.tocaPedirResena({ estrellas: 5, ...base, plataforma: null }),
      raro: R.tocaPedirResena({ estrellas: 5, ...base, plataforma: 'constructor' }),
      enLaDemo: R.tocaPedirResena({ estrellas: 5 }),
    };
  }, modulo);
  ok(regla.plataforma === 'ios', `reconoce el iPhone (${regla.plataforma})`);
  ok(regla.cinco === true, 'con 5 estrellas en la app nativa (modo real): sí');
  ok(!regla.cuatro && !regla.revisor && !regla.web && !regla.demo && !regla.computador && !regla.raro, 'con 4 estrellas, el revisor, la web, la demo, un computador o una plataforma rara: no');
  ok(regla.enLaDemo === false, 'en la demo de la web (sin dar nada): no');
  // El aviso.
  const resultado = p.evaluate(async (m) => (await import(m)).pedirResenaTienda(document.querySelector('.a-app')), modulo);
  await p.waitForSelector('.a-modal-resena.a-abierto [data-resena-tienda]', { timeout: 5000 });
  const aviso = await p.evaluate(() => {
    const c = document.querySelector('.a-modal-resena');
    const a = c.querySelector('[data-resena-tienda]');
    return { titulo: c.querySelector('h2').textContent, texto: c.querySelector('.a-modal-texto').textContent, href: a.getAttribute('href'), target: a.target, botones: [...c.querySelectorAll('.a-modal-acciones > *')].map((x) => x.textContent.trim()) };
  });
  ok(aviso.titulo === '¿Te gustó viajar con TaxiCun?' && /la App Store/.test(aviso.texto), `título y texto con la App Store («${aviso.texto}»)`);
  ok(aviso.href === 'https://apps.apple.com/app/id6818391242?action=write-review' && aviso.target === '_blank', `«Calificar TaxiCun» va a escribir la reseña en la App Store (${aviso.href})`);
  ok(aviso.botones.join(' | ') === 'Calificar TaxiCun | Ahora no', `primero «Calificar TaxiCun», después «Ahora no» (${aviso.botones.join(' | ')})`);
  await p.screenshot({ path: `${process.env.CAPTURAS || '/tmp'}/resena-iphone.png` });
  await p.click('.a-modal-resena .a-modal-acciones .a-btn-texto');
  ok(await resultado === 'luego', '«Ahora no» cierra el aviso');
  const despues = await p.evaluate(async (m) => {
    const R = await import(m);
    const base = { estrellas: 5, real: true, nativa: true, plataforma: 'ios' };
    return { manana: R.tocaPedirResena({ ...base, ahora: Date.now() + 864e5 }), en121: R.tocaPedirResena({ ...base, ahora: Date.now() + 121 * 864e5 }) };
  }, modulo);
  ok(despues.manana === false && despues.en121 === true, '«Ahora no»: no se vuelve a pedir en 120 días; después sí');
  // «Calificar TaxiCun»: no se vuelve a pedir.
  const r2 = p.evaluate(async (m) => (await import(m)).pedirResenaTienda(document.querySelector('.a-app')), modulo);
  await p.waitForSelector('.a-modal-resena.a-abierto [data-resena-tienda]', { timeout: 5000 });
  const nueva = ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await p.click('.a-modal-resena [data-resena-tienda]');
  ok(await r2 === 'tienda', '«Calificar TaxiCun» cierra el aviso');
  const tienda = await nueva;
  ok(Boolean(tienda) && /apps\.apple\.com\/app\/id6818391242/.test(tienda.url()), `abre la ficha de la App Store (${tienda?.url() || 'nada'})`);
  const ya = await p.evaluate(async (m) => (await import(m)).tocaPedirResena({ estrellas: 5, real: true, nativa: true, plataforma: 'ios', ahora: Date.now() + 400 * 864e5 }), modulo);
  ok(ya === false, 'si ya fue a calificar, no se vuelve a pedir (ni en un año)');
  await ctx.close();

  console.log('\n— 2) En Android');
  const a = await pagina(ANDROID);
  const r3 = a.p.evaluate(async (m) => {
    const R = await import(m);
    localStorage.removeItem(R.CLAVE_RESENA);
    return R.pedirResenaTienda(document.querySelector('.a-app'));
  }, modulo);
  await a.p.waitForSelector('.a-modal-resena.a-abierto [data-resena-tienda]', { timeout: 5000 });
  const and = await a.p.evaluate(() => ({ texto: document.querySelector('.a-modal-resena .a-modal-texto').textContent, href: document.querySelector('.a-modal-resena [data-resena-tienda]').getAttribute('href') }));
  ok(/Google Play/.test(and.texto) && and.href === 'https://play.google.com/store/apps/details?id=com.taxicun.app', `en Android: Google Play (${and.href})`);
  await a.p.screenshot({ path: `${process.env.CAPTURAS || '/tmp'}/resena-android.png` });
  await a.p.click('.a-modal-resena .a-modal-acciones .a-btn-texto');
  ok(await r3 === 'luego', '«Ahora no» en Android');
  await a.ctx.close();
} catch (e) {
  ok(false, `la prueba se detuvo: ${e.message.split('\n')[0]}`);
} finally {
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.slice(0, 3).join(' | ')}` : ''}`);
  await b.close();
}
console.log(`\n${fallas ? 'FALLÓ' : 'PASÓ'}: ${bien} ✔, ${fallas} ✘`);
process.exitCode = fallas ? 1 : 0;
