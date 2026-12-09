// App única TaxiCun: escoge la cooperativa (por el enlace del sticker, la
// elección guardada o el GPS) y después carga el núcleo con esa cooperativa y el
// diseño que ella eligió. No importa el núcleo antes de saber cuál es: el núcleo
// lee window.CT_EMPRESA al cargar. plataforma.js sí se puede (no depende de la ficha).
//
// En MODO_REAL (app de las tiendas, o ?real=1) solo cuentan las cooperativas que ya
// trabajan con el servidor («real»: true); si es una sola, se abre directo, sin pedir el
// GPS en la carga (el permiso se pide después, en el mapa).
//
// Fase 2 del panel (pedido de Oscar, 3-oct): en modo real, cuáles atienden de verdad lo dice el
// SERVIDOR (GET /api/empresas/indice: el mismo índice, armado con la base), no el archivo estático. El servidor pone
// «real» solo si la cooperativa pasa las compuertas: activa en el panel, con zona y tarifas
// publicadas y al menos un conductor aprobado. Una activa a la que le falta algo viene con
// «pronto»: sigue siendo demo para la app (no se abre ni cuenta para el GPS) y en la lista sale
// como «Pronto». De la respuesta solo se toman «real» y «pronto» de los ids que ya están en el
// índice de la web (nombres, íconos y centros siguen saliendo del archivo, S30). Si el servidor
// no responde bien (0.5.0 no tiene la ruta, sin red), queda el «real» del archivo, como hoy.
// Las demos (sin ?real=1) no preguntan nada al servidor.
import { MODO_REAL, URL_API, posicion } from '../nucleo/plataforma.js';
// Enlaces seguros (S30): no depende de la ficha, se puede cargar antes de escoger.
import { urlInterna } from '../nucleo/enlaces.js';
// La cooperativa escogida a mano (4-nov-2026): tampoco depende de la ficha. La app del pasajero la respeta mientras la
// persona siga donde la escogió; si no, cambia sola a la del municipio donde está (disenos/a/pasajero.js).
import { anotarEscogida, olvidarEscogida } from '../nucleo/lejos.js';

const RAIZ = new URL('../', import.meta.url);
// El modo real guarda su elección aparte: no cambia lo que abre la demo en este navegador.
const CLAVE = MODO_REAL ? 'taxicun.real.empresa' : 'taxicun.empresa';

const $ = (id) => document.getElementById(id);
const escapar = (t = '') => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Color de la cooperativa (va en CSS): solo #rgb o #rrggbb; si no, el verde de siempre.
const colorSeguro = (c) => (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(c ?? '')) ? c : '#0A5C33');

function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(s));
}

// Mientras se espera el GPS (y su diálogo de permiso), el aviso de «No pudimos cargar»
// de la página no cuenta el tiempo (ver plantillas/_raiz/taxicun/index.html).
async function ubicacion(espera = 8000) {
  const carga = $('carga');
  if (carga) carga.dataset.espera = 'gps';
  try {
    const p = await posicion({ precisa: false, espera, edad: 5 * 60 * 1000 });
    return { lat: p.lat, lng: p.lng };
  } catch {
    return null;
  } finally {
    if (carga) delete carga.dataset.espera;
  }
}

function texto(t) {
  const el = $('carga-texto');
  if (el) el.textContent = t;
}

async function leerIndice() {
  const r = await fetch(new URL('empresas/indice.json', RAIZ), { cache: 'no-cache' });
  if (!r.ok) throw new Error('No se pudo cargar la lista de cooperativas');
  return (await r.json()).cooperativas || [];
}

// Modo real: { id → { real, pronto } } de GET /api/empresas/indice, o null si no se pudo (se usa el archivo).
// Sin sesión ni cookies: es pública y no dice nada de la persona.
const ESPERA_INDICE_MS = 6000;
async function enServicioSegunServidor() {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA_INDICE_MS);
  try {
    const r = await fetch(new URL('empresas/indice', URL_API), {
      cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' }, signal: control.signal,
    });
    if (!r.ok) return null;
    const d = await r.json();
    const lista = Array.isArray(d?.cooperativas) ? d.cooperativas : null;
    if (!lista?.length) return null;
    const mapa = new Map();
    for (const c of lista) {
      if (!c || typeof c.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(c.id)) continue;
      const real = c.real === true;
      mapa.set(c.id, { real, pronto: !real && (c.pronto === true || c.estado === 'pronto') });
    }
    return mapa.size ? mapa : null;
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

// Modo real: la lista del archivo con «real» y «pronto» del servidor (si respondió).
function conEstadoDelServidor(lista, servidor) {
  if (!servidor) return lista.map((c) => ({ ...c, real: c.real === true, pronto: false }));
  return lista.map((c) => {
    const s = servidor.get(c.id);
    return { ...c, real: Boolean(s?.real), pronto: Boolean(s?.pronto) };
  });
}

// Modo real: las que atienden de verdad y las que aparecen en la lista como «Pronto» (no se abren).
// TaxiCun abierto (8-dic-2026): los municipios abiertos («TaxiCun <municipio>», "abierta": true en el índice) atienden
// cuando tienen su primer conductor aprobado. Al pasajero solo le salen los que ya atienden (no 116 «Pronto»); al
// conductor, todos (así se registra el primero de cada municipio).
let REALES = [];
let PRONTO = [];
let ABIERTO = false; // el índice trae municipios de TaxiCun abierto
let MUNICIPIOS = []; // con TaxiCun abierto: todos (los que atienden y los abiertos), para saber en cuál está la persona
let VERSION_WEB = '';
// 9-dic-2026: la empresa con la que «Negocios» de la portada cargó el núcleo (nucleo/config.js se evalúa una sola vez por
// página): si después la persona abre otra, se recarga la página con esa.
let NUCLEO_DE = null;

// Por GPS: la empresa del municipio más cercano. Si en ese municipio hay más de
// una empresa en TaxiCun, devuelve todas para que la persona escoja.
// Con TaxiCun abierto, el municipio donde está la persona sale de TODOS (el centro más cercano de los 116); antes, de
// los que atienden, y El Rosal (radio 12 km) se quedaba con quien estaba en Facatativá (a 11 km). Si en ese municipio
// nadie atiende todavía: { fuera: <municipio> }.
function porUbicacion(lista, pos) {
  const cerca = masCercana(ABIERTO && MUNICIPIOS.length ? MUNICIPIOS : lista, pos);
  if (!cerca || cerca.d > (cerca.c.radioKm || 9)) return null;
  const mismas = lista.filter((c) => c.pueblo === cerca.c.pueblo);
  if (!mismas.length) return { fuera: cerca.c.pueblo };
  return mismas.length > 1 ? { varias: mismas, pueblo: cerca.c.pueblo } : { una: mismas[0] };
}

function masCercana(lista, pos) {
  let mejor = null;
  for (const c of lista) {
    if (!c.centro) continue;
    const d = distanciaKm(pos, c.centro);
    if (!mejor || d < mejor.d) mejor = { c, d };
  }
  return mejor;
}

export async function iniciarTaxiCun({ rol = 'pasajero', version = '' } = {}) {
  VERSION_WEB = version;
  // Modo real: el índice del servidor se pide a la vez que el archivo (no demora la carga).
  const delServidor = MODO_REAL ? enServicioSegunServidor() : null;
  let lista;
  try {
    lista = await leerIndice();
  } catch {
    texto('No pudimos cargar TaxiCun. Revisa tu conexión.');
    return;
  }
  if (MODO_REAL) {
    const todas = conEstadoDelServidor(lista, await delServidor);
    PRONTO = todas.filter((c) => !c.real && c.pronto && !c.abierta);
    REALES = todas.filter((c) => c.real);
    ABIERTO = todas.some((c) => c.abierta === true);
    MUNICIPIOS = todas.filter((c) => c.real || c.abierta === true);
    lista = rol === 'conductor' ? todas.filter((c) => c.real || c.abierta === true) : REALES;
    if (!lista.length) {
      // Todavía ningún municipio tiene taxis aprobados (al pasajero) o el índice no trae ninguno (al conductor).
      return sinTaxisTodavia(rol);
    }
    // Una sola cooperativa real: directo, sin GPS en la carga. Con TaxiCun abierto, no: al pasajero de otro municipio le
    // abriría la de un pueblo lejano; va por el GPS (y si está lejos, «TaxiCun aún no llega a tu municipio»).
    if (lista.length === 1 && !ABIERTO) return abrir(lista[0], { rol, version, unica: true });
  }
  const p = new URLSearchParams(location.search);
  const valida = (id) => lista.find((c) => c.id === id);

  if (p.get('elegir')) return mostrarLista(lista, { rol, version, motivo: 'elegir' });

  // 1) Enlace con la cooperativa (sticker QR, «Pedir taxi» de su web). Con ?desde=<id> (modo real): la app del pasajero
  //    cambió sola de municipio y viene de esa; allá se avisa «Estás en…» con «Volver a…». Con ?escogida=1: la escogió la
  //    persona (p. ej. movió el punto a ese municipio): no se devuelve sola mientras siga donde la escogió.
  const pedida = valida((p.get('e') || '').toLowerCase());
  if (pedida) {
    const desde = MODO_REAL ? valida((p.get('desde') || '').toLowerCase()) : null;
    if (MODO_REAL && rol === 'pasajero' && p.get('escogida') === '1') anotarEscogida(pedida.id);
    return abrir(pedida, { rol, version, desde: desde && desde.id !== pedida.id ? desde : null });
  }
  // 2) La que la persona escogió a mano.
  const guardada = valida(localStorage.getItem(CLAVE) || '');
  if (guardada) return abrir(guardada, { rol, version });
  // 3) Por GPS: la cooperativa del municipio donde está.
  // TaxiCun abierto con una sola que atiende: sin GPS o fuera de Cundinamarca, se abre esa, como antes (la app avisa
  // «Todavía no llegamos a tu zona» con «Avísame cuando llegue»); en otro municipio de Cundinamarca, «TaxiCun aún no
  // llega a <municipio>».
  const una = MODO_REAL && ABIERTO && lista.length === 1 ? lista[0] : null;
  texto('Buscando tu municipio…');
  const pos = await ubicacion();
  if (!pos) return una ? abrir(una, { rol, version, unica: true }) : mostrarLista(lista, { rol, version, motivo: 'sin-gps' });
  const r = porUbicacion(lista, pos);
  if (r?.una) return abrir(r.una, { rol, version, porGps: true, unica: Boolean(una) });
  if (r?.varias) return mostrarLista(r.varias, { rol, version, motivo: 'varias', pos, pueblo: r.pueblo, todas: lista });
  if (una && !r) return abrir(una, { rol, version, unica: true });
  return mostrarLista(lista, { rol, version, motivo: 'fuera', pos, pueblo: r?.fuera || '' });
}

// TaxiCun abierto: todavía no hay taxis aprobados en ningún municipio. Al pasajero se le dice y se le ofrece el enlace para
// los taxistas (que se registren es lo que abre su municipio).
function sinTaxisTodavia(rol) {
  const carga = $('carga');
  if (carga) carga.dataset.espera = 'fin';
  if (rol === 'conductor') {
    texto('TaxiCun aún no está disponible. Inténtalo más tarde.');
    return;
  }
  $('carga').classList.add('oculta');
  const caja = $('elegir');
  caja.innerHTML = `
    <header class="tc-elegir-cabeza">
      <img src="${new URL('img/taxicun/logo-blanco.svg', RAIZ).href}" alt="TaxiCun" width="200" height="50">
      <h1 tabindex="-1">TaxiCun está llegando a tu municipio</h1>
      <p>Todavía no hay taxis registrados cerca de ti. Apenas los taxistas de tu municipio se registren, los verás aquí.</p>
    </header>
    <a class="tc-boton" href="${new URL('taxicun/conductor/', RAIZ).href}">¿Eres taxista? Regístrate gratis</a>
    <button type="button" class="tc-boton tc-boton-negocios" data-negocios-portada>Negocios cerca de ti</button>
    <p class="tc-elegir-pie">TaxiCun · desarrollada por interOS</p>`;
  caja.hidden = false;
  caja.querySelector('[data-negocios-portada]')?.addEventListener('click', (e) => abrirNegociosPortada({ boton: e.currentTarget }));
  caja.querySelector('h1')?.focus({ preventScroll: true });
}

// 9-dic-2026 (Oscar: que «Negocios» salga también donde todavía no hay taxis): la misma pantalla de la app
// (disenos/a/negocios.js) encima de la portada, sin montar la app ni conectarse a los taxis: la lista del municipio, la
// ficha con WhatsApp y Llamar (sin «Llévame»), «Registra tu negocio» y «Mis negocios» (entrando con el correo). Se carga
// con la ficha del municipio abierto donde está la persona («TaxiCun <municipio>»): su nombre y su centro.
let negociosPortada = false;
async function abrirNegociosPortada({ pueblo = '', pos = null, boton = null } = {}) {
  if (negociosPortada) return;
  negociosPortada = true;
  const textoBoton = boton?.textContent;
  if (boton) {
    boton.disabled = true;
    boton.textContent = 'Abriendo…';
  }
  try {
    const abiertas = MUNICIPIOS.filter((c) => c.abierta === true && c.centro);
    if (!pueblo && !pos) pos = await ubicacion(8000);
    let muni = pueblo ? abiertas.find((c) => c.pueblo === pueblo) : null;
    if (!muni && pos) muni = masCercana(abiertas, pos)?.c || null;
    muni = muni || NUCLEO_DE && abiertas.find((c) => c.id === NUCLEO_DE) || abiertas[0];
    if (!muni) return;
    // El núcleo se evalúa una vez por página: la primera empresa con que se carga es la que queda.
    if (!NUCLEO_DE) {
      NUCLEO_DE = muni.id;
      window.CT_EMPRESA = muni.id;
    }
    const N = await import(new URL('nucleo/index.js', RAIZ).href);
    await cargarCssDiseno(`disenos/a/pasajero.css?v=${VERSION_WEB}`);
    const { abrirNegocios } = await import(new URL('disenos/a/negocios.js', RAIZ).href);
    const cont = document.createElement('div');
    cont.className = 'a-app tc-ng-portada';
    document.body.append(cont);
    const donde = pos ? { lat: pos.lat, lng: pos.lng } : null;
    abrirNegocios({
      N, app: cont, cliente: N.negocios.crearNegocios({ urlApi: N.URL_API }),
      // conTaxis / abrirTaxis: si la persona mira los negocios de un municipio que SÍ atiende, la ficha ofrece abrir esa app.
      ctx: () => ({
        puedePedir: false, sinTaxis: true, pedirA: null,
        conTaxis: (nombre) => REALES.some((c) => c.pueblo === nombre),
        abrirTaxis: (nombre) => {
          const coop = REALES.find((c) => c.pueblo === nombre);
          if (coop) abrir(coop, { rol: 'pasajero', version: VERSION_WEB });
        },
      }),
      desde: () => donde, gps: () => donde, avisos: null,
    });
    // Al cerrar el último panel (o aviso), se quita la capa y se puede volver a abrir.
    const vigia = new MutationObserver(() => {
      if (cont.querySelector('.a-panel, .a-modal-capa')) return;
      vigia.disconnect();
      cont.remove();
      negociosPortada = false;
    });
    vigia.observe(cont, { childList: true });
    if (boton) boton.textContent = textoBoton;
    if (boton) boton.disabled = false;
    return;
  } catch (e) {
    console.error(e);
  }
  negociosPortada = false;
  if (boton) {
    boton.disabled = false;
    boton.textContent = textoBoton;
  }
}

// La hoja de estilos del diseño A (los paneles de «Negocios»), una vez; con tope de 6 s.
let cssDiseno = null;
function cargarCssDiseno(ruta) {
  if (cssDiseno) return cssDiseno;
  cssDiseno = new Promise((listo) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL(ruta, RAIZ).href;
    css.addEventListener('load', listo, { once: true });
    css.addEventListener('error', listo, { once: true });
    setTimeout(listo, 6000);
    document.head.appendChild(css);
  });
  return cssDiseno;
}

async function abrir(coop, { rol, version, porGps = false, unica = false, desde = null }) {
  // En modo real se guarda siempre la elección (también la del GPS o la del enlace):
  // así cada arranque de la app no vuelve a esperar el GPS.
  if (MODO_REAL) localStorage.setItem(CLAVE, coop.id);
  // «Negocios» de la portada ya cargó el núcleo con otra empresa: se abre de cero, con la escogida.
  if (NUCLEO_DE && NUCLEO_DE !== coop.id) {
    const u = new URL(location.href);
    u.searchParams.set('e', coop.id);
    u.searchParams.delete('elegir');
    location.replace(u.href);
    return;
  }
  $('elegir').hidden = true;
  $('carga').classList.remove('oculta');
  texto(`${coop.pueblo} · ${coop.nombre}`);
  document.documentElement.style.setProperty('--tc-cooperativa', colorSeguro(coop.color));
  // La URL guarda la cooperativa: al recargar o compartir abre la misma.
  const u = new URL(location.href);
  u.searchParams.set('e', coop.id);
  u.searchParams.delete('elegir');
  // «Estás en…» sale una vez: al recargar o compartir el enlace ya no.
  u.searchParams.delete('desde');
  u.searchParams.delete('escogida');
  history.replaceState(null, '', u);

  window.CT_EMPRESA = coop.id;
  const N = await import(new URL('nucleo/index.js', RAIZ).href);
  const p = new URLSearchParams(location.search);
  if (p.get('movil')) N.perfil.guardarReferido(p.get('movil'));
  const d = N.perfil.disenoElegido();
  document.documentElement.dataset.diseno = d;
  document.documentElement.dataset.taxicun = '1';
  const archivo = rol === 'conductor' ? 'conductor' : 'pasajero';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL(`disenos/${d}/${archivo}.css?v=${version}`, RAIZ).href;
  // 8-dic-2026 (Oscar: el mapa en blanco al abrir la app después de mucho tiempo sin usarla): el diseño se monta cuando
  // su hoja de estilos YA cargó (con su @import). Si el mapa se armaba antes, Leaflet veía la caja sin posición y le ponía
  // «position: relative» en línea; al llegar el CSS la caja quedaba en 0 de alto para siempre. Con el caché frío (días
  // sin abrir) el CSS llegaba después del JS. Tope de 6 s: si la hoja no llega, se sigue igual.
  const cssListo = new Promise((listo) => {
    css.addEventListener('load', listo, { once: true });
    css.addEventListener('error', listo, { once: true });
    setTimeout(listo, 6000);
  });
  document.head.appendChild(css);
  try {
    const [{ montar }] = await Promise.all([import(new URL(`disenos/${d}/${archivo}.js?v=${version}`, RAIZ).href), cssListo]);
    // unica: modo real con una sola cooperativa (no hay «Cambiar de municipio»). otras: las demás que
    // atienden de verdad (para cambiar sola a la del municipio donde está la persona y para «Aquí te atiende…» cuando
    // el punto queda en su municipio). desde: la de antes, si la app cambió sola de municipio.
    await montar($('app'), {
      N, diseno: d, vitrina: false,
      taxicun: MODO_REAL ? { porGps, cooperativa: coop, unica, otras: REALES.filter((c) => c.id !== coop.id), desde } : { porGps, cooperativa: coop },
    });
  } catch (e) {
    console.error(e);
    $('app').innerHTML = `<p class="tc-error">No se pudo abrir TaxiCun para ${escapar(coop.nombre)}. ${escapar(e.message || '')}</p>`;
  }
  $('carga').classList.add('oculta');
  setTimeout(() => $('carga')?.remove(), 450);
  N.registrarServiceWorker();
}

function mostrarLista(lista, { rol, version, motivo, pos = null, pueblo = '', todas = lista }) {
  $('carga').classList.add('oculta');
  const caja = $('elegir');
  const ordenadas = [...lista].sort((a, b) => (pos ? distanciaKm(pos, a.centro) - distanciaKm(pos, b.centro) : a.pueblo.localeCompare(b.pueblo, 'es')));
  const mensajes = {
    elegir: ['¿En qué municipio estás?', 'Escoge tu municipio y te mostramos la cooperativa de taxis de ahí.'],
    'sin-gps': ['¿En qué municipio estás?', 'No pudimos ver tu ubicación. Escoge tu municipio o activa la ubicación.'],
    fuera: [`TaxiCun aún no llega a ${pueblo || 'tu municipio'}`, 'Por ahora estamos en estos municipios de Cundinamarca. Si vas para alguno, escógelo.'],
    varias: [`¿Con quién pides tu taxi en ${pueblo}?`, `En ${pueblo} hay ${lista.length} empresas de taxis en TaxiCun. Escoge una; la puedes cambiar después en el menú.`],
  };
  const varias = motivo === 'varias';
  const [titulo, detalle] = mensajes[motivo] || mensajes.elegir;
  // Modo real: las activas que aún no atienden (les falta zona, tarifas o conductores) salen al
  // final como «Pronto», sin poder abrirlas. No en «¿Con quién pides…?» (solo las de ese pueblo).
  const pronto = MODO_REAL && !varias ? [...PRONTO].sort((a, b) => a.pueblo.localeCompare(b.pueblo, 'es')) : [];
  caja.innerHTML = `
    <header class="tc-elegir-cabeza">
      <img src="${new URL('img/taxicun/logo-blanco.svg', RAIZ).href}" alt="TaxiCun" width="200" height="50">
      <h1 tabindex="-1">${escapar(titulo)}</h1>
      <p>${escapar(detalle)}</p>
      ${rol === 'conductor' ? '<p class="tc-rol">App del conductor</p>' : ''}
    </header>
    <button type="button" class="tc-boton tc-boton-ubicacion" data-ubicacion>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/></svg>Usar mi ubicación
    </button>
    <ul class="tc-lista">
      ${ordenadas.map((c) => `
        <li><button type="button" data-id="${escapar(c.id)}" style="--c:${escapar(colorSeguro(c.color))}">
          <img src="${escapar(urlInterna(c.icono, RAIZ))}" alt="" width="48" height="48">
          <span class="tc-lista-texto">${varias
            ? `<b>${escapar(c.nombre)}</b><small>${escapar(c.razonSocial || c.pueblo)}</small>`
            : `<b>${escapar(c.pueblo)}</b><small>${escapar(c.nombre)}${pos && c.centro ? ` · a ${Math.round(distanciaKm(pos, c.centro))} km` : ''}</small>`}</span>
          ${c.estado === 'propuesta' && !MODO_REAL ? '<span class="tc-demo">Demo</span>' : ''}
          <svg class="tc-flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
        </button></li>`).join('')}
      ${pronto.map((c) => `
        <li><div class="tc-pronto" style="--c:${escapar(colorSeguro(c.color))}" aria-disabled="true">
          <img src="${escapar(urlInterna(c.icono, RAIZ))}" alt="" width="48" height="48">
          <span class="tc-lista-texto"><b>${escapar(c.pueblo)}</b><small>${escapar(c.nombre)} · muy pronto en TaxiCun</small></span>
          <span class="tc-demo tc-chip-pronto">Pronto</span>
        </div></li>`).join('')}
    </ul>
    ${varias ? '<button type="button" class="tc-enlace" data-todas>Ver todos los municipios</button>' : ''}
    ${MODO_REAL && ABIERTO && rol === 'pasajero' && motivo === 'fuera' ? `<button type="button" class="tc-boton tc-boton-negocios" data-negocios-portada>${escapar(pueblo ? `Negocios de ${pueblo}` : 'Negocios cerca de ti')}</button>` : ''}
    ${MODO_REAL && ABIERTO && rol === 'pasajero' && motivo === 'fuera' ? `<a class="tc-enlace" data-taxistas href="${new URL('taxicun/conductor/', RAIZ).href}">¿Eres taxista en tu municipio? Regístrate gratis</a>` : ''}
    <p class="tc-elegir-pie">TaxiCun · desarrollada por interOS</p>`;
  caja.hidden = false;
  caja.querySelector('[data-todas]')?.addEventListener('click', () => mostrarLista(todas, { rol, version, motivo: 'elegir', pos }));
  caja.querySelector('[data-negocios-portada]')?.addEventListener('click', (e) => abrirNegociosPortada({ pueblo, pos, boton: e.currentTarget }));
  caja.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
    const coop = lista.find((c) => c.id === b.dataset.id);
    localStorage.setItem(CLAVE, coop.id);
    if (MODO_REAL && rol === 'pasajero') anotarEscogida(coop.id, pos);
    abrir(coop, { rol, version });
  }));
  caja.querySelector('[data-ubicacion]').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    e.currentTarget.lastChild.textContent = 'Buscando…';
    localStorage.removeItem(CLAVE);
    if (MODO_REAL && rol === 'pasajero') olvidarEscogida();
    const nueva = await ubicacion(10000);
    if (!nueva) return mostrarLista(lista, { rol, version, motivo: 'sin-gps' });
    const r = porUbicacion(todas, nueva);
    if (r?.una) return abrir(r.una, { rol, version, porGps: true });
    if (r?.varias) return mostrarLista(r.varias, { rol, version, motivo: 'varias', pos: nueva, pueblo: r.pueblo, todas });
    mostrarLista(todas, { rol, version, motivo: 'fuera', pos: nueva, pueblo: r?.fuera || '' });
  });
  // El foco va al título (lo anuncia el lector de pantalla) y no al primer municipio:
  // en el celular, el anillo del foco hacía parecer que ese municipio ya estaba escogido.
  caja.querySelector('h1')?.focus({ preventScroll: true });
}
