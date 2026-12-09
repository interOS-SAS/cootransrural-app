// «Negocios» en la app TaxiCun del pasajero (diseño A, modo real ?real=1) con el servidor de TaxiCun simulado aquí mismo
// (page.route y routeWebSocket, como abierto-app.mjs) según el contrato del servidor 0.22.0 (docs/CONTRATO.md §22):
// GET /api/negocios/municipios, GET /api/negocios?municipio=<id>, GET /api/negocios/:id/foto (públicas) y
// GET|POST /api/mis-negocios, PUT|DELETE /api/mis-negocios/:id, PUT|GET /api/mis-negocios/:id/foto (con la sesión).
//
//  1) Pasajera en Facatativá (TaxiCun Facatativá atiende): el chip «Negocios» sale en el inicio; «Negocios de Facatativá»
//     con los chips por categoría (solo las que tienen negocios) y las tarjetas (foto del mismo origen, categoría,
//     distancia, «A domicilio»); los negocios dañados no salen; el filtro por categoría.
//  2) Ficha: los enlaces EXACTOS de WhatsApp (https://wa.me/57…?text=Hola, te encontré en TaxiCun) y de llamada
//     (tel:+57…), sin WhatsApp si no lo tiene; un nombre con <img src=x onerror=…> sale como texto; «Llévame» llega a
//     «Confirma tu viaje» con ese destino.
//  3) Registro: las validaciones (nombre, signos, categoría, dirección, contacto, WhatsApp, términos), el enlace a los
//     términos, «Usar mi ubicación actual», el cuerpo EXACTO del POST y la foto achicada (PUT, JPEG ≤ 1200 px);
//     «Tu negocio está en revisión».
//  4) Mis negocios: En revisión / Publicado / No publicado con el motivo, el máximo (3), la foto del dueño sin publicar
//     (blob:), editar con 409 (recarga y avisa; el segundo PUT lleva la versión nueva y el punto movido), cambiar la foto
//     (vuelve a revisión), borrar con confirmación y Retirado con su motivo (sin Editar).
//  5) A 360 px: lista, ficha, formulario y Mis negocios sin desbordes (capturas a 390 y 360 px).
//  6) Servidor anterior (404): sin chip. 7) Modo revisor: ni chip ni consulta. 8) La demo (sin ?real=1): ni chip ni consulta.
// 11) Negocios en la portada sin taxis (9-dic-2026): pasajero en Facatativá cuando solo El Rosal atiende: «TaxiCun aún no
//     llega a Facatativá» con «Negocios de Facatativá»; la lista sin sesión (sin montar la app), la ficha con WhatsApp y
//     SIN «Llévame»; «Registra tu negocio» pide entrar con el correo (código de 6 dígitos) y abre el formulario; al cerrar,
//     escoger El Rosal en la lista abre la app de El Rosal (se recarga con esa empresa). Un negocio de El Rosal (que SÍ
//     atiende), visto desde la portada: la ficha dice que ahí sí hay taxis y ofrece «Pedir taxi en El Rosal», que abre esa app.
// 10) Negocios en el mapa (9-dic-2026): los publicados salen como pines a zoom 16 (con su nombre como atributo, el HTML
//     raro como texto), se esconden al alejar el mapa y vuelven al acercarlo; tocar uno abre su ficha y «Llévame» llega a
//     «Confirma tu viaje»; en «Confirma tu viaje» (y en un viaje) ya no están.
//  9) Arreglos de la revisión adversarial (9-dic): guardar sin cambios («No había cambios», publicado y no publicado);
//     el municipio del registro sigue al pin y pregunta si el pin quedó lejos; accesibilidad (nombres de los campos sin
//     el contador ni la nota, +57 escondido, anillo de foco en «Tomar foto»); números pegados con formato; largos en
//     caracteres e invisibles como el servidor; el registro lento (16,5 s) no se rinde; el registro que sí llegó sin
//     respuesta no se duplica (la llave «solicitud»); el máximo (3) se avisa al abrir; 404 municipio_desconocido; la misma
//     foto otra vez; «Usar mi ubicación actual» con el mapa animando. Retirado: ni Editar ni Borrar (409 negocio_retirado).
//  6b) Servidor anterior con un 404 lento (4 s): el chip nunca se alcanza a ver. 5) también: el modal «¿Borrar…?» con un
//     nombre de 80 letras no se desborda a 360 px.
//
// Uso: node pruebas/negocios-app.mjs [url_base] [--foto=<un JPEG grande>]   (estático del repositorio, p. ej.
//      node pruebas/servidor-local.mjs --puerto=5261). Capturas en $CAPTURAS.
import { chromium } from '/tmp/cootrans/npm/node_modules/playwright-core/index.mjs';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';

const BASE = (process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://localhost:5261/').replace(/\/?$/, '/');
const FOTO_ARG = (process.argv.find((a) => a.startsWith('--foto=')) || '').slice(7);
const FOTO = FOTO_ARG || ['/root/proyectos/_trabajo-taxicun/negocios/borradores/documento-prueba.jpg'].find((f) => existsSync(f)) || '';
const EXE = process.env.CHROMIUM || '/root/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';
const DIR = (process.env.CAPTURAS || '/tmp/cootrans/negocios/capturas').replace(/\/?$/, '/');
mkdirSync(DIR, { recursive: true });
const INDICE = JSON.parse(readFileSync(new URL('../empresas/indice.json', import.meta.url), 'utf8')).cooperativas;
const FICHA = JSON.parse(readFileSync(new URL('../empresas/taxicun-facatativa/ficha.json', import.meta.url), 'utf8'));
const CENTRO = FICHA.CENTRO;
const FACA = { latitude: CENTRO.lat + 0.001, longitude: CENTRO.lng, accuracy: 12 };
const CODIGO = '123456';
const TERMINOS = 'negocios-0.1-borrador';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const IMAGEN = FOTO ? { tipo: 'image/jpeg', datos: readFileSync(FOTO) } : { tipo: 'image/png', datos: PNG };
const XSS = '<img src=x onerror="window.__xss=1">Tienda & "Cía"';
const WA_TEXTO = 'Hola%2C%20te%20encontr%C3%A9%20en%20TaxiCun';

let bien = 0;
let fallas = 0;
const ok = (c, m) => {
  console.log(`${c ? '✔' : '✘'} ${m}`);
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
const hex16 = () => randomBytes(8).toString('hex');

/* ---------------- Los negocios (lo que tendría la base) ---------------- */
const ahora = () => new Date().toISOString();
const negocio = (extra) => ({
  id: randomUUID(), municipio: 'taxicun-facatativa', descripcion: null, horario: null, whatsapp: null, telefono: null, domicilio: false, foto: null,
  estado: 'publicado', motivo: null, version: 1, creado: ahora(), actualizado: ahora(), dueno: 'otro@correo.test', ...extra,
});
const PANADERIA = negocio({
  nombre: 'Panadería La Espiga', categoria: 'comida', descripcion: 'Pan caliente todo el día.\nAlmojábanas los domingos.', direccion: 'Calle 6 # 3-21',
  lat: CENTRO.lat + 0.0012, lng: CENTRO.lng + 0.0004, whatsapp: '3101234567', telefono: '6018421234', horario: 'Lunes a sábado, 6 a. m. a 8 p. m.',
  domicilio: true, foto: hex16(),
});
const DROGUERIA = negocio({ nombre: 'Droguería San Rafael', categoria: 'drogueria', direccion: 'Carrera 3 # 5-10, Facatativá', lat: CENTRO.lat + 0.004, lng: CENTRO.lng - 0.002, telefono: '3209876543' });
const MALO = negocio({
  nombre: XSS, categoria: 'tienda', descripcion: '<script>window.__xss=2</script>Granos y abarrotes', direccion: '<b onclick="window.__xss=3">Calle 1</b>',
  horario: '<img src=y onerror="window.__xss=4">8 a 5', lat: CENTRO.lat + 0.008, lng: CENTRO.lng + 0.003, whatsapp: '3001112233', foto: hex16(),
});
const FERRETERIA = negocio({ nombre: 'Ferretería El Tornillo', categoria: 'ferreteria', direccion: 'Avenida 15 # 2-40', lat: CENTRO.lat - 0.02, lng: CENTRO.lng + 0.01, whatsapp: '3157654321', domicilio: true });
// Lo que no debe salir: un id que no es uuid, un punto raro y un negocio sin publicar.
const ROTOS = [
  { ...negocio({ nombre: 'Id raro', categoria: 'otro', direccion: 'x', lat: CENTRO.lat, lng: CENTRO.lng, whatsapp: '3000000000' }), id: '../yo' },
  negocio({ nombre: 'Punto raro', categoria: 'otro', direccion: 'x', lat: 'a', lng: CENTRO.lng, whatsapp: '3000000000' }),
];
// 80 letras sin espacios (el máximo): el modal «¿Borrar…?» a 360 px no se puede desbordar.
const LARGO = negocio({ nombre: 'Ferreteria'.repeat(8), categoria: 'ferreteria', direccion: 'Calle 2 # 2-2', lat: CENTRO.lat + 0.002, lng: CENTRO.lng, whatsapp: '3150001111', estado: 'pendiente' });
const RECHAZADO = negocio({ nombre: 'Arepas Doña Rosa', categoria: 'comida', direccion: 'Calle 9 # 8-12', lat: CENTRO.lat - 0.003, lng: CENTRO.lng - 0.001, whatsapp: '3112223344', estado: 'rechazado', motivo: 'La foto no corresponde: sube una de la fachada.', version: 2 });

/* ---------------- Servidor de TaxiCun simulado ---------------- */
const srv = {
  n: 0, sesiones: new Map(), usuarios: new Map(), peticiones: [], reales: ['taxicun-facatativa'], negocios: new Map(), fotos: new Map(), modo: 'ok', revision: false, actual: null,
  desconocidos: [], // municipios que la app cree abiertos y el servidor no (404 municipio_desconocido)
  crear: 'ok', // POST /api/mis-negocios: 'ok' | 'lento' (guarda y responde a los 16,5 s) | 'abortar' (guarda y la red se cae)
};
const UUID_MIN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Como el servidor (src/negocios.js igualA): guardar lo mismo que ya tiene no cambia nada (el punto, con 6 decimales),
// salvo un rechazado, que vuelve a revisión.
const CAMPOS = ['municipio', 'nombre', 'categoria', 'descripcion', 'direccion', 'lat', 'lng', 'whatsapp', 'telefono', 'horario', 'domicilio'];
const seis = (x) => Math.round(Number(x) * 1e6) / 1e6;
const igualA = (fila, d) => CAMPOS.every((k) => (k === 'lat' || k === 'lng' ? seis(fila[k]) === d[k] : (fila[k] ?? null) === (d[k] ?? null)));
const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });
const reiniciarNegocios = (dueno) => {
  srv.negocios = new Map();
  for (const n of [PANADERIA, DROGUERIA, MALO, FERRETERIA, ...ROTOS]) srv.negocios.set(n.id, { ...n });
  srv.negocios.set(PANADERIA.id, { ...PANADERIA, dueno });
  srv.negocios.set(RECHAZADO.id, { ...RECHAZADO, dueno });
};
const publico = (n) => ({ id: n.id, municipio: n.municipio, nombre: n.nombre, categoria: n.categoria, descripcion: n.descripcion, direccion: n.direccion, lat: n.lat, lng: n.lng, whatsapp: n.whatsapp, telefono: n.telefono, horario: n.horario, domicilio: n.domicilio, foto: n.foto });
const delDueno = (n) => ({ ...publico(n), estado: n.estado, motivo: n.motivo, version: n.version, creado: n.creado, actualizado: n.actualizado });
const mios = (correo) => ({ terminos: TERMINOS, maximo: 3, categorias: ['comida', 'tienda', 'drogueria', 'ferreteria', 'belleza', 'salud', 'hospedaje', 'servicios', 'otro'], negocios: [...srv.negocios.values()].filter((n) => n.dueno === correo).map(delDueno) });
const indiceServido = () => ({ cooperativas: INDICE.filter((c) => c.abierta).map((c) => (srv.reales.includes(c.id) ? { id: c.id, real: true } : { id: c.id, real: false, pronto: true })) });
const usuario = (correo) => {
  srv.usuarios.set(correo, { nombre: 'Marta Lucía Pardo', celular: '3001234567' });
  return correo;
};
const yoDe = (correo) => ({ usuario: { id: `u-${correo}`, correo, ...srv.usuarios.get(correo) }, conductor: null });
const pidioNegocios = (correo) => srv.peticiones.some((x) => x.correo === correo && /^(negocios|mis-negocios)/.test(x.ruta));

async function atenderApi(route) {
  const req = route.request();
  const url = new URL(req.url());
  const ruta = url.pathname.replace(/^\/api\//, '');
  const metodo = req.method();
  let cuerpo = null;
  try {
    cuerpo = req.postDataJSON();
  } catch {
    cuerpo = null;
  }
  const h = req.headers();
  const token = (h.authorization || '').replace(/^Bearer\s+/, '');
  const correo = srv.sesiones.get(token) || srv.actual || null;
  srv.peticiones.push({ metodo, ruta, q: url.searchParams, cuerpo, correo, autorizacion: Boolean(h.authorization), credenciales: Boolean(h.cookie) });
  const responder = (estado, datos) => route.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(datos) });
  const anterior = () => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: `Route ${metodo}:/api/${ruta} not found`, error: 'Not Found', statusCode: 404 }) });
  // Públicas
  if (ruta === 'negocios/municipios' || ruta === 'negocios' || /^negocios\/[^/]+\/foto$/.test(ruta)) {
    if (srv.modo === '404') return anterior();
    if (srv.modo === '404-lento') {
      await esperar(4000);
      return anterior().catch(() => {});
    }
    if (ruta === 'negocios/municipios') {
      return responder(200, { version: 1, municipios: [
        { id: 'taxicun-facatativa', nombre: 'Facatativá', centro: CENTRO, negocios: 4 },
        { id: 'taxicun-el-rosal', nombre: 'El Rosal', centro: { lat: 4.85257, lng: -74.26059 }, negocios: 0 },
        { id: 'taxicun-madrid', nombre: 'Madrid', centro: { lat: 4.7346, lng: -74.2641 }, negocios: 0 },
      ] });
    }
    if (ruta === 'negocios') {
      const m = url.searchParams.get('municipio');
      if (!m) return responder(400, { error: 'datos_invalidos' });
      if (!['taxicun-facatativa', 'taxicun-el-rosal', 'taxicun-madrid'].includes(m) || srv.desconocidos.includes(m)) return responder(404, { error: 'municipio_desconocido' });
      const lista = [...srv.negocios.values()].filter((n) => n.municipio === m && n.estado === 'publicado').sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')).map(publico);
      return responder(200, { version: 1, municipio: m, total: lista.length, negocios: lista });
    }
    const n = srv.negocios.get(ruta.split('/')[1]);
    if (!n || n.estado !== 'publicado' || !n.foto) return responder(404, { error: 'no_existe' });
    return route.fulfill({ status: 200, contentType: IMAGEN.tipo, body: IMAGEN.datos });
  }
  if (ruta.startsWith('que-hacer/')) return anterior();
  if (metodo === 'GET' && ruta === 'empresas/indice') return responder(200, indiceServido());
  if (metodo === 'POST' && ruta === 'auth/codigo') return responder(200, { ok: true });
  if (metodo === 'POST' && ruta === 'auth/entrar') {
    const c = String(cuerpo?.correo || '').toLowerCase();
    if (cuerpo?.codigo !== CODIGO || !srv.usuarios.has(c)) return responder(400, { error: 'codigo_invalido' });
    const t = `t${++srv.n}-${Math.random().toString(36).slice(2)}`;
    srv.sesiones.set(t, c);
    return responder(200, { token: t, ...yoDe(c) });
  }
  if (metodo === 'POST' && ruta === 'auth/salir') return responder(200, { ok: true });
  if (metodo === 'POST' && ruta === 'cercania') return responder(200, { lejos: false, km: 1, umbralKm: 30, exento: false, cooperativa: null });
  const conSesion = srv.sesiones.get(token);
  if (!conSesion) return responder(401, { error: 'sin_sesion' });
  if (ruta === 'yo') return responder(200, yoDe(conSesion));
  if (ruta === 'yo/dispositivo') return responder(200, { ok: true });
  if (metodo === 'GET' && ruta === 'avisos') return responder(200, { avisos: [] });
  if (metodo === 'GET' && ruta === 'yo/avisos') return responder(200, { bajas: [] });
  // Del dueño
  if (ruta === 'mis-negocios' && metodo === 'GET') return responder(200, mios(conSesion));
  if (ruta === 'mis-negocios' && metodo === 'POST') {
    if (cuerpo?.solicitud !== undefined && !UUID_MIN.test(cuerpo.solicitud)) return responder(400, { error: 'datos_invalidos' });
    if (cuerpo?.terminos !== TERMINOS) return responder(422, { error: 'terminos_pendientes' });
    // La misma llave otra vez (la respuesta anterior no llegó): el mismo negocio, también con el máximo lleno.
    const ya = cuerpo.solicitud && [...srv.negocios.values()].find((x) => x.dueno === conSesion && x.solicitud === cuerpo.solicitud);
    if (ya) return responder(201, delDueno(ya));
    if (mios(conSesion).negocios.length >= 3) return responder(409, { error: 'maximo_negocios' });
    const { terminos: _t, ...datos } = cuerpo;
    const crear = () => {
      const n = { ...negocio(datos), estado: 'pendiente', dueno: conSesion };
      srv.negocios.set(n.id, n);
      return n;
    };
    if (srv.crear === 'lento') {
      await esperar(16500); // datos móviles lentos: el servidor guarda y responde a los 16,5 s
      return responder(201, delDueno(crear())).catch(() => {});
    }
    const n = crear();
    if (srv.crear === 'abortar') return route.abort('internetdisconnected'); // quedó guardado, pero la respuesta no llega
    return responder(201, delDueno(n));
  }
  const m = ruta.match(/^mis-negocios\/([0-9a-f-]{36})(\/foto)?$/);
  if (m) {
    const n = srv.negocios.get(m[1]);
    if (!n || n.dueno !== conSesion) return responder(404, { error: 'negocio_no_existe' });
    if (m[2] && metodo === 'GET') return n.foto ? route.fulfill({ status: 200, contentType: IMAGEN.tipo, headers: { 'Cache-Control': 'no-store' }, body: IMAGEN.datos }) : responder(404, { error: 'no_existe' });
    if (n.estado === 'retirado' && metodo === 'PUT') return responder(409, { error: 'negocio_retirado' });
    if (m[2] && metodo === 'PUT') {
      if (n.foto && srv.fotos.get(n.id) === cuerpo?.imagen) return responder(200, delDueno(n)); // la misma foto: nada cambia
      srv.fotos.set(n.id, cuerpo?.imagen || '');
      Object.assign(n, { foto: hex16(), estado: 'pendiente', motivo: null, version: n.version + 1, actualizado: ahora() });
      return responder(200, delDueno(n));
    }
    if (metodo === 'PUT') {
      if (cuerpo?.version !== n.version) return responder(409, { error: 'negocio_cambiado' });
      const { version: _v, ...datos } = cuerpo;
      if (igualA(n, datos) && n.estado !== 'rechazado') return responder(200, delDueno(n)); // sin cambios: ni el estado ni la versión
      Object.assign(n, datos, { estado: 'pendiente', motivo: null, version: n.version + 1, actualizado: ahora() });
      return responder(200, delDueno(n));
    }
    if (metodo === 'DELETE') {
      if (n.estado === 'retirado') return responder(409, { error: 'negocio_retirado' });
      srv.negocios.delete(n.id);
      return responder(200, mios(conSesion));
    }
  }
  return responder(404, { error: 'no_existe' });
}
const enviar = (ws, tipo, datos) => {
  try {
    ws.send(JSON.stringify({ uid: `m${++srv.n}`, tipo, de: 'servidor', ts: Date.now(), datos }));
  } catch {
    /* cerrado */
  }
};
function atenderBus(ws) {
  ws.onMessage((texto) => {
    let m;
    try {
      m = JSON.parse(String(texto));
    } catch {
      return;
    }
    if (m.tipo !== 'hola') return;
    const correo = srv.sesiones.get(m.datos?.token);
    if (!correo) return ws.close({ code: 4401, reason: 'sin_sesion' });
    enviar(ws, 'bienvenida', { rol: 'pasajero', empresa: m.datos.empresa, nombre: srv.usuarios.get(correo).nombre, pasajeroId: `p_${correo}`, ...(srv.revision ? { revision: true } : {}) });
    enviar(ws, 'viaje_actual', null);
  });
}

/* ---------------- Ayudas ---------------- */
const b = await chromium.launch({ executablePath: EXE });
const errores = [];
async function contexto(nombre, { ancho = 390, alto = 844 } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, locale: 'es-CO', timezoneId: 'America/Bogota', geolocation: FACA, permissions: ['geolocation'] });
  await ctx.route(`${BASE}api/**`, atenderApi);
  await ctx.routeWebSocket(/\/api\/bus$/, atenderBus);
  await ctx.route(/^https:\/\/(nominatim|router\.project-osrm|[a-c]?\.?tile\.openstreetmap|api\.mapbox|tile\.openstreetmap)/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`[${nombre}] ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errores.push(`[${nombre}] consola: ${m.text()}`);
  });
  return { ctx, p };
}
const foto = (p, n) => p.screenshot({ path: `${DIR}${n}.png` }).catch(() => {});
const texto = (p, sel = 'body') => p.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() || '', sel);
const sinXss = (p) => p.evaluate(() => window.__xss === undefined);
const panel = (clase) => `.a-panel.${clase}.a-abierto`;
const LISTA = panel('a-panel-ng:not(.a-panel-ng-ficha):not(.a-panel-ng-form):not(.a-panel-ng-mios)');
const FICHA_P = panel('a-panel-ng-ficha');
const FORM = panel('a-panel-ng-form');
const MIOS = panel('a-panel-ng-mios');
const errorDe = (p, sel) => texto(p, `${sel} [data-error]`);
// ¿Algo se sale a lo ancho? (la página y el panel de arriba)
const desborda = (p) => p.evaluate(() => {
  const malos = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > window.innerWidth + 1) malos.push(`página ${doc.scrollWidth}>${window.innerWidth}`);
  const paneles = [...document.querySelectorAll('.a-panel.a-abierto')];
  const arriba = paneles.at(-1);
  if (arriba) {
    const c = arriba.querySelector('.a-panel-cuerpo');
    if (c.scrollWidth > c.clientWidth + 1) malos.push(`cuerpo ${c.scrollWidth}>${c.clientWidth}`);
    const borde = arriba.getBoundingClientRect().right + 1;
    for (const x of arriba.querySelectorAll('.a-panel-cuerpo *')) {
      const r = x.getBoundingClientRect();
      if (r.width && r.right > borde && !x.closest('.a-cats, .leaflet-container')) {
        malos.push(`${x.tagName.toLowerCase()}.${String(x.className).split(' ')[0]} ${Math.round(r.right)}>${Math.round(borde)}`);
        break;
      }
    }
  }
  return malos;
});

async function entrarPasajero(p, correo) {
  srv.actual = correo;
  await p.goto(`${BASE}taxicun/?real=1`);
  await p.waitForSelector('.a-bienvenida [data-saltar]', { timeout: 30000 });
  await p.click('.a-bienvenida [data-saltar]');
  await p.waitForSelector('.a-bienvenida input[name=correo]', { timeout: 8000 });
  await p.fill('.a-bienvenida input[name=correo]', correo);
  await p.click('.a-bienvenida .a-check');
  await p.click('.a-bienvenida [data-enviar]');
  await p.waitForSelector('.a-bienvenida .a-casillas-6 input', { timeout: 15000 });
  await p.waitForTimeout(400);
  await p.click('.a-bienvenida .a-casillas-6 input >> nth=0');
  await p.keyboard.type(CODIGO, { delay: 30 });
  await p.waitForSelector('.a-bienvenida [data-empezar]', { timeout: 15000 });
  await p.click('.a-bienvenida [data-empezar]');
  await p.waitForSelector('.a-app[data-vista="inicio"]', { timeout: 20000 });
  await p.waitForSelector('.a-bienvenida', { state: 'detached', timeout: 10000 }).catch(() => {});
}
// Cierra los avisos de arriba («Estás en Facatativá») para que no tapen las capturas.
async function cerrarAvisos(p) {
  await p.waitForTimeout(300);
  for (const b of await p.$$('.a-toast .a-toast-cerrar')) await b.click().catch(() => {});
  await p.waitForTimeout(300);
}
const chipVisible = (p, timeout = 12000) => intento(p.waitForSelector('[data-negocios]:not([hidden])', { state: 'visible', timeout }));
async function abrirLista(p) {
  await p.click('[data-negocios]');
  await p.waitForSelector(`${LISTA} [data-ng-lista] :is(.a-ng-tarjeta, [data-ng-vacio])`, { timeout: 10000 });
  await p.waitForTimeout(400);
}
async function cerrarArriba(p) {
  const n = await p.$$eval('.a-panel.a-abierto', (xs) => xs.length);
  await p.click('.a-panel.a-abierto:last-of-type [data-cerrar]');
  await p.waitForFunction((k) => document.querySelectorAll('.a-panel').length < k, n, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(250);
}

/* ---------------- 1) a 4) Facatativá ---------------- */
async function facatativa() {
  console.log('\n— 1) Lista de Facatativá');
  const correo = usuario('marta.faca@correo.test');
  reiniciarNegocios(correo);
  srv.modo = 'ok';
  const { ctx, p } = await contexto('negocios-390');
  await entrarPasajero(p, correo);
  ok(await p.evaluate(() => window.CT_EMPRESA === 'taxicun-facatativa'), 'abre TaxiCun Facatativá');
  ok(await chipVisible(p), 'el chip «Negocios» sale en el inicio');
  await cerrarAvisos(p);
  const fila = await p.$$eval('.a-hoja-contenido .a-chips .a-chip:not([hidden])', (xs) => xs.map((x) => x.innerText.trim()));
  ok(fila[0] === 'Negocios', `en la fila de chips, de primero mientras «¿Qué hacer?» no tiene nada (${fila.join(' | ')})`);
  await p.waitForTimeout(500);
  await foto(p, 'N1-inicio-chip-390');
  await abrirLista(p);
  ok((await p.$eval(`${LISTA} h2`, (x) => x.textContent)) === 'Negocios de Facatativá', 'el panel dice «Negocios de Facatativá»');
  const pedido = srv.peticiones.find((x) => x.ruta === 'negocios' && x.correo === correo);
  ok(pedido?.q.get('municipio') === 'taxicun-facatativa' && !pedido.autorizacion, `pide GET /api/negocios?municipio=taxicun-facatativa sin token (${pedido?.q})`);
  const chips = await p.$$eval(`${LISTA} [data-ng-cats] [data-categoria]`, (xs) => xs.map((x) => `${x.dataset.categoria}:${x.innerText.trim()}`));
  ok(chips.join(',') === 'todos:Todos (4),comida:Comida (1),tienda:Tiendas (1),drogueria:Droguerías (1),ferreteria:Ferreterías (1)', `chips por categoría, solo las que tienen negocios (${chips.join(', ')})`);
  const ids = await p.$$eval(`${LISTA} .a-ng-tarjeta`, (xs) => xs.map((x) => x.dataset.negocio));
  ok(ids.join() === [PANADERIA.id, DROGUERIA.id, MALO.id, FERRETERIA.id].join(), 'cuatro tarjetas, de la más cercana a la más lejana (los dañados no salen)');
  const t1 = await texto(p, `${LISTA} [data-negocio="${PANADERIA.id}"]`);
  ok(t1.includes('Panadería La Espiga') && /Comida · a \d+ m/.test(t1) && t1.includes('Calle 6 # 3-21') && t1.includes('A domicilio'), `tarjeta con nombre, categoría, distancia, dirección y «A domicilio» («${t1}»)`);
  const img = await p.$eval(`${LISTA} [data-negocio="${PANADERIA.id}"] img`, (i) => ({ src: i.src, ok: i.complete && i.naturalWidth > 0 }));
  ok(img.src === `${BASE}api/negocios/${PANADERIA.id}/foto?v=${PANADERIA.foto}` && img.ok, `la foto sale de TaxiCun (mismo origen) y carga (${img.src.replace(BASE, '/')})`);
  ok(!(await p.$(`${LISTA} [data-negocio="${DROGUERIA.id}"] img`)) && !(await texto(p, `${LISTA} [data-negocio="${DROGUERIA.id}"]`)).includes('A domicilio'), 'sin foto: el ícono de la categoría; sin domicilio: sin el chip');
  const tMalo = await texto(p, `${LISTA} [data-negocio="${MALO.id}"]`);
  ok(tMalo.includes(XSS) && tMalo.includes('<b onclick="window.__xss=3">Calle 1</b>'), 'nombre y dirección con HTML salen como texto');
  ok(!(await p.$(`${LISTA} img[src="x"], ${LISTA} b, ${LISTA} script`)), 'ningún elemento armado con los datos');
  await foto(p, 'N1-lista-390');
  await p.click(`${LISTA} [data-categoria="drogueria"]`);
  await p.waitForTimeout(200);
  const soloDrog = await p.$$eval(`${LISTA} .a-ng-tarjeta`, (xs) => xs.map((x) => x.dataset.negocio));
  ok(soloDrog.join() === DROGUERIA.id && (await p.getAttribute(`${LISTA} [data-categoria="drogueria"]`, 'aria-selected')) === 'true', 'el chip «Droguerías» filtra');
  await p.click(`${LISTA} [data-categoria="todos"]`);
  await p.waitForTimeout(200);
  ok((await p.$$(`${LISTA} .a-ng-tarjeta`)).length === 4, '«Todos» vuelve a mostrar los cuatro');

  console.log('\n— 2) Fichas');
  await p.click(`${LISTA} [data-negocio="${PANADERIA.id}"]`);
  await p.waitForSelector(`${FICHA_P}`, { timeout: 5000 });
  await p.waitForTimeout(400);
  const wa = await p.getAttribute(`${FICHA_P} [data-ng-whatsapp]`, 'href');
  ok(wa === `https://wa.me/573101234567?text=${WA_TEXTO}`, `WhatsApp exacto (${wa})`);
  ok((await p.getAttribute(`${FICHA_P} [data-ng-whatsapp]`, 'target')) === '_blank' && /noopener/.test(await p.getAttribute(`${FICHA_P} [data-ng-whatsapp]`, 'rel')), 'WhatsApp se abre afuera (noopener)');
  const tel = await p.getAttribute(`${FICHA_P} [data-ng-llamar]`, 'href');
  ok(tel === 'tel:+576018421234', `Llamar al teléfono fijo (${tel})`);
  const fP = await texto(p, FICHA_P);
  ok(fP.includes('Pan caliente todo el día.') && fP.includes('Lunes a sábado, 6 a. m. a 8 p. m.') && fP.includes('A domicilio') && fP.includes('601 842 1234') && fP.includes('310 123 4567'), 'ficha: descripción, horario, «A domicilio», teléfono y WhatsApp');
  ok(await p.$eval(`${FICHA_P} [data-ng-desc]`, (x) => x.innerText === 'Pan caliente todo el día.\nAlmojábanas los domingos.'), 'la descripción conserva el salto de línea');
  ok(await p.$eval(`${FICHA_P} [data-ng-direccion] dd`, (x) => x.textContent) === 'Calle 6 # 3-21, Facatativá', 'la dirección lleva el municipio («Calle 6 # 3-21, Facatativá»)');
  ok(/Taxi desde tu punto: ≈ \$\s?[\d.]+/.test(fP), 'el valor aproximado del taxi');
  ok(!/\bnull\b|undefined/.test(fP), 'sin «null» ni «undefined» sueltos');
  await foto(p, 'N2-ficha-390');
  await cerrarArriba(p);
  await p.click(`${LISTA} [data-negocio="${DROGUERIA.id}"]`);
  await p.waitForSelector(`${FICHA_P}`, { timeout: 5000 });
  await p.waitForTimeout(300);
  ok(!(await p.$(`${FICHA_P} [data-ng-whatsapp]`)) && (await p.getAttribute(`${FICHA_P} [data-ng-llamar]`, 'href')) === 'tel:+573209876543', 'sin WhatsApp no hay botón de WhatsApp; Llamar al celular');
  ok((await texto(p, `${FICHA_P} [data-ng-horario] dd`)) === 'Pregunta el horario por WhatsApp o llamando.' && (await p.$eval(`${FICHA_P} [data-ng-direccion] dd`, (x) => x.textContent)) === 'Carrera 3 # 5-10, Facatativá', 'sin horario: lo dice; la dirección que ya trae el municipio no lo repite');
  await cerrarArriba(p);
  await p.click(`${LISTA} [data-negocio="${MALO.id}"]`);
  await p.waitForSelector(`${FICHA_P}`, { timeout: 5000 });
  await p.waitForTimeout(300);
  ok((await p.$eval(`${FICHA_P} h2`, (x) => x.textContent)) === XSS, 'el título de la ficha con <img src=x onerror=…> es texto');
  const fM = await texto(p, FICHA_P);
  ok(fM.includes('<script>window.__xss=2</script>Granos y abarrotes') && fM.includes('<img src=y onerror="window.__xss=4">8 a 5'), 'descripción y horario con HTML salen como texto');
  ok((await p.getAttribute(`${FICHA_P} [data-ng-whatsapp]`, 'href')) === `https://wa.me/573001112233?text=${WA_TEXTO}` && (await p.getAttribute(`${FICHA_P} [data-ng-llamar]`, 'href')) === 'tel:+573001112233', 'solo WhatsApp: «Llamar» llama a ese celular');
  ok(!(await p.$(`${FICHA_P} img[src="x"], ${FICHA_P} img[src="y"], ${FICHA_P} script, ${FICHA_P} b`)) && (await sinXss(p)), 'ningún elemento armado y sin XSS');
  await cerrarArriba(p);
  await p.click(`${LISTA} [data-negocio="${PANADERIA.id}"]`);
  await p.waitForSelector(`${FICHA_P}`, { timeout: 5000 });
  await p.waitForTimeout(300);
  await p.click(`${FICHA_P} [data-llevame]`);
  const llego = await intento(p.waitForSelector('.a-app[data-vista="confirmar"]', { timeout: 8000 }));
  await p.waitForTimeout(600);
  ok(llego && (await texto(p, '.a-hoja')).includes('Panadería La Espiga') && (await p.$$('.a-panel-ng')).length === 0, '«Llévame» → «Confirma tu viaje» con ese destino y sin los paneles');
  await foto(p, 'N2-confirmar-390');
  // De vuelta al inicio («Cambiar el destino» abre el buscador: se cierra).
  await p.click('.a-hoja-contenido [data-volver]');
  await p.waitForSelector('.a-buscador.a-abierto', { timeout: 8000 });
  await p.click('.a-buscador [data-cerrar]');
  await p.waitForSelector('.a-buscador', { state: 'detached', timeout: 8000 });
  await chipVisible(p, 8000);

  console.log('\n— 3) Registro');
  await abrirLista(p);
  await p.click(`${LISTA} [data-ng-registrar]`);
  await p.waitForSelector(`${FORM} [data-ng-form]`, { timeout: 5000 });
  await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
  await p.waitForTimeout(500);
  const F = `${FORM} [data-ng-form]`;
  ok((await p.$eval(`${F} select[name=municipio]`, (s) => s.value)) === 'taxicun-facatativa', 'el municipio viene escogido (Facatativá)');
  ok(/\/terminos-negocios\/$/.test(await p.getAttribute(`${F} .a-ng-terminos a`, 'href') || ''), 'la casilla de los términos enlaza a /terminos-negocios/');
  const enviarForm = async () => {
    await p.click(`${F} [data-ng-enviar]`);
    await p.waitForTimeout(150);
    return errorDe(p, FORM);
  };
  ok(/nombre de tu negocio/.test(await enviarForm()) && (await p.$(`${F} input[name=nombre].a-invalido`)), 'vacío: pide el nombre y lo marca');
  await p.fill(`${F} input[name=nombre]`, 'Tienda <b>');
  ok(/no puede llevar los signos < > ni `/.test(await enviarForm()), 'con < >: dice qué signos no van');
  await p.fill(`${F} input[name=nombre]`, '  Arepas   y Tamales Faca ');
  ok(/categoría/.test(await enviarForm()), 'sin categoría: la pide');
  await p.selectOption(`${F} select[name=categoria]`, 'comida');
  await p.fill(`${F} textarea[name=descripcion]`, 'Arepas de choclo.\nTamales los domingos.');
  await p.fill(`${F} input[name=direccion]`, 'ab');
  ok(/dirección/.test(await enviarForm()), 'dirección muy corta: la pide');
  await p.fill(`${F} input[name=direccion]`, 'Calle 4 # 2-15, barrio Centro');
  ok(/WhatsApp o un teléfono/.test(await enviarForm()) && (await p.$(`${F} input[name=whatsapp].a-invalido`)), 'sin WhatsApp ni teléfono: pide al menos uno');
  await p.fill(`${F} input[name=whatsapp]`, '601 842 1234');
  ok(/celular de 10 dígitos que empiece por 3/.test(await enviarForm()), 'WhatsApp que no es celular: lo dice');
  await p.fill(`${F} input[name=whatsapp]`, '310 555 1234');
  await p.fill(`${F} input[name=horario]`, 'Todos los días, 7 a. m. a 9 p. m.');
  await p.click(`${F} .a-ng-check:has(input[name=domicilio])`, { position: { x: 13, y: 14 } }); // la casilla, no el texto
  ok(/acepta los términos para negocios/.test(await enviarForm()), 'sin los términos: los pide');
  ok(!srv.peticiones.some((x) => x.metodo === 'POST' && x.ruta === 'mis-negocios'), 'nada se mandó mientras faltaba algo');
  await p.click(`${F} [data-ng-mi-ubicacion]`);
  await p.waitForFunction(() => /el pin quedó donde estás/.test(document.querySelector('[data-ng-aviso-punto]')?.textContent || ''), null, { timeout: 8000 });
  await p.waitForTimeout(600);
  if (FOTO) {
    await p.setInputFiles(`${F} .a-ng-galeria input[type=file]`, FOTO);
    ok(await intento(p.waitForSelector(`${F} [data-ng-foto-lista]`, { timeout: 10000 })), 'la foto escogida se ve antes de enviar');
  } else ok(false, 'falta --foto=<un JPEG> para probar la foto');
  await p.click(`${F} .a-ng-terminos`, { position: { x: 13, y: 14 } }); // la casilla, no el enlace
  await foto(p, 'N3-formulario-390');
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForSelector(`${FORM} [data-ng-listo]`, { timeout: 15000 })), '«Tu negocio está en revisión»');
  ok(/interOS lo revisa antes de publicarlo/.test(await texto(p, `${FORM} [data-ng-listo]`)), 'dice que interOS lo revisa antes de publicarlo');
  const post = srv.peticiones.find((x) => x.metodo === 'POST' && x.ruta === 'mis-negocios');
  const esperado = { terminos: TERMINOS, municipio: 'taxicun-facatativa', nombre: 'Arepas y Tamales Faca', categoria: 'comida', descripcion: 'Arepas de choclo.\nTamales los domingos.', direccion: 'Calle 4 # 2-15, barrio Centro', lat: FACA.latitude, lng: FACA.longitude, whatsapp: '3105551234', telefono: null, horario: 'Todos los días, 7 a. m. a 9 p. m.', domicilio: true };
  const { solicitud: llave, ...sinLlave } = post?.cuerpo || {};
  ok(JSON.stringify(sinLlave) === JSON.stringify(esperado) && UUID_MIN.test(llave || ''), `el cuerpo exacto del POST, con la llave «solicitud» (un uuid en minúsculas) (${JSON.stringify(post?.cuerpo)})`);
  ok(post?.autorizacion, 'el POST va con la sesión');
  const nuevo = [...srv.negocios.values()].find((x) => x.nombre === 'Arepas y Tamales Faca');
  const putFoto = srv.peticiones.find((x) => x.metodo === 'PUT' && x.ruta === `mis-negocios/${nuevo?.id}/foto`);
  const imagen = putFoto?.cuerpo?.imagen || '';
  const medidas = imagen ? await p.evaluate(async (b64) => {
    const i = new Image();
    i.src = `data:image/jpeg;base64,${b64}`;
    await i.decode();
    return [i.naturalWidth, i.naturalHeight];
  }, imagen) : [0, 0];
  ok(imagen.startsWith('/9j/') && Math.max(...medidas) <= 1200 && Math.min(...medidas) >= 200, `la foto va después con PUT, en JPEG y achicada (${medidas.join('×')})`);
  await foto(p, 'N3-en-revision-390');

  console.log('\n— 4) Mis negocios');
  await p.click(`${FORM} [data-ng-ver-mios]`);
  await p.waitForSelector(`${MIOS} .a-ng-mio`, { timeout: 8000 });
  await p.waitForTimeout(500);
  const estados = await p.$$eval(`${MIOS} .a-ng-mio`, (xs) => Object.fromEntries(xs.map((x) => [x.querySelector('strong').textContent, x.querySelector('[data-ng-estado]').textContent])));
  ok(estados['Panadería La Espiga'] === 'Publicado' && estados['Arepas Doña Rosa'] === 'No publicado' && estados['Arepas y Tamales Faca'] === 'En revisión', `estados: ${JSON.stringify(estados)}`);
  ok((await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-motivo]`)) === 'Motivo: La foto no corresponde: sube una de la fachada.', 'No publicado con su motivo');
  ok(await p.$eval(`${MIOS} [data-ng-otro]`, (x) => x.hidden), 'con 3 negocios (el máximo) no ofrece registrar otro');
  const blob = await p.waitForFunction((id) => document.querySelector(`[data-mio="${id}"] img`)?.src.startsWith('blob:'), nuevo?.id, { timeout: 8000 }).then(() => true).catch(() => false);
  ok(blob && srv.peticiones.some((x) => x.metodo === 'GET' && x.ruta === `mis-negocios/${nuevo?.id}/foto` && x.autorizacion), 'la foto sin publicar se trae con la sesión (GET /api/mis-negocios/:id/foto) y se ve');
  ok((await p.$eval(`${MIOS} [data-mio="${PANADERIA.id}"] img`, (i) => i.src)).includes(`/api/negocios/${PANADERIA.id}/foto?v=`), 'la del publicado, la pública');
  await foto(p, 'N4-mis-negocios-390');

  // Editar con 409: alguien lo cambió desde otro celular mientras se editaba.
  await p.click(`${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-editar]`);
  await p.waitForSelector(`${FORM} [data-ng-form]`, { timeout: 5000 });
  await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
  await p.waitForTimeout(500);
  ok((await p.$eval(`${F} input[name=nombre]`, (x) => x.value)) === 'Arepas Doña Rosa' && (await p.$eval(`${F} input[name=whatsapp]`, (x) => x.value)) === '311 222 3344', 'el formulario de edición trae sus datos');
  ok(!(await p.$(`${F} input[name=terminos]`)) && !(await p.$(`${F} .a-ng-foto-campo`)), 'al editar no vuelve a pedir los términos ni la foto');
  await p.fill(`${F} input[name=nombre]`, 'Arepas de la Rosa');
  const enBase = srv.negocios.get(RECHAZADO.id);
  Object.assign(enBase, { nombre: 'Arepas Rosa (otro celular)', version: enBase.version + 1 });
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForFunction(() => /cambió mientras lo editabas/.test(document.querySelector('.a-panel-ng-form [data-error]')?.textContent || ''), null, { timeout: 8000 })), '409 negocio_cambiado: avisa');
  ok((await p.$eval(`${F} input[name=nombre]`, (x) => x.value)) === 'Arepas Rosa (otro celular)', 'y recarga lo último del servidor en el formulario');
  await foto(p, 'N4-editar-409-390');
  await p.fill(`${F} input[name=nombre]`, 'Arepas de la Rosa');
  // El pin se mueve arrastrando el mapa.
  const caja = await p.$eval(`${FORM} .a-ng-mapa`, (x) => { x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(caja.x, caja.y);
  await p.mouse.down();
  await p.mouse.move(caja.x - 60, caja.y - 40, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(500);
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForSelector(`${FORM} [data-ng-listo]`, { timeout: 8000 })), 'el segundo intento se guarda');
  const puts = srv.peticiones.filter((x) => x.metodo === 'PUT' && x.ruta === `mis-negocios/${RECHAZADO.id}`);
  const ultimo = puts.at(-1)?.cuerpo;
  ok(puts.length === 2 && puts[0].cuerpo.version === 2 && ultimo?.version === 3 && ultimo.nombre === 'Arepas de la Rosa' && !('terminos' in ultimo), `el PUT lleva la versión (2 → 409; 3 → 200) y no los términos (${JSON.stringify(ultimo)})`);
  ok(ultimo && (Math.abs(ultimo.lat - RECHAZADO.lat) > 0.00005 || Math.abs(ultimo.lng - RECHAZADO.lng) > 0.00005), `arrastrar el mapa mueve el punto (${RECHAZADO.lat},${RECHAZADO.lng} → ${ultimo?.lat},${ultimo?.lng})`);
  await p.click(`${FORM} [data-ng-ver-mios]`);
  await p.waitForSelector(`${FORM}`, { state: 'detached', timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(400);
  ok((await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-estado]`)) === 'En revisión' && !(await p.$(`${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-motivo]`)), 'editado: vuelve a «En revisión», sin el motivo viejo');

  // Cambiar la foto del publicado: vuelve a revisión.
  if (FOTO) {
    await p.setInputFiles(`${MIOS} [data-mio="${PANADERIA.id}"] input[data-ng-mio-foto-archivo]`, FOTO);
    ok(await intento(p.waitForFunction((id) => document.querySelector(`.a-panel-ng-mios [data-mio="${id}"] [data-ng-estado]`)?.textContent === 'En revisión', PANADERIA.id, { timeout: 15000 })), 'cambiar la foto del publicado: PUT y vuelve a «En revisión»');
    ok(srv.peticiones.some((x) => x.metodo === 'PUT' && x.ruta === `mis-negocios/${PANADERIA.id}/foto` && String(x.cuerpo?.imagen || '').startsWith('/9j/')), 'la foto nueva va en JPEG');
  }

  // Borrar con confirmación.
  await p.click(`${MIOS} [data-mio="${nuevo?.id}"] [data-ng-borrar]`);
  await p.waitForSelector('.a-modal-capa.a-abierto', { timeout: 5000 });
  ok(/¿Borrar «Arepas y Tamales Faca»\?/.test(await texto(p, '.a-modal-capa.a-abierto h2')), 'pide confirmación para borrar');
  await foto(p, 'N4-borrar-390');
  await p.click('.a-modal-capa.a-abierto .a-btn-peligro');
  ok(await intento(p.waitForFunction((id) => !document.querySelector(`.a-panel-ng-mios [data-mio="${id}"]`), nuevo?.id, { timeout: 8000 })), 'borrado: sale de la lista');
  ok(srv.peticiones.some((x) => x.metodo === 'DELETE' && x.ruta === `mis-negocios/${nuevo?.id}`) && !srv.negocios.has(nuevo?.id), 'DELETE /api/mis-negocios/:id');
  ok(!(await p.$eval(`${MIOS} [data-ng-otro]`, (x) => x.hidden)), 'con 2 negocios vuelve a ofrecer registrar otro');

  // interOS lo retira: Retirado con su motivo y sin Editar.
  Object.assign(srv.negocios.get(RECHAZADO.id), { estado: 'retirado', motivo: 'Recibimos quejas de que no atiende en esa dirección.' });
  await cerrarArriba(p);
  await p.click(`${LISTA} [data-ng-mios]`);
  await p.waitForSelector(`${MIOS} [data-mio="${RECHAZADO.id}"]`, { timeout: 8000 });
  await p.waitForTimeout(400);
  ok((await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-estado]`)) === 'Retirado' && (await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-motivo]`)) === 'Motivo: Recibimos quejas de que no atiende en esa dirección.', 'Retirado con su motivo');
  ok(!(await p.$(`${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-editar]`)) && !(await p.$(`${MIOS} [data-mio="${RECHAZADO.id}"] [data-ng-borrar]`)) && !(await p.$(`${MIOS} [data-mio="${RECHAZADO.id}"] input[type=file]`)), 'retirado: ni Editar, ni foto, ni Borrar (el servidor responde 409 negocio_retirado)');
  ok(/ya no se puede cambiar ni borrar/.test(await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] .a-ng-mio-exp`)), 'y lo explica');
  await foto(p, 'N4-retirado-390');
  ok(await sinXss(p), 'sin XSS al final');
  await ctx.close();
}

/* ---------------- 5) A 360 px ---------------- */
async function angosta() {
  console.log('\n— 5) A 360 px');
  const correo = usuario('marta.360@correo.test');
  reiniciarNegocios(correo);
  srv.modo = 'ok';
  const { ctx, p } = await contexto('negocios-360', { ancho: 360, alto: 740 });
  await entrarPasajero(p, correo);
  await chipVisible(p);
  await cerrarAvisos(p);
  await foto(p, 'N5-inicio-360');
  await abrirLista(p);
  let d = await desborda(p);
  ok(!d.length, `lista sin desbordes${d.length ? `: ${d.join(', ')}` : ''}`);
  await foto(p, 'N5-lista-360');
  await p.click(`${LISTA} [data-negocio="${MALO.id}"]`);
  await p.waitForSelector(FICHA_P, { timeout: 5000 });
  await p.waitForTimeout(400);
  d = await desborda(p);
  ok(!d.length, `ficha sin desbordes (nombre largo con HTML)${d.length ? `: ${d.join(', ')}` : ''}`);
  await foto(p, 'N5-ficha-360');
  await cerrarArriba(p);
  await p.click(`${LISTA} [data-ng-registrar]`);
  await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
  await p.waitForTimeout(500);
  d = await desborda(p);
  ok(!d.length, `formulario sin desbordes${d.length ? `: ${d.join(', ')}` : ''}`);
  await foto(p, 'N5-formulario-360');
  await p.$eval(`${FORM} .a-panel-cuerpo`, (x) => { x.scrollTop = x.scrollHeight; });
  await p.waitForTimeout(200);
  await foto(p, 'N5-formulario-abajo-360');
  await cerrarArriba(p);
  srv.negocios.set(LARGO.id, { ...LARGO, dueno: correo }); // el tercero, con 80 letras sin espacios
  await p.click(`${LISTA} [data-ng-mios]`);
  await p.waitForSelector(`${MIOS} [data-mio="${LARGO.id}"]`, { timeout: 8000 });
  await p.waitForTimeout(400);
  d = await desborda(p);
  ok(!d.length, `Mis negocios sin desbordes (también con un nombre de 80 letras)${d.length ? `: ${d.join(', ')}` : ''}`);
  await foto(p, 'N5-mis-negocios-360');
  // El modal «¿Borrar «<80 letras>»?» corta el nombre en vez de desbordarse (revisión 9-dic).
  await p.click(`${MIOS} [data-mio="${LARGO.id}"] [data-ng-borrar]`);
  await p.waitForSelector('.a-modal-capa.a-abierto', { timeout: 5000 });
  await p.waitForTimeout(400);
  const medidas = await p.$eval('.a-modal-capa.a-abierto .a-modal', (m) => ({ sw: m.scrollWidth, cw: m.clientWidth, h2: Math.round(m.querySelector('h2').getBoundingClientRect().right), ancho: window.innerWidth }));
  ok(medidas.sw <= medidas.cw + 1 && medidas.h2 <= medidas.ancho, `modal «¿Borrar…?» con 80 letras sin desbordes a 360 px (${medidas.sw}/${medidas.cw}, título hasta ${medidas.h2} de ${medidas.ancho})`);
  ok((await texto(p, '.a-modal-capa.a-abierto h2')).includes('Ferreteria'.repeat(8)), 'y el nombre completo sigue en el título');
  await foto(p, 'N5-borrar-largo-360');
  await p.click('.a-modal-capa.a-abierto .a-btn-suave');
  await p.waitForSelector('.a-modal-capa', { state: 'detached', timeout: 5000 }).catch(() => {});
  ok(srv.negocios.has(LARGO.id), 'Cancelar no borra');
  // El menú también lleva a «Negocios».
  await cerrarArriba(p);
  await cerrarArriba(p);
  await p.click('[data-menu]');
  await p.waitForSelector('.a-menu-capa.a-abierto', { timeout: 5000 });
  const item = await p.$('.a-menu-capa.a-abierto .a-menu-item:has-text("Negocios")');
  ok(Boolean(item), 'el menú del pasajero tiene «Negocios»');
  await foto(p, 'N5-menu-360');
  if (item) {
    await item.click();
    ok(await intento(p.waitForSelector(`${LISTA} [data-ng-lista] .a-ng-tarjeta`, { timeout: 8000 })), 'y abre la lista');
  }
  await ctx.close();
}

/* ---------------- 9) Arreglos de la revisión adversarial (9-dic) ---------------- */
async function arreglos() {
  console.log('\n— 9) Arreglos de la revisión');
  const correo = usuario('marta.arreglos@correo.test');
  reiniciarNegocios(correo); // del dueño: Panadería (publicado) y Arepas (rechazado)
  Object.assign(srv, { modo: 'ok', crear: 'ok', desconocidos: [] });
  const { ctx, p } = await contexto('negocios-arreglos');
  const F = `${FORM} [data-ng-form]`;
  const desde = () => srv.peticiones.length;
  const despues = (i, f) => srv.peticiones.slice(i).filter(f);
  await entrarPasajero(p, correo);
  await chipVisible(p);
  await cerrarAvisos(p);
  await abrirLista(p);

  // a) Guardar sin cambios: el servidor lo deja como estaba y la app lo dice (antes: «Tu negocio está en revisión»).
  await p.click(`${LISTA} [data-ng-mios]`);
  await p.waitForSelector(`${MIOS} [data-mio="${PANADERIA.id}"]`, { timeout: 8000 });
  ok((await texto(p, `${MIOS} [data-mio="${RECHAZADO.id}"] .a-ng-mio-exp`)).includes('guárdalo: vuelve a revisión'), '«No publicado»: «Corrige lo que dice el motivo y guárdalo: vuelve a revisión»');
  // Publicado sin cambios: el servidor no cambia nada (sigue en la app) y la app lo dice.
  // Rechazado sin cambios: el servidor lo devuelve a revisión (el motivo pudo no pedir cambios) y la app dice eso.
  for (const [n, estado, despuesEstado, frase, enLista] of [
    [PANADERIA, 'publicado', 'publicado', 'No había cambios Tu negocio sigue publicado en «Negocios de Facatativá».', 'Publicado'],
    [RECHAZADO, 'rechazado', 'pendiente', 'Tu negocio está en revisión', 'En revisión'],
  ]) {
    const i = desde();
    await p.click(`${MIOS} [data-mio="${n.id}"] [data-ng-editar]`);
    await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
    await p.waitForTimeout(800);
    await p.click(`${F} [data-ng-enviar]`);
    const llego = await intento(p.waitForSelector(`${FORM} [data-ng-listo]`, { timeout: 8000 }));
    const t = await texto(p, `${FORM} [data-ng-listo]`);
    const put = despues(i, (x) => x.metodo === 'PUT' && x.ruta === `mis-negocios/${n.id}`);
    const enBase = srv.negocios.get(n.id);
    const version = estado === 'publicado' ? n.version : n.version + 1;
    ok(llego && put.length === 1 && put[0].cuerpo.nombre === n.nombre && enBase.estado === despuesEstado && enBase.version === version, `${estado} sin cambios: el PUT fue y quedó ${despuesEstado} con la versión ${version} (punto ${put[0]?.cuerpo.lat},${put[0]?.cuerpo.lng})`);
    ok(t.includes(frase) && (estado === 'publicado') === Boolean(await p.$(`${FORM} [data-ng-sin-cambios] .a-ng-listo-ico`)), `dice «${frase}» («${t}»)`);
    await foto(p, `N9-sin-cambios-${estado}`);
    await p.click(`${FORM} [data-ng-ver-mios]`);
    await p.waitForSelector(FORM, { state: 'detached', timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(300);
    ok((await texto(p, `${MIOS} [data-mio="${n.id}"] [data-ng-estado]`)) === enLista, `y en «Mis negocios»: ${enLista}`);
  }
  // La misma foto otra vez: el servidor no cambia nada y la app no dice «volvió a revisión».
  if (FOTO) {
    await p.setInputFiles(`${MIOS} [data-mio="${RECHAZADO.id}"] input[data-ng-mio-foto-archivo]`, FOTO);
    ok(await intento(p.waitForFunction(() => /Foto lista/.test(document.body.innerText), null, { timeout: 15000 })), 'una foto nueva: «Foto lista», vuelve a revisión');
    await cerrarAvisos(p);
    const version = srv.negocios.get(RECHAZADO.id).version;
    await p.setInputFiles(`${MIOS} [data-mio="${RECHAZADO.id}"] input[data-ng-mio-foto-archivo]`, FOTO);
    ok(await intento(p.waitForFunction(() => /Es la misma foto/.test(document.body.innerText) && /sigue «En revisión»/.test(document.body.innerText), null, { timeout: 15000 })) && srv.negocios.get(RECHAZADO.id).version === version, 'la misma foto otra vez: «Es la misma foto: no cambió nada»');
    await cerrarAvisos(p);
  }
  srv.negocios.delete(RECHAZADO.id); // un cupo libre para los registros de abajo
  await cerrarArriba(p);

  // b) El municipio del registro sigue al pin: la lista está en El Rosal y la pasajera (y el pin) en Facatativá.
  await p.selectOption(`${LISTA} [data-ng-municipio]`, 'taxicun-el-rosal');
  await p.waitForSelector(`${LISTA} [data-ng-vacio]`, { timeout: 8000 });
  ok((await p.$eval(`${LISTA} h2`, (x) => x.textContent)) === 'Negocios de El Rosal', 'la lista cambió a El Rosal');
  const alAbrir = desde();
  await p.click(`${LISTA} [data-ng-registrar]`);
  await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
  await p.waitForTimeout(600);
  ok((await p.$eval(`${F} select[name=municipio]`, (s) => s.value)) === 'taxicun-facatativa', 'el registro escoge Facatativá, donde quedó el pin (no El Rosal, el que se estaba mirando)');
  ok(/Escogimos Facatativá porque ahí quedó el pin/.test(await texto(p, `${F} [data-ng-aviso-punto]`)), 'y lo avisa');
  ok(despues(alAbrir, (x) => x.metodo === 'GET' && x.ruta === 'mis-negocios').length === 1 && Boolean(await p.$(F)), 'al abrir el registro pregunta cuántos negocios tiene (con 1, sigue el formulario)');

  // c) Accesibilidad: el nombre de cada campo sin el contador ni la nota; +57 escondido; anillo de foco en «Tomar foto».
  const nombreDe = (nombre) => p.locator(FORM).getByRole('textbox', { name: nombre, exact: true }).count();
  ok((await nombreDe('Qué ofreces (opcional)')) === 1 && (await nombreDe('Teléfono (opcional)')) === 1 && (await nombreDe('WhatsApp')) === 1, 'los nombres de los campos son solo su etiqueta (sin «0/400», «+57» ni la nota)');
  const ayudas = await p.$eval(F, (f) => {
    const d = f.querySelector('textarea[name=descripcion]');
    const t = f.querySelector('input[name=telefono]');
    const c = document.getElementById(d.getAttribute('aria-describedby'));
    return { contador: c?.matches('[data-ng-contador]') && !c.hasAttribute('aria-live'), nota: document.getElementById(t.getAttribute('aria-describedby'))?.textContent, prefijo: [...f.querySelectorAll('.a-prefijo')].every((x) => x.getAttribute('aria-hidden') === 'true') };
  });
  ok(ayudas.contador && ayudas.nota === 'Escribe al menos uno: WhatsApp o teléfono.' && ayudas.prefijo, 'el contador (sin aria-live) y la nota van con aria-describedby; el +57, aria-hidden');
  await p.focus(`${F} input[name=domicilio]`);
  await p.keyboard.press('Tab');
  const anillo = await p.evaluate(() => {
    const a = document.activeElement;
    const l = a?.closest('label');
    return { archivo: a?.type === 'file', borde: l ? getComputedStyle(l).outlineStyle : '' };
  });
  ok(anillo.archivo && anillo.borde === 'solid', `con el teclado, «Tomar foto» muestra el anillo de foco (${JSON.stringify(anillo)})`);
  await p.keyboard.press('Tab');
  ok(await p.evaluate(() => getComputedStyle(document.activeElement.closest('label')).outlineStyle === 'solid' && /galería/.test(document.activeElement.closest('label').textContent)), 'y «Elegir de la galería» también');

  // d) Números pegados con formato, largos en caracteres e invisibles (como el servidor).
  await p.focus(`${F} input[name=whatsapp]`);
  await p.keyboard.insertText('+57 (310) 555-1234');
  await p.focus(`${F} input[name=telefono]`);
  await p.keyboard.insertText('0057 601 842 1234');
  ok((await p.$eval(`${F} input[name=whatsapp]`, (x) => x.value)) === '+57 (310) 555-1234' && (await p.$eval(`${F} input[name=telefono]`, (x) => x.value)) === '0057 601 842 1234', 'los números pegados con formato no se cortan');
  await p.fill(`${F} input[name=nombre]`, 'Tienda⁪Sol');
  await p.selectOption(`${F} select[name=categoria]`, 'tienda');
  const desc = `${'a'.repeat(398)}🍞🥐`;
  await p.fill(`${F} textarea[name=descripcion]`, desc);
  ok((await texto(p, `${F} [data-ng-contador]`)) === '400/400' && !(await p.$(`${F} .a-ng-contador-mas`)), 'el contador cuenta un emoji como uno (400/400)');
  await p.fill(`${F} textarea[name=descripcion]`, `${desc}x`);
  ok((await texto(p, `${F} [data-ng-contador]`)) === '401/400' && Boolean(await p.$(`${F} .a-ng-contador-mas`)), 'y se pone rojo al pasarse');
  await p.fill(`${F} textarea[name=descripcion]`, desc);
  await p.fill(`${F} input[name=direccion]`, 'Carrera 2 # 4-10');
  await p.click(`${F} .a-ng-terminos`, { position: { x: 13, y: 14 } });

  // e) El pin lejos del municipio escogido: pregunta antes de mandar.
  await p.selectOption(`${F} select[name=municipio]`, 'taxicun-el-rosal');
  ok(/Llevamos el mapa al centro de El Rosal/.test(await texto(p, `${F} [data-ng-aviso-punto]`)), 'escoger El Rosal a mano lleva el mapa a El Rosal');
  await p.click(`${F} [data-ng-mi-ubicacion]`);
  await p.waitForFunction(() => /el pin quedó donde estás/.test(document.querySelector('.a-panel-ng-form [data-ng-aviso-punto]')?.textContent || ''), null, { timeout: 8000 });
  await p.waitForTimeout(500);
  let i = desde();
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForSelector('.a-modal-capa.a-abierto', { timeout: 5000 })), `con El Rosal y el pin en Facatativá, pregunta antes de mandar${(await p.$('.a-modal-capa')) ? '' : ` (error: «${await errorDe(p, FORM)}»)`}`);
  const pregunta = await texto(p, '.a-modal-capa.a-abierto');
  ok(pregunta.includes('¿Tu negocio queda en El Rosal?') && /a \d+([,.]\d)? km del centro de El Rosal, más cerca de Facatativá/.test(pregunta), `«¿Tu negocio queda en El Rosal?… más cerca de Facatativá» («${pregunta.slice(0, 140)}»)`);
  await p.waitForTimeout(450);
  await foto(p, 'N9-pin-lejos');
  await p.click('.a-modal-capa.a-abierto .a-btn-suave'); // «Revisar»
  await p.waitForSelector('.a-modal-capa', { state: 'detached', timeout: 5000 }).catch(() => {});
  ok(!despues(i, (x) => x.metodo === 'POST').length && /Escoge el municipio donde queda tu negocio/.test(await errorDe(p, FORM)) && Boolean(await p.$(`${F} select[name=municipio].a-invalido`)), '«Revisar»: no manda nada y marca el municipio');
  await p.selectOption(`${F} select[name=municipio]`, 'taxicun-facatativa');

  // f) Registro lento (16,5 s, el servidor guarda al final): la app espera en vez de decir «Sin conexión» a los 15 s.
  srv.crear = 'lento';
  i = desde();
  await p.click(`${F} [data-ng-enviar]`);
  await p.waitForTimeout(400);
  ok(!(await p.$('.a-modal-capa')) && /Enviando/.test(await texto(p, `${F} [data-ng-enviar]`)), 'con el municipio de donde quedó el pin, no pregunta: manda');
  const lento = await intento(p.waitForSelector(`${FORM} [data-ng-listo]`, { timeout: 30000 }));
  const posts = despues(i, (x) => x.metodo === 'POST' && x.ruta === 'mis-negocios');
  const c = posts[0]?.cuerpo || {};
  ok(lento && posts.length === 1 && [...srv.negocios.values()].filter((x) => x.nombre === 'TiendaSol').length === 1, `registro de 16,5 s: espera y queda uno solo (POST: ${posts.length})`);
  ok(Math.abs(c.lat - FACA.latitude) < 0.0002 && Math.abs(c.lng - FACA.longitude) < 0.0002, `«Usar mi ubicación actual» justo después de cambiar el municipio (con el mapa animando) deja el pin donde está la pasajera (${c.lat},${c.lng})`);
  ok(c.nombre === 'TiendaSol' && c.whatsapp === '3105551234' && c.telefono === '6018421234' && c.descripcion === desc && c.municipio === 'taxicun-facatativa', `el POST: sin el invisible, los números pegados en 10 dígitos y la descripción de 400 caracteres (${JSON.stringify({ nombre: c.nombre, whatsapp: c.whatsapp, telefono: c.telefono, desc: [...(c.descripcion || '')].length })})`);
  srv.crear = 'ok';
  await p.click(`${FORM} [data-ng-ver-mios]`);
  await p.waitForSelector(`${MIOS} .a-ng-mio`, { timeout: 8000 });
  await cerrarArriba(p);

  // g) El registro llegó, pero la respuesta no: el reintento lleva la misma llave «solicitud» y no crea otro.
  await p.click(`${LISTA} [data-ng-registrar]`);
  await p.waitForSelector(`${FORM} .a-ng-mapa.leaflet-container`, { timeout: 10000 });
  await p.waitForTimeout(800);
  ok(!(await p.$(`${FORM} [data-ng-maximo]`)), 'con 2 negocios el formulario sigue');
  await p.fill(`${F} input[name=nombre]`, 'Tienda Caída');
  await p.selectOption(`${F} select[name=categoria]`, 'otro');
  await p.fill(`${F} input[name=direccion]`, 'Calle 1 # 1-10');
  await p.fill(`${F} input[name=whatsapp]`, '300 111 2222');
  await p.click(`${F} .a-ng-terminos`, { position: { x: 13, y: 14 } });
  srv.crear = 'abortar';
  i = desde();
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForFunction(() => /Sin conexión/.test(document.querySelector('.a-panel-ng-form [data-error]')?.textContent || ''), null, { timeout: 10000 })), 'la respuesta no llega: «Sin conexión»');
  ok([...srv.negocios.values()].filter((x) => x.nombre === 'Tienda Caída').length === 1, 'pero en el servidor sí quedó guardado');
  srv.crear = 'ok';
  await p.click(`${F} [data-ng-enviar]`);
  ok(await intento(p.waitForSelector(`${FORM} [data-ng-listo]`, { timeout: 10000 })), 'al reintentar: «Tu negocio está en revisión»');
  const intentos = despues(i, (x) => x.metodo === 'POST' && x.ruta === 'mis-negocios');
  ok(intentos.length === 2 && UUID_MIN.test(intentos[0].cuerpo.solicitud || '') && intentos[1].cuerpo.solicitud === intentos[0].cuerpo.solicitud && intentos[0].cuerpo.solicitud !== c.solicitud, 'los dos POST llevan la misma llave «solicitud» (y otra que la del registro anterior)');
  ok([...srv.negocios.values()].filter((x) => x.nombre === 'Tienda Caída').length === 1, 'y queda un solo negocio (sin duplicado)');
  await cerrarArriba(p);

  // h) Con el máximo (3), «Registra tu negocio» avisa al abrir, antes de llenar todo.
  i = desde();
  await p.click(`${LISTA} [data-ng-registrar]`);
  ok(await intento(p.waitForSelector(`${FORM} [data-ng-maximo]`, { timeout: 8000 })), 'con 3 negocios: «Ya tienes 3 negocios» en vez del formulario');
  ok(/Ya tienes 3 negocios/.test(await texto(p, `${FORM} [data-ng-maximo]`)) && !(await p.$(`${FORM} [data-ng-form]`)) && despues(i, (x) => x.metodo === 'GET' && x.ruta === 'mis-negocios').length === 1, 'sin formulario y tras preguntar GET /api/mis-negocios');
  await p.waitForTimeout(450);
  await foto(p, 'N9-maximo');
  await p.click(`${FORM} [data-ng-ver-mios]`);
  ok(await intento(p.waitForSelector(`${MIOS} .a-ng-mio`, { timeout: 8000 })), '«Ver mis negocios» los abre');
  await cerrarArriba(p);

  // i) 404 municipio_desconocido: lo dice, sin «Intentar de nuevo» (daría lo mismo), y queda el selector.
  srv.desconocidos = ['taxicun-madrid'];
  await p.selectOption(`${LISTA} [data-ng-municipio]`, 'taxicun-madrid');
  await p.waitForSelector(`${LISTA} [data-ng-vacio]`, { timeout: 8000 });
  const vacio = await texto(p, `${LISTA} [data-ng-vacio]`);
  ok(vacio.includes('Todavía no hay negocios de Madrid en TaxiCun.') && !(await p.$(`${LISTA} [data-ng-reintentar]`)) && (await p.isVisible(`${LISTA} [data-ng-municipio]`)), `municipio_desconocido: «${vacio}», sin reintentar y con el selector`);
  await foto(p, 'N9-municipio-desconocido');
  srv.desconocidos = [];
  ok(await sinXss(p), 'sin XSS');
  await ctx.close();
}

/* ---------------- 6) a 8) Sin el chip ---------------- */
async function sinChip(etiqueta, { modo = 'ok', revision = false }) {
  console.log(`\n— ${etiqueta}`);
  srv.modo = modo;
  srv.revision = revision;
  const correo = usuario(`marta.${etiqueta.replace(/\W+/g, '').slice(0, 12).toLowerCase()}@correo.test`);
  reiniciarNegocios(correo);
  const { ctx, p } = await contexto(etiqueta);
  await entrarPasajero(p, correo);
  // Con el 404 lento (4 s), mientras llega la respuesta: el chip sigue escondido (antes salía y se alcanzaba a tocar).
  let visto = false;
  for (let t = 0; t < 14; t++) {
    visto ||= Boolean(await p.$('[data-negocios]:not([hidden])'));
    await p.waitForTimeout(250);
  }
  ok(!visto && (await p.$('[data-negocios]')) !== null, modo === '404-lento' ? 'el chip no sale mientras el servidor anterior tarda en responder (3,5 s)' : 'el chip no sale (está en la página, escondido)');
  await p.click('[data-menu]');
  await p.waitForSelector('.a-menu-capa.a-abierto', { timeout: 5000 });
  ok(!(await p.$('.a-menu-capa.a-abierto .a-menu-item:has-text("Negocios")')), 'ni el ítem del menú');
  if (modo === '404-lento') {
    await p.keyboard.press('Escape').catch(() => {});
    await p.waitForTimeout(2000);
    ok(!(await p.$('[data-negocios]:not([hidden])')), 'y cuando llega el 404, sigue escondido');
  }
  ok(pidioNegocios(correo) === modo.startsWith('404'), modo.startsWith('404') ? 'preguntó y el servidor no lo tiene (404)' : 'no le pregunta nada al servidor');
  await ctx.close();
  srv.modo = 'ok';
  srv.revision = false;
}

async function demo() {
  console.log('\n— 8) La demo (sin el modo real)');
  srv.actual = 'demo@correo.test';
  const { ctx, p } = await contexto('negocios-demo');
  await p.goto(`${BASE}taxicun/?e=taxicun-facatativa`);
  await p.waitForSelector('.a-app', { timeout: 30000 });
  await p.waitForTimeout(4000);
  ok((await p.$('[data-negocios]')) === null, 'la demo no tiene el chip');
  ok(!pidioNegocios('demo@correo.test'), 'ni pregunta por los negocios');
  await ctx.close();
}

/* ---------------- 10) En el mapa ---------------- */
const pines = (p) => p.$$eval('.a-mapa [data-lugar]', (xs) => xs.map((x) => x.getAttribute('aria-label')));
async function enElMapa() {
  console.log('\n— 10) Negocios en el mapa');
  const correo = usuario('lina.mapa@correo.test');
  reiniciarNegocios(correo);
  srv.modo = 'ok';
  const { ctx, p } = await contexto('negocios-mapa');
  await entrarPasajero(p, correo);
  await cerrarAvisos(p);
  ok(await intento(p.waitForFunction(() => document.querySelectorAll('.a-mapa [data-lugar]').length >= 4, null, { timeout: 12000 })), 'los negocios publicados salen en el mapa a zoom 16');
  const nombres = await pines(p);
  ok(nombres.length === 4 && nombres.some((x) => x.startsWith('Panadería La Espiga · ')) && nombres.includes(`${XSS} · Tienda`), `cada pin con su nombre y categoría como atributo (${nombres.length})`);
  ok(!(await p.$('.a-mapa [data-lugar] img, .a-mapa [data-lugar] b')) && !(await p.evaluate(() => window.__xss)), 'el nombre raro no arma HTML ni corre nada');
  ok((await p.$$eval('.a-mapa [data-lugar] .a-ng-pin', (xs) => xs.map((x) => x.className))).includes('a-ng-pin a-ng-pin-comida'), 'el pin lleva el ícono de su categoría');
  await foto(p, 'N10-mapa-390');
  // Tocar el pin de la panadería tal como queda al entrar (clic normal: falla si algo lo tapa) → su ficha.
  const pinPan = '.a-mapa [data-lugar][aria-label^="Panadería La Espiga"]';
  await p.click(pinPan, { timeout: 5000 });
  ok(await intento(p.waitForSelector(`${FICHA_P} [data-llevame]`, { timeout: 6000 })), 'tocar el pin abre la ficha del negocio (nada lo tapa)');
  ok((await p.$eval(`${FICHA_P} h2`, (x) => x.textContent)) === 'Panadería La Espiga' && Boolean(await p.$(`${FICHA_P} [data-ng-whatsapp]`)), 'la ficha es la de la panadería, con WhatsApp');
  await foto(p, 'N10-ficha-desde-mapa-390');
  await cerrarArriba(p);
  // Alejar el mapa (rueda) → sin pines; acercarlo → vuelven.
  const caja = await p.$eval('.a-mapa', (x) => { const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 200 }; });
  await p.mouse.move(caja.x, caja.y);
  for (let i = 0; i < 4; i++) {
    await p.mouse.wheel(0, 400);
    await p.waitForTimeout(450);
  }
  ok(await intento(p.waitForFunction(() => !document.querySelector('.a-mapa [data-lugar]'), null, { timeout: 5000 })), 'al alejar el mapa (zoom < 15) los pines se esconden');
  for (let i = 0; i < 4; i++) {
    await p.mouse.wheel(0, -400);
    await p.waitForTimeout(450);
  }
  ok(await intento(p.waitForFunction(() => document.querySelectorAll('.a-mapa [data-lugar]').length >= 4, null, { timeout: 5000 })), 'al acercarlo vuelven');
  // Otra vez la ficha (el pin puede haber quedado fuera de la vista tras el zoom: el toque se le da al pin mismo) → Llévame.
  await p.$eval(pinPan, (x) => x.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await p.waitForSelector(`${FICHA_P} [data-llevame]`, { timeout: 6000 });
  await p.click(`${FICHA_P} [data-llevame]`);
  ok(await intento(p.waitForSelector('.a-app[data-vista="confirmar"]', { timeout: 8000 })), '«Llévame» desde el pin llega a «Confirma tu viaje»');
  await p.waitForTimeout(400);
  ok((await pines(p)).length === 0, 'en «Confirma tu viaje» los pines ya no están');
  await ctx.close();
}

/* ---------------- 11) En la portada sin taxis ---------------- */
async function portadaSinTaxis() {
  console.log('\n— 11) Negocios en la portada sin taxis');
  const correo = usuario('pedro.portada@correo.test');
  reiniciarNegocios('otra@correo.test');
  srv.modo = 'ok';
  srv.reales = ['taxicun-el-rosal'];
  srv.actual = null;
  const { ctx, p } = await contexto('negocios-portada');
  try {
    await p.goto(`${BASE}taxicun/?real=1`);
    ok(await intento(p.waitForFunction(() => /TaxiCun aún no llega a Facatativá/.test(document.querySelector('#elegir')?.innerText || ''), null, { timeout: 20000 })), '«TaxiCun aún no llega a Facatativá»');
    const boton = await p.$('#elegir [data-negocios-portada]');
    ok(Boolean(boton) && (await boton.innerText()).trim() === 'Negocios de Facatativá', 'con el botón «Negocios de Facatativá»');
    await foto(p, 'N11-portada-390');
    await boton.click();
    await p.waitForSelector(`${LISTA} [data-ng-lista] .a-ng-tarjeta`, { timeout: 15000 });
    await p.waitForTimeout(400);
    ok((await p.$eval(`${LISTA} h2`, (x) => x.textContent)) === 'Negocios de Facatativá', 'abre «Negocios de Facatativá» encima de la portada');
    ok((await p.$$(`${LISTA} .a-ng-tarjeta`)).length === 4, 'con los cuatro publicados');
    ok(/Escríbeles o llámalos\.$/.test(await texto(p, `${LISTA} [data-ng-intro]`)), 'el texto no ofrece pedir un taxi');
    ok(!srv.peticiones.some((x) => x.ruta === 'bienvenida' || x.ruta === 'yo') && !(await p.$('.a-mapa')), 'sin montar la app ni pedir la sesión');
    await foto(p, 'N11-lista-390');
    await p.click(`${LISTA} [data-negocio="${PANADERIA.id}"]`);
    await p.waitForSelector(`${FICHA_P} [data-ng-whatsapp]`, { timeout: 6000 });
    ok(!(await p.$(`${FICHA_P} [data-llevame]`)) && /Todavía no hay taxis de TaxiCun en Facatativá/.test(await texto(p, `${FICHA_P} [data-ng-sin-taxis]`)), 'la ficha: WhatsApp, sin «Llévame» y «Todavía no hay taxis de TaxiCun en Facatativá»');
    await foto(p, 'N11-ficha-390');
    await cerrarArriba(p);
    // Registrar: sin sesión pide entrar con el correo.
    await p.click(`${LISTA} [data-ng-registrar]`);
    await p.waitForSelector('.a-panel-ng-entrar.a-abierto [data-ng-entrar-correo]', { timeout: 6000 });
    ok(true, '«Registra tu negocio» sin sesión pide entrar con el correo');
    await p.click('.a-panel-ng-entrar [data-ng-entrar-enviar]');
    ok(/correo válido/.test(await texto(p, '.a-panel-ng-entrar [data-ng-entrar-error]')), 'sin correo: lo pide');
    await p.fill('.a-panel-ng-entrar [data-ng-entrar-correo]', correo);
    await p.click('.a-panel-ng-entrar [data-ng-entrar-enviar]');
    ok(/acepta los términos/.test(await texto(p, '.a-panel-ng-entrar [data-ng-entrar-error]')), 'sin los términos: los pide');
    await p.check('.a-panel-ng-entrar [data-ng-entrar-terminos]');
    await foto(p, 'N11-entrar-390');
    await p.click('.a-panel-ng-entrar [data-ng-entrar-enviar]');
    await p.waitForSelector('.a-panel-ng-entrar [data-ng-entrar-codigo]:not([hidden]) .a-casillas-6 input', { timeout: 6000 });
    ok(srv.peticiones.some((x) => x.ruta === 'auth/codigo' && x.cuerpo?.correo === correo), 'pide el código (POST /api/auth/codigo)');
    await p.waitForTimeout(300);
    await p.click('.a-panel-ng-entrar .a-casillas-6 input >> nth=0');
    await p.keyboard.type(CODIGO, { delay: 30 });
    ok(await intento(p.waitForSelector('.a-panel.a-panel-ng-form.a-abierto', { timeout: 8000 })), 'con el código, entra y abre el formulario «Registra tu negocio»');
    ok(Boolean(await p.evaluate(() => localStorage.getItem('taxicun.token'))), 'la sesión queda guardada (la misma de la app)');
    await foto(p, 'N11-formulario-390');
    // Cerrar todo: la capa se quita.
    for (let i = 0; i < 4 && (await p.$('.a-panel.a-abierto')); i++) await cerrarArriba(p);
    ok(await intento(p.waitForFunction(() => !document.querySelector('.tc-ng-portada'), null, { timeout: 5000 })), 'al cerrar los paneles, la capa se quita');
    // Un negocio de El Rosal (que SÍ atiende): la ficha ofrece abrir la app de El Rosal.
    const rosal = negocio({ municipio: 'taxicun-el-rosal', nombre: 'Asadero del Parque', categoria: 'comida', direccion: 'Calle 4 # 5-10', lat: 4.8527, lng: -74.2606, whatsapp: '3009876543' });
    srv.negocios.set(rosal.id, rosal);
    await p.click('#elegir [data-negocios-portada]');
    await p.waitForSelector(`${LISTA} [data-ng-municipio]`, { timeout: 15000 });
    await p.waitForTimeout(400);
    await p.selectOption(`${LISTA} [data-ng-municipio]`, 'taxicun-el-rosal');
    await p.waitForSelector(`${LISTA} [data-negocio="${rosal.id}"]`, { timeout: 8000 });
    await p.click(`${LISTA} [data-negocio="${rosal.id}"]`);
    await p.waitForSelector(`${FICHA_P} [data-ng-con-taxis]`, { timeout: 6000 });
    const conTaxis = await texto(p, `${FICHA_P} [data-ng-con-taxis]`);
    ok(/En El Rosal sí hay taxis de TaxiCun/.test(conTaxis) && /Pedir taxi en El Rosal/.test(conTaxis) && !(await p.$(`${FICHA_P} [data-ng-sin-taxis]`)), 'negocio de un municipio que SÍ atiende: «En El Rosal sí hay taxis…» y «Pedir taxi en El Rosal»');
    await foto(p, 'N11-ficha-con-taxis-390');
    await p.click(`${FICHA_P} [data-ng-abrir-taxis]`);
    ok(await intento(p.waitForFunction(() => window.CT_EMPRESA === 'taxicun-el-rosal' && new URLSearchParams(location.search).get('e') === 'taxicun-el-rosal', null, { timeout: 20000 })), '«Pedir taxi en El Rosal» abre la app de El Rosal (no la de Facatativá con que cargó «Negocios»)');
    srv.negocios.delete(rosal.id);
  } finally {
    srv.reales = ['taxicun-facatativa'];
    await ctx.close();
  }
}

try {
  // SOLO=portada: solo el caso 11.
  if (process.env.SOLO === 'portada') {
    await portadaSinTaxis();
    throw new Error('solo el caso 11 (SOLO=portada)');
  }
  // SOLO=mapa: solo el caso 10 (para ir rápido mientras se trabaja en los pines).
  if (process.env.SOLO === 'mapa') {
    await enElMapa();
    throw new Error('solo el caso 10 (SOLO=mapa)');
  }
  await facatativa();
  await enElMapa();
  await portadaSinTaxis();
  await angosta();
  await sinChip('6) Servidor anterior (404)', { modo: '404' });
  await sinChip('6b) Servidor anterior con un 404 lento', { modo: '404-lento' });
  await arreglos();
  await sinChip('7) Modo revisor (bienvenida revision)', { revision: true });
  await demo();
} catch (e) {
  ok(false, `la prueba se detuvo: ${e.message.split('\n')[0]}`);
} finally {
  ok(errores.length === 0, `sin errores de JavaScript${errores.length ? `: ${errores.slice(0, 4).join(' | ')}` : ''}`);
  await b.close();
}
console.log(`\n${fallas ? 'FALLÓ' : 'PASÓ'}: ${bien} ✔, ${fallas} ✘ · capturas en ${DIR}`);
process.exitCode = fallas ? 1 : 0;
