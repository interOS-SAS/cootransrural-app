// TaxiCun abierto (8-dic-2026; servidor 0.21.0, docs/CONTRATO.md §21) en la app, modo real, con el servidor simulado aquí
// (page.route y routeWebSocket, como lejos-app.mjs):
//  1) Conductor en Facatativá (ningún municipio atiende todavía): la app escoge «TaxiCun Facatativá» por el GPS, «Tu taxi»
//     pide la empresa afiliadora y los términos (con su enlace), no muestra el aviso «lejos», el PUT lleva afiliadora y
//     terminos, y sigue a «Tus documentos»: seis, la técnico-mecánica «si aplica»; subir una foto la achica (JPEG, lado
//     mayor ≤ 1600) y la marca lista; «Listo» con faltantes avisa y va a «Tu registro está en revisión», que dice cuáles
//     faltan y tiene «Mis documentos» y WhatsApp.
//  2) Pasajero cuando ningún municipio atiende: «TaxiCun está llegando a tu municipio» con el enlace para taxistas.
//  3) Pasajero en El Rosal cuando TaxiCun El Rosal atiende: abre «TaxiCun El Rosal» (sin franja de propuesta) y la lista
//     de municipios no trae los 115 «Pronto».
//  4) Pasajero en Facatativá cuando solo El Rosal atiende: NO le abre El Rosal (ni por el atajo «una sola» ni por su radio
//     de 12 km, que alcanza el centro de Facatativá): «TaxiCun aún no llega a Facatativá», El Rosal con su distancia y el
//     enlace para taxistas.
// Uso: node pruebas/abierto-app.mjs [url_base] --foto=<un JPEG grande>   (estático del repositorio: servidor-local.mjs)
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const BASE = (process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://localhost:5231/').replace(/\/?$/, '/');
const FOTO = (process.argv.find((a) => a.startsWith('--foto=')) || '').slice(7);
const EXE = process.env.CHROMIUM || '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const DIR = (process.env.CAPTURAS || '/tmp/cootrans/abierto/capturas').replace(/\/?$/, '/');
mkdirSync(DIR, { recursive: true });
const INDICE = JSON.parse(readFileSync(new URL('../empresas/indice.json', import.meta.url), 'utf8')).cooperativas;
const TERMINOS = 'conductor-0.1-borrador';
const FACA = { latitude: 4.809728 + 0.001, longitude: -74.354184, accuracy: 15 };
const ROSAL = { latitude: 4.85257 + 0.002, longitude: -74.26059, accuracy: 15 };
const CODIGO = '123456';

let bien = 0;
let fallas = 0;
const ok = (c, msj) => {
  console.log(`${c ? '✔' : '✘'} ${msj}`);
  if (c) bien += 1;
  else fallas += 1;
};
const intento = async (pr) => {
  try {
    await pr;
    return true;
  } catch {
    return false;
  }
};

/* ---------------- servidor simulado ---------------- */
const srv = { n: 0, sesiones: new Map(), usuarios: new Map(), peticiones: [], reales: [] };
// El índice servido: las abiertas «pronto» salvo las de srv.reales (atienden).
const indiceServido = () => ({
  cooperativas: INDICE.filter((c) => c.abierta).map((c) => (srv.reales.includes(c.id) ? { id: c.id, real: true } : { id: c.id, real: false, pronto: true })),
});
const usuario = (correo) => {
  srv.usuarios.set(correo, { nombre: 'Luis Alberto Rodríguez', celular: '3109876543', conductor: null, documentos: new Map() });
  return correo;
};
const yoDe = (correo) => {
  const u = srv.usuarios.get(correo);
  const conductor = u.conductor ? { ...u.conductor, abierto: u.conductor.afiliadora ? { afiliadora: u.conductor.afiliadora, terminos: u.conductor.terminos, documentos: [...u.documentos.keys()].sort() } : undefined } : null;
  return { usuario: { id: `u-${correo}`, correo, nombre: u.nombre, celular: u.celular }, conductor };
};
const estadoDocs = (u) => ({ empresa: u.conductor?.empresa, terminos: TERMINOS, requeridos: ['cedula', 'licencia', 'tarjeta_operacion', 'soat', 'tecnomecanica', 'taxi'], documentos: [...u.documentos].map(([tipo, d]) => ({ tipo, subido: d.subido })), afiliadora: u.conductor?.afiliadora || null, terminosAceptados: u.conductor?.terminos || null });

async function atenderApi(route) {
  const req = route.request();
  const url = new URL(req.url());
  const ruta = url.pathname.replace(/^\/api\//, '');
  const metodo = req.method();
  let cuerpo = null;
  try { cuerpo = req.postDataJSON(); } catch { cuerpo = null; }
  const token = (req.headers().authorization || '').replace(/^Bearer\s+/, '');
  const correo = srv.sesiones.get(token) || null;
  srv.peticiones.push({ metodo, ruta, cuerpo, correo });
  const responder = (estado, datos) => route.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(datos) });
  if (metodo === 'GET' && ruta === 'empresas/indice') return responder(200, indiceServido());
  if (metodo === 'POST' && ruta === 'auth/codigo') return responder(200, { ok: true });
  if (metodo === 'POST' && ruta === 'auth/entrar') {
    const c = String(cuerpo?.correo || '').toLowerCase();
    if (cuerpo?.codigo !== CODIGO || !srv.usuarios.has(c)) return responder(400, { error: 'codigo_invalido' });
    const t = `t${++srv.n}`;
    srv.sesiones.set(t, c);
    return responder(200, { token: t, ...yoDe(c) });
  }
  if (metodo === 'POST' && ruta === 'cercania') return responder(200, { lejos: false, km: null, umbralKm: 30, exento: false, cooperativa: null });
  if (!correo) return responder(401, { error: 'sin_sesion' });
  const u = srv.usuarios.get(correo);
  if (metodo === 'GET' && ruta === 'yo') return responder(200, yoDe(correo));
  if (metodo === 'PATCH' && ruta === 'yo') return responder(200, yoDe(correo));
  if (metodo === 'PUT' && ruta === 'conductor') {
    if (/^taxicun-/.test(cuerpo.empresa)) {
      if (!cuerpo.afiliadora) return responder(400, { error: 'falta_afiliadora' });
      if (cuerpo.terminos !== TERMINOS) return responder(400, { error: 'terminos_pendientes' });
    }
    u.conductor = { estado: 'pendiente', empresa: cuerpo.empresa, movil: cuerpo.movil, placa: cuerpo.placa, vehiculo: cuerpo.vehiculo, color: cuerpo.color, afiliadora: cuerpo.afiliadora, terminos: cuerpo.terminos };
    return responder(200, yoDe(correo));
  }
  if (ruta === 'conductor/documentos' && metodo === 'GET') return responder(200, estadoDocs(u));
  const doc = ruta.match(/^conductor\/documentos\/([a-z_]+)$/);
  if (doc && metodo === 'PUT') {
    u.documentos.set(doc[1], { subido: new Date().toISOString(), imagen: cuerpo.imagen });
    return responder(200, estadoDocs(u));
  }
  if (doc && metodo === 'DELETE') {
    u.documentos.delete(doc[1]);
    return responder(200, estadoDocs(u));
  }
  if (ruta === 'yo/dispositivo') return responder(200, { ok: true });
  if (metodo === 'GET' && ruta === 'avisos') return responder(200, { avisos: [] });
  if (metodo === 'GET' && ruta === 'yo/avisos') return responder(200, { bajas: [] });
  return responder(404, { error: 'no_existe' });
}
const enviar = (ws, tipo, datos) => {
  try { ws.send(JSON.stringify({ uid: `m${++srv.n}`, tipo, de: 'servidor', ts: Date.now(), datos })); } catch { /* cerrado */ }
};
function atenderBus(ws) {
  ws.onMessage((texto) => {
    let m;
    try { m = JSON.parse(String(texto)); } catch { return; }
    if (m.tipo !== 'hola') return;
    const correo = srv.sesiones.get(m.datos?.token);
    if (!correo) return ws.close({ code: 4401, reason: 'sin_sesion' });
    const u = srv.usuarios.get(correo);
    if (m.datos.rol === 'conductor') return ws.close({ code: 4403, reason: 'conductor_no_aprobado' });
    enviar(ws, 'bienvenida', { rol: 'pasajero', empresa: m.datos.empresa, nombre: u.nombre, pasajeroId: `p_${correo}` });
    enviar(ws, 'viaje_actual', null);
  });
}

const b = await chromium.launch({ executablePath: EXE });
const errores = [];
async function contexto(nombre, geo) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-CO', timezoneId: 'America/Bogota', geolocation: geo, permissions: ['geolocation'] });
  await ctx.route(`${BASE}api/**`, atenderApi);
  await ctx.routeWebSocket(/\/api\/bus$/, atenderBus);
  await ctx.route(/^https:\/\/(nominatim|router\.project-osrm|[a-c]?\.?tile\.openstreetmap|api\.mapbox|tile\.openstreetmap)/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`[${nombre}] ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errores.push(`[${nombre}] consola: ${m.text()}`); });
  return { ctx, p };
}
const foto = (p, n) => p.screenshot({ path: `${DIR}${n}.png` }).catch(() => {});
const texto = (p, sel) => p.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);

async function conductorEnFacatativa() {
  console.log('\n— 1) Conductor en Facatativá: registro con empresa afiliadora, términos y documentos');
  srv.reales = [];
  const correo = usuario('luis.faca@correo.test');
  const { ctx, p } = await contexto('conductor', FACA);
  await p.goto(`${BASE}taxicun/conductor/?real=1`);
  await p.waitForSelector('.a-ingreso-real input[name=correo]', { timeout: 30000 });
  ok(await p.evaluate(() => window.CT_EMPRESA === 'taxicun-facatativa'), `el GPS escoge TaxiCun Facatativá (${await p.evaluate(() => window.CT_EMPRESA)})`);
  await p.fill('.a-ingreso-real input[name=correo]', correo);
  await p.click('.a-ingreso-real [type=submit]');
  await p.waitForSelector('.a-ingreso-real .a-casillas-6 input', { timeout: 15000 });
  await p.waitForTimeout(300);
  await p.click('.a-ingreso-real .a-casillas-6 input >> nth=0');
  await p.keyboard.type(CODIGO, { delay: 30 });
  ok(await intento(p.waitForSelector('.a-ingreso-real input[name=afiliadora]', { timeout: 15000 })), '«Tu taxi» pide la empresa afiliadora');
  ok(Boolean(await p.$('.a-check-terminos input[name=terminos]')), 'y la casilla de los términos');
  const enlace = await p.getAttribute('.a-check-terminos a', 'href');
  ok(/\/terminos-conductores\/$/.test(enlace || ''), `con el enlace a los términos (${enlace})`);
  await p.fill('.a-ingreso-real input[name=movil]', '45');
  await p.fill('.a-ingreso-real input[name=placa]', 'WFK123');
  await p.click('.a-ingreso-real [type=submit]');
  ok(/empresa a la que está afiliado/.test(await texto(p, '.a-ingreso-real [data-error]')), 'sin empresa afiliadora: lo pide');
  await p.fill('.a-ingreso-real input[name=afiliadora]', 'Transportes Faca');
  await p.click('.a-ingreso-real [type=submit]');
  ok(/acepta los términos/.test(await texto(p, '.a-ingreso-real [data-error]')), 'sin los términos: los pide');
  await p.click('.a-check-terminos');
  await foto(p, '1-tu-taxi');
  await p.click('.a-ingreso-real [type=submit]');
  ok(await intento(p.waitForSelector('.a-docs [data-doc="cedula"]', { timeout: 15000 })), 'sigue a «Tus documentos»');
  ok(!(await p.$('[data-lejos="conductor"]')), 'sin el aviso «lejos»');
  const put = srv.peticiones.find((x) => x.metodo === 'PUT' && x.ruta === 'conductor');
  ok(put?.cuerpo?.empresa === 'taxicun-facatativa' && put.cuerpo.afiliadora === 'Transportes Faca' && put.cuerpo.terminos === TERMINOS, `el registro lleva empresa, afiliadora y términos (${JSON.stringify(put?.cuerpo)})`);
  const items = await p.$$eval('.a-docs [data-doc]', (ns) => ns.map((n) => n.dataset.doc));
  ok(items.join(',') === 'cedula,licencia,tarjeta_operacion,soat,tecnomecanica,taxi', `seis documentos (${items.join(', ')})`);
  ok(/si aplica/.test(await texto(p, '.a-docs [data-doc="tecnomecanica"]')), 'la técnico-mecánica «si aplica»');
  await foto(p, '1-documentos');
  if (FOTO) {
    await p.setInputFiles('.a-docs [data-doc="licencia"] input[data-doc-archivo] >> nth=1', FOTO);
    ok(await intento(p.waitForSelector('.a-docs [data-doc="licencia"].a-doc-listo', { timeout: 15000 })), 'subir la licencia la marca lista');
    const subida = srv.usuarios.get(correo).documentos.get('licencia')?.imagen || '';
    const medidas = await p.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, subida);
    ok(subida.startsWith('/9j/') && Math.max(...medidas) <= 1600, `va en JPEG y achicada (${medidas.join('×')})`);
    await foto(p, '1-licencia-lista');
  } else ok(false, 'falta --foto=<un JPEG> para probar la subida');
  await p.click('.a-docs [data-listo]');
  ok(await intento(p.waitForSelector('.a-revision', { timeout: 10000 })), '«Listo» va a «Tu registro está en revisión»');
  const rev = await texto(p, '.a-revision');
  ok(/faltan 4 documentos/i.test(rev) && /Cédula/.test(rev), `dice cuáles faltan (${rev.slice(0, 160)})`);
  ok(Boolean(await p.$('.a-revision [data-documentos]')), 'con «Mis documentos»');
  ok(Boolean(await p.$('.a-revision a[href^="https://wa.me/573334019908"]')), 'y «Escribir a TaxiCun por WhatsApp»');
  await foto(p, '1-revision');
  await ctx.close();
}

async function pasajeroSinTaxis() {
  console.log('\n— 2) Pasajero cuando ningún municipio atiende');
  srv.reales = [];
  const { ctx, p } = await contexto('pasajero-sin', FACA);
  await p.goto(`${BASE}taxicun/?real=1`);
  ok(await intento(p.waitForFunction(() => /TaxiCun está llegando a tu municipio/.test(document.querySelector('#elegir')?.innerText || ''), null, { timeout: 20000 })), '«TaxiCun está llegando a tu municipio»');
  ok(/\/taxicun\/conductor\/$/.test(await p.getAttribute('#elegir a.tc-boton', 'href') || ''), 'con el enlace para que los taxistas se registren');
  await foto(p, '2-sin-taxis');
  await ctx.close();
}

async function pasajeroEnElRosal() {
  console.log('\n— 3) Pasajero en El Rosal cuando TaxiCun El Rosal atiende');
  srv.reales = ['taxicun-el-rosal'];
  const correo = usuario('ana.rosal@correo.test');
  const { ctx, p } = await contexto('pasajero-rosal', ROSAL);
  await p.goto(`${BASE}taxicun/?real=1`);
  await p.waitForSelector('.a-bienvenida [data-saltar], .a-app', { timeout: 30000 });
  ok(await p.evaluate(() => window.CT_EMPRESA === 'taxicun-el-rosal'), 'abre TaxiCun El Rosal');
  ok(!(await p.$('.franja-propuesta, [data-franja-propuesta]')), 'sin franja de propuesta');
  await foto(p, '3-rosal');
  // Con dos municipios atendiendo, «Cambiar de municipio» muestra esos dos (no los 114 «Pronto»).
  srv.reales = ['taxicun-el-rosal', 'taxicun-facatativa'];
  await p.goto(`${BASE}taxicun/?real=1&elegir=1`);
  await p.waitForSelector('#elegir li', { timeout: 20000 });
  const filas = await p.$$eval('#elegir li', (ns) => ns.map((n) => n.innerText.replace(/\s+/g, ' ').trim()));
  ok(filas.length === 2 && filas.every((f) => !/Pronto/.test(f)), `la lista trae solo los municipios que atienden (${filas.join(' | ')})`);
  await foto(p, '3-lista');
  void correo;
  await ctx.close();
}

async function pasajeroLejos() {
  console.log('\n— 4) Pasajero en Facatativá cuando solo TaxiCun El Rosal atiende');
  srv.reales = ['taxicun-el-rosal'];
  const { ctx, p } = await contexto('pasajero-lejos', FACA);
  await p.goto(`${BASE}taxicun/?real=1`);
  ok(await intento(p.waitForFunction(() => /TaxiCun aún no llega a Facatativá/.test(document.querySelector('#elegir')?.innerText || ''), null, { timeout: 20000 })), '«TaxiCun aún no llega a Facatativá» (no abre El Rosal)');
  ok(!(await p.evaluate(() => window.CT_EMPRESA)), 'no abrió ninguna empresa');
  const filas = await p.$$eval('#elegir li', (ns) => ns.map((n) => n.innerText.replace(/\s+/g, ' ').trim()));
  ok(filas.length === 1 && /El Rosal/.test(filas[0]) && /a \d+ km/.test(filas[0]), `la lista trae El Rosal con su distancia (${filas.join(' | ')})`);
  ok(/\/taxicun\/conductor\/$/.test(await p.getAttribute('#elegir a[data-taxistas]', 'href') || ''), 'con el enlace para taxistas');
  await foto(p, '4-lejos');
  await ctx.close();
}

try {
  await conductorEnFacatativa();
  await pasajeroSinTaxis();
  await pasajeroEnElRosal();
  await pasajeroLejos();
} catch (e) {
  ok(false, `la prueba se detuvo: ${e.message.split('\n')[0]}`);
} finally {
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.slice(0, 4).join(' | ')}` : ''}`);
  await b.close();
}
console.log(`\n${fallas ? 'FALLÓ' : 'PASÓ'}: ${bien} ✔, ${fallas} ✘`);
process.exitCode = fallas ? 1 : 0;
