// «Negocios» del pasajero — diseño A, solo modo real (ni las demos de la web ni el modo revisor de las tiendas lo muestran,
// igual que «¿Qué hacer?»). Pedido de Oscar (8-dic-2026): «que cualquier negocio se pueda registrar y cualquier persona lo
// pueda ver, pedir a domicilio… en la app de TaxiCun crear la opción de registrar comercio». Servidor 0.22.0; la lógica
// sin DOM está en nucleo/negocios.js (N.negocios) y las llamadas con sesión en nucleo/servidor.js.
//  - «Negocios de <municipio>»: los publicados por interOS, con chips por categoría y tarjetas (foto, nombre, categoría,
//    distancia, «A domicilio»); la ficha trae la foto, la descripción, la dirección, el horario y los botones «WhatsApp»,
//    «Llamar» y «Llévame» (abre «Confirma tu viaje» con ese destino, como «¿Qué hacer?»).
//  - «Registra tu negocio»: nombre, categoría, municipio, descripción, dirección, el PUNTO en un mapa pequeño (pin fijo al
//    centro: la persona mueve el mapa; arranca en su punto de recogida o su GPS, con «Usar mi ubicación actual»),
//    WhatsApp y teléfono (al menos uno), horario, «Hago domicilios», la foto (achicada en el celular) y los términos.
//    Queda «En revisión»: interOS lo revisa antes de publicarlo.
//  - «Mis negocios»: el estado de cada uno (En revisión, Publicado, No publicado o Retirado, con el motivo), editar (con la
//    versión: si cambió en otro lado, 409 → se recarga y se avisa; guardar sin cambios lo dice), cambiar la foto y borrar
//    (con confirmación). Uno retirado no se edita ni se borra.
// Lo que llega del servidor se pinta SOLO con textContent, value o atributos ya validados (S30): aquí no hay HTML armado
// con esos datos. Los enlaces de WhatsApp y de llamada los arma nucleo/negocios.js solo con dígitos validados.
import { el, icono, abrirPanel, modal, casillasCodigo } from './ui.js';
import * as EM from './empresa.js';
import { valorTaxi, lugarDe } from './que-hacer.js';

// Íconos por categoría (los trazos de ui.js).
const ICONO_NG = {
  comida: 'cubiertos', tienda: 'tienda', drogueria: 'pastilla', ferreteria: 'herramienta', belleza: 'chispa',
  salud: 'salud', hospedaje: 'cama', servicios: 'personas', otro: 'tienda',
};
const FACTOR_RUTA = 1.35; // la línea recta se queda corta (el mismo factor de «¿Qué hacer?»)
const LADO_FOTO = 1200; // la foto del negocio se achica en el celular a este lado mayor

// Nodo con atributos y texto (o hijos). Nunca innerHTML con datos.
function h(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'clase') n.className = v;
    else if (k === 'texto') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const x of hijos.flat()) if (x !== null && x !== undefined && x !== false) n.append(x);
  return n;
}
// Ícono fijo (trazo propio, sin datos del servidor).
const ico = (nombre, tam = 18) => el(icono(nombre, { tam }));
const chipDomicilio = () => h('span', { clase: 'a-ng-domicilio', 'data-ng-domicilio': '' }, ico('caja', 14), h('span', { texto: 'A domicilio' }));

// Miniatura o foto: la imagen (dirección ya validada) o el ícono de la categoría si no hay o no carga.
function foto(n, url, clase) {
  const caja = h('span', { clase });
  const icono_ = () => h('span', { clase: 'a-ng-sin-foto', 'aria-hidden': 'true' }, ico(ICONO_NG[n.categoria] || 'tienda', clase.includes('mini') ? 26 : 36));
  if (!url) {
    caja.classList.add('a-ng-foto-vacia');
    caja.append(icono_());
    return caja;
  }
  const img = h('img', { alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => {
    caja.classList.add('a-ng-foto-vacia');
    img.replaceWith(icono_());
  }, { once: true });
  img.src = url;
  caja.append(img);
  return caja;
}

// La foto de un negocio del dueño: la pública si está publicado; si no, la del dueño (con la sesión, como blob:).
function fotoMia(N, n, clase, urls) {
  const caja = foto(n, n.fotoUrl, clase);
  if (n.fotoUrl || !n.foto) return caja;
  N.servidor.fotoMiNegocio(n.id).then((blob) => {
    if (!blob || !caja.isConnected) return;
    const url = URL.createObjectURL(blob);
    urls.push(url);
    caja.replaceWith(foto(n, url, clase));
  }).catch(() => {});
  return caja;
}

/**
 * Abre «Negocios de <municipio>».
 *  N, app: los de siempre. cliente: N.negocios.crearNegocios(...). ctx: () => ctx() del pasajero (puedePedir, pedirA).
 *  desde(): el punto de recogida (distancia y taxi). gps(): la posición del GPS de verdad o null. avisos: los del pasajero.
 */
export function abrirNegocios({ N, app, cliente, ctx, desde, gps, avisos }) {
  const c = {
    N, G: N.negocios, S: N.servidor, app, cliente, ctx, desde, gps, avisos,
    municipio: null, // { id, nombre } (el de la lista)
    municipios: [], // los de GET /api/negocios/municipios
  };
  c.nombreMun = (id) => c.municipios.find((m) => m.id === id)?.nombre || (c.municipio?.id === id ? c.municipio.nombre : '');
  c.cargarMunicipios = async () => {
    if (!c.municipios.length) c.municipios = await cliente.municipios().catch(() => []);
    return c.municipios;
  };
  return panelLista(c);
}

/* ---------------- En el mapa principal (9-dic-2026) ---------------- */
// Oscar: «¿si registro un negocio, en el mapa salgo?». Los publicados del municipio salen como pines pequeños en el mapa
// del pasajero (desde zoom 15, solo en el inicio: lo decide pasajero.js con mostrar()); tocar uno abre su ficha, la misma
// de la lista, con WhatsApp, Llamar y Llévame. El pin es HTML fijo por categoría (sin datos); el nombre va como atributo.
export function htmlPinNegocio(categoria) {
  const cat = Object.hasOwn(ICONO_NG, categoria) ? categoria : 'otro';
  return `<span class="a-ng-pin a-ng-pin-${cat}">${icono(ICONO_NG[cat], { tam: 16 })}</span>`;
}

export function negociosEnMapa({ N, m, cliente, app, ctx, desde, gps, avisos }) {
  const G = N.negocios;
  let municipio = null;
  let pedido = 0;
  let cargado = 0;
  async function cargar() {
    const yo = ++pedido;
    cargado = Date.now();
    try {
      if (!municipio) municipio = await cliente.escoger({ empresa: { id: EM.ID, abierta: EM.ABIERTA, pueblo: EM.PUEBLO, centro: N.CENTRO }, posicion: gps() || desde() });
      if (!municipio || yo !== pedido) return;
      const r = await cliente.listar(municipio.id);
      if (yo !== pedido) return;
      const lista = r.negocios.map((n) => ({ ...n, titulo: [n.nombre, G.CATEGORIA_UNA[n.categoria]].filter(Boolean).join(' · ') }));
      m.ponerLugares(lista, {
        html: (x) => htmlPinNegocio(x.categoria),
        alTocar: (x) => abrirFichaNegocio({ N, app, cliente, ctx, desde, gps, avisos }, x, municipio),
      });
    } catch {
      // Sin red, municipio desconocido o servidor anterior: sin pines (se vuelve a intentar en el próximo refrescar).
      cargado = 0;
    }
  }
  return {
    // Pide la lista si no la tiene o tiene más de un minuto (la API y su cliente guardan 60 s).
    refrescar() {
      if (Date.now() - cargado > 60_000) cargar();
    },
    mostrar(si) {
      m.mostrarLugares(si);
    },
  };
}

// La ficha de un negocio fuera de la lista (desde su pin en el mapa).
export function abrirFichaNegocio({ N, app, cliente, ctx, desde, gps, avisos }, n, municipio = null) {
  const c = {
    N, G: N.negocios, S: N.servidor, app, cliente, ctx, desde, gps, avisos,
    municipio, municipios: [],
  };
  c.nombreMun = (id) => (c.municipio?.id === id ? c.municipio.nombre : '');
  c.cargarMunicipios = async () => c.municipios;
  return abrirFicha(c, n, null);
}

/* ---------------- Lista ---------------- */
function panelLista(c) {
  const { N, G, app, cliente, ctx, desde, gps } = c;
  const est = { negocios: [], categoria: 'todos' };
  return abrirPanel(app, {
    titulo: EM.ABIERTA ? `Negocios de ${EM.PUEBLO}` : 'Negocios',
    clase: 'a-panel-ng',
    construir(cuerpo, cerrarLista, panel) {
      const h2 = panel.querySelector('.a-panel-cabeza h2');
      const intro = h('p', { clase: 'a-ng-intro', 'data-ng-intro': '' });
      const selMun = h('select', { 'data-ng-municipio': '', 'aria-label': 'Ver los negocios de otro municipio' });
      const cambiar = h('label', { clase: 'a-ng-mun', hidden: true }, ico('pin', 16), selMun, ico('abajo', 16));
      const registrar = h('button', { type: 'button', clase: 'a-btn a-btn-tinta', 'data-ng-registrar': '' }, ico('mas', 18), h('span', { texto: 'Registra tu negocio' }));
      const mios = h('button', { type: 'button', clase: 'a-btn a-btn-suave', 'data-ng-mios': '' }, ico('tienda', 18), h('span', { texto: 'Mis negocios' }));
      const cats = h('div', { clase: 'a-cats a-ng-cats', role: 'tablist', 'aria-label': 'Categorías', 'data-ng-cats': '', hidden: true });
      const lista = h('div', { clase: 'a-ng-lista', 'data-ng-lista': '', 'aria-live': 'polite' });
      const pie = h('p', { clase: 'a-ayuda-txt a-ng-pie', texto: 'Negocios revisados por interOS. Cada negocio responde por lo que vende y por sus domicilios: pídeles directo por WhatsApp o llamando.' });
      cuerpo.append(h('div', { clase: 'a-ng-cabeza' }, intro, cambiar), h('div', { clase: 'a-ng-acciones' }, registrar, mios), cats, lista, pie);

      const nombre = () => c.municipio?.nombre || EM.PUEBLO;
      function pintarTitulo() {
        const t = `Negocios de ${nombre()}`;
        h2.textContent = t;
        panel.setAttribute('aria-label', t);
        intro.textContent = ctx().sinTaxis === true
          ? `Comercios de ${nombre()} revisados por interOS. Escríbeles o llámalos.`
          : `Comercios de ${nombre()} revisados por interOS. Escríbeles, llámalos o pide un taxi hasta allá.`;
      }
      function pintarMunicipios() {
        if (c.municipios.length < 2 || !c.municipio) return;
        const ms = [...c.municipios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        // El de la app que el servidor todavía no tiene abierto (404 municipio_desconocido) también sale, para que el
        // selector diga dónde se está.
        if (!ms.some((m) => m.id === c.municipio.id)) ms.unshift({ id: c.municipio.id, nombre: c.municipio.nombre, negocios: 0 });
        selMun.replaceChildren(...ms.map((m) => {
          const o = h('option', { value: m.id, texto: m.negocios ? `${m.nombre} (${m.negocios})` : m.nombre });
          o.selected = m.id === c.municipio.id;
          return o;
        }));
        cambiar.hidden = false;
      }
      const cargando = () => lista.replaceChildren(...[0, 1, 2].map(() => h('div', { clase: 'a-esqueleto a-ng-esqueleto' })));
      function vacio(texto, { reintentar = false, registrarse = false } = {}) {
        const caja = h('div', { clase: 'a-ng-vacio', 'data-ng-vacio': '' }, ico('tienda', 30), h('p', { texto }));
        if (registrarse) {
          const b = h('button', { type: 'button', clase: 'a-btn a-btn-primario', 'data-ng-registrar-vacio': '' }, ico('mas', 18), h('span', { texto: 'Registra tu negocio' }));
          b.addEventListener('click', conSesion(c, () => abrirRegistro(c)));
          caja.append(b);
        }
        if (reintentar) {
          const b = h('button', { type: 'button', clase: 'a-btn a-btn-suave', 'data-ng-reintentar': '', texto: 'Intentar de nuevo' });
          b.addEventListener('click', () => cargar());
          caja.append(b);
        }
        lista.replaceChildren(caja);
      }
      function pintarChips(categorias, total) {
        cats.hidden = categorias.length < 2;
        const chip = (id, texto, n) => h('button', { type: 'button', role: 'tab', clase: 'a-cat', 'data-categoria': id, 'aria-selected': String(est.categoria === id) },
          id === 'todos' ? null : ico(ICONO_NG[id] || 'tienda', 16), h('span', { texto: `${texto} (${n})` }));
        cats.replaceChildren(chip('todos', 'Todos', total), ...categorias.map((x) => chip(x.id, x.nombre, x.n)));
      }
      function tarjeta(n) {
        const datos = [G.CATEGORIA_UNA[n.categoria], n.km !== null ? `a ${N.kmTexto(n.km)}` : ''].filter(Boolean).join(' · ');
        const b = h('button', { type: 'button', clase: 'a-ng-tarjeta', 'data-negocio': n.id },
          foto(n, n.fotoUrl, 'a-ng-mini'),
          h('span', { clase: 'a-ng-tarjeta-txt' },
            h('strong', { texto: n.nombre }),
            h('small', { clase: 'a-ng-datos', 'data-ng-datos': '', texto: datos }),
            n.direccion ? h('span', { clase: 'a-ng-dir', texto: n.direccion }) : null,
            n.domicilio ? chipDomicilio() : null),
          ico('adelante', 18));
        b.addEventListener('click', () => abrirFicha(c, n, cerrarLista));
        return b;
      }
      function pintarLista() {
        const todos = G.ordenarPorDistancia(est.negocios, desde());
        const categorias = G.categoriasDe(todos);
        if (!categorias.some((x) => x.id === est.categoria)) est.categoria = 'todos';
        pintarChips(categorias, todos.length);
        if (!todos.length) return vacio(`Todavía no hay negocios en ${nombre()}. ¿Tienes uno? Regístralo gratis.`, { registrarse: true });
        lista.replaceChildren(...G.deCategoria(todos, est.categoria).map(tarjeta));
      }
      async function cargar() {
        cargando();
        cats.hidden = true;
        try {
          if (!c.municipio) {
            c.municipio = await cliente.escoger({ empresa: { id: EM.ID, abierta: EM.ABIERTA, pueblo: EM.PUEBLO, centro: N.CENTRO }, posicion: gps() || desde() });
            c.cargarMunicipios().then(pintarMunicipios);
          }
          if (!c.municipio) return vacio('No encontramos un municipio de TaxiCun cerca de ti.');
          pintarTitulo();
          const d = await cliente.listar(c.municipio.id);
          est.negocios = d.negocios;
          pintarLista();
        } catch (e) {
          est.negocios = [];
          if (e?.motivo === 'no_disponible') vacio('Muy pronto vas a encontrar aquí los negocios de tu municipio.');
          // 404 municipio_desconocido: el índice de la app ya lo tiene abierto y el servidor todavía no. Reintentar daría
          // lo mismo: se dice y queda el selector para ver otro municipio.
          else if (e?.motivo === 'municipio_desconocido') {
            vacio(`Todavía no hay negocios de ${nombre()} en TaxiCun.${c.municipios.length > 1 ? ' Mira los de otro municipio arriba.' : ''}`);
            pintarMunicipios();
          } else vacio(e?.motivo === 'sin_red' ? 'Sin conexión. Revisa tus datos o el wifi.' : 'No pudimos traer los negocios ahora.', { reintentar: true });
        }
      }

      cats.addEventListener('click', (e) => {
        const b = e.target.closest('[data-categoria]');
        if (!b || b.dataset.categoria === est.categoria) return;
        est.categoria = b.dataset.categoria;
        pintarLista();
      });
      selMun.addEventListener('change', () => {
        const m = c.municipios.find((x) => x.id === selMun.value);
        if (!m) return;
        c.municipio = { id: m.id, nombre: m.nombre };
        est.categoria = 'todos';
        cargar();
      });
      registrar.addEventListener('click', conSesion(c, () => abrirRegistro(c)));
      mios.addEventListener('click', conSesion(c, () => abrirMisNegocios(c)));
      cargar();
    },
  });
}

/* ---------------- Ficha ---------------- */
function abrirFicha(c, n, cerrarLista) {
  const { N, G, app, ctx, desde } = c;
  abrirPanel(app, {
    titulo: n.nombre,
    clase: 'a-panel-ng a-panel-ng-ficha',
    construir(cuerpo, cerrarFicha) {
      const lugar = lugarDe({ direccion: n.direccion, municipio: c.nombreMun(n.municipio) });
      const filas = h('dl', { clase: 'a-qh-filas a-ng-filas' });
      const fila = (icono_, titulo, texto, attr) => filas.append(h('div', { clase: 'a-qh-fila', [attr]: '' }, ico(icono_, 18), h('dt', { texto: titulo }), h('dd', { texto })));
      if (lugar) fila('pin', 'Dirección', lugar, 'data-ng-direccion');
      fila('reloj', 'Horario', n.horario || 'Pregunta el horario por WhatsApp o llamando.', 'data-ng-horario');
      if (n.telefono) fila('telefono', 'Teléfono', G.telefonoTexto(n.telefono), 'data-ng-telefono');
      if (n.whatsapp) fila('chat', 'WhatsApp', G.telefonoTexto(n.whatsapp), 'data-ng-whatsapp-txt');

      // Contacto: solo con los enlaces que armó el núcleo con dígitos validados (y la barrera de nucleo/enlaces.js).
      const botones = h('div', { clase: 'a-ng-contacto' });
      // (hrefSeguro('') devolvería la página misma: solo se le pasa un enlace ya armado.)
      const seguro = (u) => (u ? N.hrefSeguro(u) : '');
      const wa = seguro(G.enlaceWhatsApp(n.whatsapp));
      if (wa) botones.append(h('a', { clase: 'a-btn a-btn-verde', href: wa, target: '_blank', rel: 'noopener noreferrer', 'data-ng-whatsapp': '' }, ico('chat', 20), h('span', { texto: 'WhatsApp' })));
      const tel = seguro(G.enlaceLlamar(n.telefono) || G.enlaceLlamar(n.whatsapp));
      if (tel) botones.append(h('a', { clase: 'a-btn a-btn-suave', href: tel, 'data-ng-llamar': '' }, ico('telefono', 20), h('span', { texto: 'Llamar' })));

      // 9-dic-2026: desde la portada de un municipio sin taxis (ctx().sinTaxis) no hay «Llévame» ni valor del taxi.
      const sinTaxis = ctx().sinTaxis === true;
      const origen = sinTaxis ? null : desde();
      const taxi = h('p', { clase: 'a-qh-taxi a-ng-taxi', 'data-ng-taxi': '' });
      const pintarTaxi = (v, km) => taxi.replaceChildren(ico('auto', 18), h('span', { texto: v ? `Taxi desde tu punto: ≈ ${N.pesos(v)}${km ? ` · ${N.kmTexto(km)}` : ''}` : 'Pide el taxi y el conductor te confirma el valor.' }));
      pintarTaxi(valorTaxi(N, origen, n), origen ? N.distanciaKm(origen, n) * FACTOR_RUTA : null);
      if (origen) {
        N.calcularRuta(origen, n).then((r) => {
          if (r && !r.aproximada && taxi.isConnected) pintarTaxi(valorTaxi(N, origen, n, r.km), r.km);
        }).catch(() => {});
      }
      const puede = ctx().puedePedir;
      const llevame = h('button', { type: 'button', clase: 'a-btn a-btn-primario a-btn-grande', 'data-llevame': '' }, ico('navegar', 20), h('span', { texto: 'Llévame' }));
      llevame.disabled = !puede;
      llevame.addEventListener('click', () => {
        const x = ctx();
        if (!x.puedePedir || !x.pedirA) return;
        cerrarFicha();
        cerrarLista?.();
        setTimeout(() => x.pedirA({ titulo: n.nombre, detalle: lugar, lat: n.lat, lng: n.lng, negocio: n.id }), 250);
      });
      const nombreMun = c.nombreMun(n.municipio) || 'este municipio';
      // Desde la portada: si el municipio del negocio SÍ tiene taxis de TaxiCun (la persona escogió otro en la lista), se
      // ofrece abrir la app de ese municipio; si no, se dice que todavía no hay.
      function avisoSinTaxis() {
        const x = ctx();
        if (x.conTaxis?.(nombreMun) && x.abrirTaxis) {
          const ir = h('button', { type: 'button', clase: 'a-btn a-btn-primario a-btn-grande', 'data-ng-abrir-taxis': '' }, ico('auto', 20), h('span', { texto: `Pedir taxi en ${nombreMun}` }));
          ir.addEventListener('click', () => x.abrirTaxis(nombreMun));
          return h('div', { clase: 'a-ng-con-taxis', 'data-ng-con-taxis': '' },
            h('p', { clase: 'a-ayuda-txt', texto: `En ${nombreMun} sí hay taxis de TaxiCun: abre la app de ${nombreMun} para pedir uno hasta aquí.` }), ir);
        }
        return h('p', { clase: 'a-ayuda-txt a-ng-sin-taxis', 'data-ng-sin-taxis': '', texto: `Todavía no hay taxis de TaxiCun en ${nombreMun}. Escríbeles o llámalos.` });
      }
      cuerpo.append(...[
        n.fotoUrl ? foto(n, n.fotoUrl, 'a-ng-foto') : null,
        h('div', { clase: 'a-ng-ficha-cat' },
          h('small', { clase: 'a-qh-cat', texto: [G.CATEGORIA_UNA[n.categoria], c.nombreMun(n.municipio)].filter(Boolean).join(' · ') }),
          n.domicilio ? chipDomicilio() : null),
        n.descripcion ? h('p', { clase: 'a-qh-desc', 'data-ng-desc': '', texto: n.descripcion }) : null,
        filas,
        botones.childElementCount ? botones : null,
        sinTaxis ? avisoSinTaxis() : taxi,
        sinTaxis ? null : llevame,
        sinTaxis || puede ? null : h('p', { clase: 'a-ayuda-txt', texto: 'Termina o cancela tu viaje en curso para pedir otro.' }),
        h('p', { clase: 'a-ayuda-txt a-ng-pie', texto: 'Los pedidos y los domicilios son directo con el negocio: él responde por lo que vende. TaxiCun solo te muestra sus datos.' }),
      ].filter(Boolean)); // append() pintaría «null» como texto
    },
  });
}

/* ---------------- Entrar (fuera de la app) ---------------- */
// 9-dic-2026: desde la portada de un municipio sin taxis («TaxiCun aún no llega a…») puede no haber sesión. Registrar un
// negocio o ver «Mis negocios» pide entrar con el correo: el mismo código de 6 dígitos de la app (sin contraseña) y la
// misma sesión (queda guardada para la app). Dentro de la app siempre hay sesión: pasa derecho.
function conSesion(c, fn) {
  let ocupado = false;
  return async () => {
    if (ocupado) return;
    ocupado = true;
    try {
      if (await asegurarSesion(c)) fn();
    } finally {
      ocupado = false;
    }
  };
}

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function asegurarSesion(c) {
  const { N, app } = c;
  if (N.servidor.haySesion()) return Promise.resolve(true);
  return new Promise((listo) => {
    let entro = false;
    abrirPanel(app, {
      titulo: 'Entra con tu correo',
      clase: 'a-panel-ng a-panel-ng-entrar',
      alCerrar: () => listo(entro),
      construir(cuerpo, cerrar) {
        const intro = h('p', { clase: 'a-sub', texto: 'Para registrar tu negocio, entra con tu correo. Te enviamos un código de 6 dígitos, sin contraseña. Es la misma cuenta de la app de TaxiCun.' });
        const correo = h('input', { type: 'email', name: 'correo', autocomplete: 'email', inputmode: 'email', placeholder: 'tucorreo@ejemplo.com', 'data-ng-entrar-correo': '' });
        const acepto = h('input', { type: 'checkbox', name: 'terminos', 'data-ng-entrar-terminos': '' });
        const enlace = h('a', { href: EM.urlPrivacidad(), target: '_blank', rel: 'noopener', texto: 'términos y la política de privacidad' });
        const error = h('p', { clase: 'a-error', role: 'alert', 'data-ng-entrar-error': '' });
        const enviar = h('button', { type: 'submit', clase: 'a-btn a-btn-primario a-btn-grande', 'data-ng-entrar-enviar': '' }, ico('mensaje', 20), h('span', { texto: 'Recibir código' }));
        // La misma forma de los campos y la casilla del formulario de registro.
        const form = h('form', { clase: 'a-ng-entrar a-ng-form', novalidate: true },
          h('label', { clase: 'a-campo' }, h('span', { texto: 'Correo electrónico' }), correo),
          h('label', { clase: 'a-check a-ng-check a-ng-entrar-check' }, acepto, h('span', { clase: 'a-check-caja', 'aria-hidden': 'true' }, ico('check', 16)), h('span', {}, 'Acepto los ', enlace)),
          error, enviar);
        const paso2 = h('div', { clase: 'a-ng-entrar-codigo', 'data-ng-entrar-codigo': '', hidden: true });
        cuerpo.append(intro, form, paso2);
        form.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const v = correo.value.trim().toLowerCase();
          if (!CORREO_VALIDO.test(v)) {
            error.textContent = 'Escribe un correo válido, por ejemplo ana@gmail.com.';
            correo.focus();
            return;
          }
          if (!acepto.checked) {
            error.textContent = 'Para seguir, acepta los términos y la política de privacidad.';
            acepto.focus();
            return;
          }
          error.textContent = '';
          enviar.disabled = true;
          try {
            await N.servidor.pedirCodigo(v);
          } catch (err) {
            // Ya hay un código vigente para ese correo: se sigue a escribirlo.
            if (err?.codigo !== 'espera_un_minuto') {
              enviar.disabled = false;
              error.textContent = EM.textoError(err);
              return;
            }
          }
          form.hidden = true;
          intro.hidden = true;
          pedirCodigo(v);
        });
        function pedirCodigo(v) {
          const err2 = h('p', { clase: 'a-error', role: 'alert', 'data-ng-entrar-error2': '' });
          const otro = h('button', { type: 'button', clase: 'a-btn-texto', texto: 'Cambiar el correo' });
          const cas = casillasCodigo({
            n: 6,
            etiqueta: 'Código de 6 dígitos',
            alCompletar: async (cod) => {
              cas.desactivar(true);
              err2.textContent = '';
              try {
                await N.servidor.entrar(v, cod);
                entro = true;
                cerrar();
              } catch (err) {
                cas.desactivar(false);
                err2.textContent = EM.textoError(err);
                cas.error();
                setTimeout(() => cas.limpiar(), 700);
              }
            },
          });
          otro.addEventListener('click', () => {
            paso2.hidden = true;
            form.hidden = false;
            intro.hidden = false;
            enviar.disabled = false;
            correo.focus();
          });
          paso2.replaceChildren(h('p', { clase: 'a-sub', texto: `Escribe el código de 6 dígitos que enviamos a ${v}. Si no lo ves, busca en el correo no deseado.` }), cas.el, err2, otro);
          paso2.hidden = false;
          cas.enfocar();
        }
        setTimeout(() => correo.focus({ preventScroll: true }), 350);
      },
    });
  });
}

/* ---------------- Registro y edición ---------------- */
let idsCampo = 0;

function abrirRegistro(c, { negocio = null, alGuardar = null, desdeMios = false } = {}) {
  const { N, G, S, app, desde, gps } = c;
  const editar = Boolean(negocio);
  let mapa = null;
  let vista = ''; // blob: de la foto elegida
  let cerrado = false;
  return abrirPanel(app, {
    titulo: editar ? 'Edita tu negocio' : 'Registra tu negocio',
    clase: 'a-panel-ng a-panel-ng-form',
    alCerrar: () => {
      cerrado = true;
      mapa?.destruir();
      mapa = null;
      if (vista) URL.revokeObjectURL(vista);
    },
    construir(cuerpo, cerrar) {
      let actual = negocio; // lo último que se sabe del servidor (su versión va al guardar)
      const v = G.datosFormulario(negocio);
      const form = h('form', { clase: 'a-ng-form', novalidate: true, 'data-ng-form': '' });
      // Un campo: la etiqueta envuelve el control; la ayuda (contador, nota) va AFUERA de la etiqueta y se une con
      // aria-describedby, para que no se meta en el nombre del campo que oye el lector de pantalla.
      const campo = (etiqueta, control, ayuda = null) => {
        const label = h('label', { clase: 'a-campo' }, h('span', { texto: etiqueta }), control);
        if (!ayuda) return label;
        ayuda.id = `a-ng-ayuda-${++idsCampo}`;
        const entrada = control.matches('input, select, textarea') ? control : control.querySelector('input, select, textarea');
        entrada?.setAttribute('aria-describedby', ayuda.id);
        return h('div', { clase: 'a-campo a-ng-campo-ayuda' }, label, ayuda);
      };
      const telefono = (control) => h('div', { clase: 'a-campo-tel' }, h('span', { clase: 'a-prefijo', 'aria-hidden': 'true', texto: '+57' }), control);

      // Los largos se cuentan en caracteres, como el servidor (G.letras). Los maxlength del navegador cuentan unidades
      // UTF-16 (un emoji, dos): en la descripción, que lleva contador, el tope del navegador es holgado y manda el contador.
      const nombre = h('input', { name: 'nombre', maxlength: G.LIMITES.nombre[1], autocomplete: 'organization', placeholder: 'Ej.: Panadería La Espiga' });
      const categoria = h('select', { name: 'categoria' }, h('option', { value: '', texto: 'Escoge una categoría' }),
        ...Object.keys(G.CATEGORIAS).map((k) => h('option', { value: k, texto: G.CATEGORIA_UNA[k] })));
      const municipio = h('select', { name: 'municipio' });
      const descripcion = h('textarea', { name: 'descripcion', maxlength: G.LIMITES.descripcion[1] * 2, rows: 3, placeholder: 'Qué vendes o qué servicio prestas.' });
      const contador = h('small', { clase: 'a-ng-contador', 'data-ng-contador': '' });
      const direccion = h('input', { name: 'direccion', maxlength: G.LIMITES.direccion[1], autocomplete: 'street-address', placeholder: 'Ej.: Calle 5 # 3-20, barrio Centro' });
      // Holgados: un número pegado con formato («+57 (310) 555-1234», «0057 310 555 1234») no se corta; G.soloDigitos lo
      // deja en 10 dígitos.
      const whatsapp = h('input', { name: 'whatsapp', type: 'tel', inputmode: 'numeric', maxlength: 24, autocomplete: 'tel-national', placeholder: '300 123 4567' });
      const tel = h('input', { name: 'telefono', type: 'tel', inputmode: 'numeric', maxlength: 24, placeholder: 'Celular o fijo (601…)' });
      const horario = h('input', { name: 'horario', maxlength: G.LIMITES.horario[1], placeholder: 'Ej.: Lunes a sábado, 8 a. m. a 7 p. m.' });
      const domicilio = h('input', { type: 'checkbox', name: 'domicilio' });
      const terminos = h('input', { type: 'checkbox', name: 'terminos' });
      const error = h('p', { clase: 'a-error', role: 'alert', 'data-error': '' });
      const textoEnviar = editar ? 'Guardar y enviar a revisión' : 'Enviar a revisión';
      const enviar = h('button', { type: 'submit', clase: 'a-btn a-btn-primario a-btn-grande', 'data-ng-enviar': '' }, ico('check', 20), h('span', { texto: textoEnviar }));
      const caja = (input, texto, clase = '') => h('label', { clase: `a-check a-ng-check ${clase}` }, input, h('span', { clase: 'a-check-caja', 'aria-hidden': 'true' }, ico('check', 16)), texto);

      // El punto: un mapa pequeño con el pin fijo al centro; la persona mueve el mapa.
      const divMapa = h('div', { clase: 'a-ng-mapa', 'data-ng-mapa': '', role: 'region', 'aria-label': 'Mapa para marcar dónde queda tu negocio' });
      const pin = el('<span class="a-ng-mapa-pin" aria-hidden="true"><svg viewBox="0 0 40 54" width="34" height="46"><path d="M20 52S3 35 3 21a17 17 0 0 1 34 0c0 14-17 31-17 31Z" fill="currentColor" stroke="#fff" stroke-width="2.5"/><circle cx="20" cy="21" r="7" fill="#fff"/></svg></span>');
      const marco = h('div', { clase: 'a-ng-mapa-marco' }, divMapa, pin);
      const miUbicacion = h('button', { type: 'button', clase: 'a-btn a-btn-suave a-ng-mi-ubicacion', 'data-ng-mi-ubicacion': '' }, ico('mira', 18), h('span', { texto: 'Usar mi ubicación actual' }));
      const avisoPunto = h('p', { clase: 'a-ayuda-txt a-ng-aviso-punto', 'data-ng-aviso-punto': '', role: 'status' });
      const inicio = Number.isFinite(v.lat) ? { lat: v.lat, lng: v.lng } : desde() || gps() || N.CENTRO;
      let punto = { lat: inicio.lat, lng: inicio.lng };
      // Llevar el pin a un punto (el centro del municipio, «Usar mi ubicación actual», lo último del servidor). Leaflet
      // ignora un setView mientras anima un zoom, y al terminar avisaría el centro VIEJO: el pin quedaría en otro sitio
      // del que dice la pantalla. Se recuerda el objetivo un momento y, si el mapa no quedó allí, se vuelve a centrar.
      let objetivo = null;
      let sinFormulario = false;
      function quitarMapa() {
        sinFormulario = true;
        mapa?.destruir();
        mapa = null;
      }
      function llevarPin(p, zoom, opciones) {
        punto = { lat: p.lat, lng: p.lng };
        objetivo = mapa ? { p: punto, zoom, hasta: Date.now() + 1500 } : null;
        mapa?.centrar(punto, zoom, opciones);
      }

      // La foto (solo al registrar; después se cambia desde «Mis negocios»).
      let fotoB64 = null;
      const fotoVista = h('span', { clase: 'a-ng-foto-vista a-ng-foto-vacia', 'data-ng-foto-vista': '' }, ico('camara', 26));
      const fotoTxt = h('small', { 'data-ng-foto-txt': '', texto: 'La fachada o lo que vendes. Opcional, pero ayuda mucho.' });
      const archivoCamara = h('input', { type: 'file', accept: 'image/*', capture: 'environment', 'data-ng-foto-archivo': '' });
      const archivoGaleria = h('input', { type: 'file', accept: 'image/*', 'data-ng-foto-archivo': '' });

      const enlaceTerminos = h('a', { href: N.urlDelSitio('terminos-negocios/'), target: '_blank', rel: 'noopener', texto: 'términos para negocios' });
      form.append(...[
        editar && actual?.estado === 'publicado' ? h('p', { clase: 'a-ng-aviso', 'data-ng-aviso-publicado': '' }, ico('info', 18), h('span', { texto: 'Tu negocio está publicado. Si guardas cambios, vuelve a revisión y deja de salir en la app hasta que interOS lo apruebe otra vez.' })) : null,
        h('p', { clase: 'a-sub', texto: editar ? 'Corrige lo que necesites. interOS revisa cada cambio antes de publicarlo.' : 'Tus clientes verán estos datos en TaxiCun. interOS revisa cada negocio antes de publicarlo. Es gratis.' }),
        campo('Nombre del negocio', nombre),
        campo('Categoría', categoria),
        campo('Municipio', municipio),
        campo('Qué ofreces (opcional)', descripcion, contador),
        campo('Dirección', direccion),
        h('fieldset', { clase: 'a-ng-punto' },
          h('legend', { texto: '¿Dónde queda?' }),
          h('p', { clase: 'a-ayuda-txt', texto: 'Mueve el mapa hasta que el pin quede en la puerta de tu negocio. Así el taxi llega al sitio exacto.' }),
          marco, miUbicacion, avisoPunto),
        campo('WhatsApp', telefono(whatsapp)),
        campo('Teléfono (opcional)', telefono(tel), h('small', { clase: 'a-ng-nota', texto: 'Escribe al menos uno: WhatsApp o teléfono.' })),
        campo('Horario (opcional)', horario),
        caja(domicilio, h('span', {}, h('strong', { texto: 'Hago domicilios' }), h('small', { texto: 'Tus clientes te piden por WhatsApp o llamando.' })), 'a-ng-check-doble'),
        editar ? null : h('div', { clase: 'a-ng-foto-campo' },
          h('span', { clase: 'a-ng-etiqueta', texto: 'Foto (opcional)' }),
          h('div', { clase: 'a-ng-foto-fila' }, fotoVista, h('div', { clase: 'a-ng-foto-acciones' },
            fotoTxt,
            h('span', { clase: 'a-ng-foto-botones' },
              h('label', { clase: 'a-btn a-btn-suave a-ng-foto-btn' }, ico('camara', 18), h('span', { texto: 'Tomar foto' }), archivoCamara),
              h('label', { clase: 'a-btn-texto a-ng-galeria' }, 'Elegir de la galería', archivoGaleria))))),
        editar ? null : caja(terminos, h('span', {}, 'Acepto los ', enlaceTerminos, ' y que interOS revise mi negocio antes de publicarlo.'), 'a-ng-terminos'),
        error,
        enviar,
      ].filter(Boolean));
      cuerpo.append(form);

      function llenar(d) {
        nombre.value = d.nombre;
        categoria.value = Object.hasOwn(G.CATEGORIAS, d.categoria) ? d.categoria : '';
        descripcion.value = d.descripcion;
        direccion.value = d.direccion;
        whatsapp.value = G.telefonoTexto(d.whatsapp) || d.whatsapp;
        tel.value = G.telefonoTexto(d.telefono) || d.telefono;
        horario.value = d.horario;
        domicilio.checked = d.domicilio;
        if (d.municipio) ponerMunicipio(d.municipio);
        if (Number.isFinite(d.lat)) llevarPin(d, 17, { animar: false });
        contar();
      }
      function ponerMunicipio(id) {
        if (![...municipio.options].some((o) => o.value === id)) {
          municipio.append(h('option', { value: id, texto: c.nombreMun(id) || id }));
        }
        municipio.value = id;
      }
      // Al registrar, el municipio de la lista solo si el servidor lo tiene abierto (si no, el POST daría campo municipio).
      const delServidor = (id) => Boolean(id) && (!c.municipios.length || c.municipios.some((m) => m.id === id));
      function pintarMunicipios() {
        const elegido = (editar ? municipio.value || v.municipio : [municipio.value, c.municipio?.id].find(delServidor)) || '';
        const ms = [...c.municipios].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        municipio.replaceChildren(h('option', { value: '', texto: 'Escoge el municipio' }), ...ms.map((m) => h('option', { value: m.id, texto: m.nombre })));
        if (elegido) ponerMunicipio(elegido);
      }
      // Al abrir el registro, el pin arranca en el punto de recogida o en el GPS, y el municipio viene de la lista (el que
      // se estaba mirando). Si no cuadran (el pin quedó lejos de ese municipio y más cerca de otro), manda el pin: se
      // escoge el municipio donde quedó y se avisa. Sin municipio, el más cercano al pin (hasta 15 km). Una sola vez, y
      // nunca si la persona ya escogió el municipio a mano.
      let municipioAMano = false;
      let ajustado = false;
      function ajustarMunicipio() {
        if (editar || ajustado || municipioAMano || !c.municipios.length) return;
        ajustado = true;
        const fuera = municipio.value ? G.puntoFueraDeMunicipio(punto, municipio.value, c.municipios) : null;
        const cerca = fuera ? fuera.cerca : !municipio.value ? G.municipioCercano(punto, c.municipios, { maxKm: 15 }) : null;
        if (!cerca) return;
        ponerMunicipio(cerca.id);
        if (fuera) avisoPunto.textContent = `Escogimos ${cerca.nombre} porque ahí quedó el pin. Si tu negocio queda en otro municipio, escógelo arriba.`;
      }
      const contar = () => {
        const n = G.letras(descripcion.value);
        const max = G.LIMITES.descripcion[1];
        contador.textContent = `${n}/${max}`;
        contador.classList.toggle('a-ng-contador-mas', n > max);
      };
      pintarMunicipios();
      llenar(v);
      ajustarMunicipio();
      c.cargarMunicipios().then(() => {
        if (cerrado) return;
        pintarMunicipios();
        ajustarMunicipio();
      });

      // Al escoger otro municipio, el mapa va a su centro si el pin quedó lejos (más de 4 km).
      municipio.addEventListener('change', () => {
        municipioAMano = true;
        const m = c.municipios.find((x) => x.id === municipio.value);
        if (m?.centro && N.distanciaKm(punto, m.centro) > G.LEJOS_MUNICIPIO_KM) {
          llevarPin(m.centro, 16);
          avisoPunto.textContent = `Llevamos el mapa al centro de ${m.nombre}: mueve el pin hasta tu negocio.`;
        } else avisoPunto.textContent = '';
      });
      descripcion.addEventListener('input', contar);

      // sinFormulario: el formulario ya se cambió por «listo» o por el aviso del máximo (el mapa se quita; un mapa que llega
      // tarde no se usa, y el refresco pendiente no toca uno ya destruido).
      N.crearMapa(divMapa, { capa: 'claro', controles: true, zoom: 17, centro: punto }).then((m) => {
        if (cerrado || sinFormulario) {
          m.destruir();
          return;
        }
        mapa = m;
        m.alMoverse((centro) => {
          const o = objetivo;
          objetivo = null;
          if (o && Date.now() < o.hasta && N.distanciaKm(centro, o.p) > 0.02) {
            m.centrar(o.p, o.zoom, { animar: false }); // el centrado se perdió en una animación: otra vez, sin animar
            return;
          }
          punto = centro;
          marco.classList.remove('a-invalido');
        });
        setTimeout(() => !cerrado && mapa === m && m.refrescar(), 380); // el panel termina de entrar
      }).catch(() => {
        avisoPunto.textContent = 'No pudimos cargar el mapa. Usaremos el punto donde estás; si no es tu negocio, toca «Usar mi ubicación actual» estando allá.';
      });
      miUbicacion.addEventListener('click', async () => {
        miUbicacion.disabled = true;
        avisoPunto.textContent = '';
        try {
          const pos = gps() || await N.posicion({ precisa: true, espera: 10000, edad: 30000 });
          if (!Number.isFinite(pos?.lat)) throw new Error('sin_gps');
          llevarPin(pos, 18);
          marco.classList.remove('a-invalido');
          avisoPunto.textContent = 'Listo: el pin quedó donde estás. Si no estás en tu negocio, mueve el mapa.';
        } catch {
          avisoPunto.textContent = 'No tenemos tu GPS. Mueve el mapa hasta tu negocio.';
        } finally {
          miUbicacion.disabled = false;
        }
      });

      // La foto se achica en el celular (lado mayor 1200 px, JPEG) apenas se escoge.
      for (const input of [archivoCamara, archivoGaleria]) {
        input.addEventListener('change', async () => {
          const archivo = input.files?.[0];
          input.value = '';
          if (!archivo) return;
          fotoTxt.textContent = 'Preparando la foto…';
          try {
            fotoB64 = await N.abierto.fotoParaSubir(archivo, { lado: LADO_FOTO });
            const bytes = Uint8Array.from(atob(fotoB64), (x) => x.charCodeAt(0));
            if (vista) URL.revokeObjectURL(vista);
            vista = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
            const img = h('img', { alt: 'La foto de tu negocio', 'data-ng-foto-lista': '' });
            img.addEventListener('error', () => img.replaceWith(ico('check', 26)), { once: true });
            img.src = vista;
            fotoVista.classList.remove('a-ng-foto-vacia');
            fotoVista.replaceChildren(img);
            fotoTxt.textContent = 'Foto lista. Se sube al enviar.';
          } catch {
            fotoB64 = null;
            fotoTxt.textContent = S.textoErrorNegocio('foto_invalida');
          }
        });
      }

      // Validación: el campo que falla se marca y se enfoca.
      const CONTROLES = { nombre, categoria, municipio, descripcion, direccion, whatsapp, telefono: tel, horario, contacto: whatsapp, terminos, punto: marco };
      const limpiar = () => {
        error.textContent = '';
        form.querySelectorAll('.a-invalido').forEach((x) => x.classList.remove('a-invalido'));
      };
      function marcar(nombreCampo, texto) {
        error.textContent = texto;
        const x = Object.hasOwn(CONTROLES, nombreCampo) ? CONTROLES[nombreCampo] : null;
        if (x) {
          x.classList.add('a-invalido');
          if (x.focus && x !== marco) x.focus({ preventScroll: true });
          x.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        } else error.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      }
      form.addEventListener('input', (e) => e.target.classList?.remove('a-invalido'));
      const ocupado = (si) => {
        enviar.disabled = si;
        enviar.setAttribute('aria-busy', String(si));
        enviar.querySelector('span').textContent = si ? 'Enviando…' : textoEnviar;
      };

      // ¿Ya tiene el máximo de negocios? Se pregunta mientras llena el formulario (al registrar desde la lista; «Mis
      // negocios» ya esconde el botón): si lo tiene, en vez del formulario sale el aviso, antes de que llene todo.
      if (!editar && !desdeMios) {
        S.misNegocios().then((r) => {
          const d = G.normalizarMios(r, N.URL_API);
          if (cerrado || enviar.disabled || d.negocios.length < d.maximo) return;
          maximo(d.negocios.length);
        }).catch(() => {}); // sin red o sin sesión: sigue el formulario (al enviar, el servidor dice 409 maximo_negocios)
      }
      function maximo(n) {
        quitarMapa();
        const verMios = h('button', { type: 'button', clase: 'a-btn a-btn-primario a-btn-grande', 'data-ng-ver-mios': '' }, ico('tienda', 20), h('span', { texto: 'Ver mis negocios' }));
        verMios.addEventListener('click', () => {
          cerrar();
          setTimeout(() => abrirMisNegocios(c), 200);
        });
        cuerpo.replaceChildren(h('div', { clase: 'a-ng-listo a-ng-listo-info', 'data-ng-maximo': '', role: 'status' },
          h('span', { clase: 'a-ng-listo-ico', 'aria-hidden': 'true' }, ico('tienda', 26)),
          h('h3', { texto: `Ya tienes ${n} negocios` }),
          h('p', { texto: 'Es el máximo por cuenta. Para registrar otro, borra uno en «Mis negocios».' }),
          verMios));
      }

      // 409 negocio_cambiado: se trae lo último del servidor, se pone en el formulario y se avisa.
      async function recargar() {
        try {
          const r = G.normalizarMios(await S.misNegocios(), N.URL_API);
          const fresco = r.negocios.find((x) => x.id === actual.id);
          alGuardar?.(null);
          if (!fresco) {
            error.textContent = S.textoErrorNegocio('negocio_no_existe');
            enviar.disabled = true;
            return;
          }
          actual = fresco;
          llenar(G.datosFormulario(fresco));
          error.textContent = 'Tu negocio cambió mientras lo editabas (quizás desde otro celular). Cargamos lo último: revisa y guarda otra vez.';
          error.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        } catch (err) {
          if (err?.codigo !== 'sin_sesion') error.textContent = S.textoErrorNegocio(err);
        }
      }

      // sinCambios: guardó lo mismo que ya tenía y el servidor lo dejó como estaba (un publicado o uno en revisión).
      function listo(n, fotoFallo, { sinCambios = false } = {}) {
        quitarMapa();
        const mun = c.nombreMun(n?.municipio) || c.municipio?.nombre || EM.PUEBLO;
        const verMios = h('button', { type: 'button', clase: 'a-btn a-btn-primario a-btn-grande', 'data-ng-ver-mios': '' }, ico('tienda', 20), h('span', { texto: desdeMios ? 'Listo' : 'Ver mis negocios' }));
        verMios.addEventListener('click', () => {
          cerrar();
          if (!desdeMios) setTimeout(() => abrirMisNegocios(c), 200);
        });
        const SIGUE = {
          publicado: `Tu negocio sigue publicado en «Negocios de ${mun}».`,
          pendiente: 'Tu negocio sigue en revisión: interOS lo revisa antes de publicarlo.',
        };
        cuerpo.replaceChildren(h('div', { clase: `a-ng-listo${sinCambios ? ' a-ng-listo-info' : ''}`, 'data-ng-listo': '', 'data-ng-sin-cambios': sinCambios || null, role: 'status' },
          sinCambios
            ? h('span', { clase: 'a-ng-listo-ico', 'aria-hidden': 'true' }, ico('info', 26))
            : h('span', { clase: 'a-check-anim', 'aria-hidden': 'true' }, ico('check', 26)),
          h('h3', { texto: sinCambios ? 'No había cambios' : 'Tu negocio está en revisión' }),
          h('p', { texto: sinCambios ? SIGUE[n?.estado] || `Tu negocio sigue «${G.ESTADOS[n?.estado] || 'igual'}».` : `interOS lo revisa antes de publicarlo. Cuando esté publicado, cualquier persona lo verá en «Negocios de ${mun}». Mira cómo va en «Mis negocios».` }),
          fotoFallo ? h('p', { clase: 'a-ng-aviso', 'data-ng-foto-fallo': '' }, ico('alerta', 18), h('span', { texto: `La foto no subió: ${S.textoErrorNegocio(fotoFallo)} Súbela desde «Mis negocios».` })) : null,
          verMios));
      }

      // La llave de este formulario (POST { solicitud }): si el registro sí se guardó pero la respuesta no llegó (sin red,
      // datos lentos, un 5xx del proxy), reintentar con la misma llave devuelve el mismo negocio en vez de crear otro.
      const solicitud = editar ? null : G.nuevaSolicitud();

      // El pin lejos del municipio escogido (y más cerca de otro): se pregunta una vez por cada municipio y punto.
      let confirmado = '';
      async function confirmarPunto(cuerpoNegocio) {
        const fuera = G.puntoFueraDeMunicipio({ lat: cuerpoNegocio.lat, lng: cuerpoNegocio.lng }, cuerpoNegocio.municipio, c.municipios);
        const llave = `${cuerpoNegocio.municipio}|${cuerpoNegocio.lat}|${cuerpoNegocio.lng}`;
        if (!fuera || confirmado === llave) return true;
        const si = await modal(app, {
          titulo: `¿Tu negocio queda en ${fuera.municipio.nombre}?`,
          texto: `El pin del mapa quedó a ${N.kmTexto(fuera.km)} del centro de ${fuera.municipio.nombre}, más cerca de ${fuera.cerca.nombre}. Revisa el municipio y el punto: así tu negocio sale en la lista correcta y el taxi llega al sitio.`,
          acciones: [{ texto: 'Revisar', valor: false, clase: 'a-btn-suave' }, { texto: 'Sí, enviar así', valor: true, clase: 'a-btn-primario' }],
        });
        if (si) confirmado = llave;
        return si === true;
      }

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (enviar.disabled) return;
        limpiar();
        const datos = {
          municipio: municipio.value, nombre: nombre.value, categoria: categoria.value, descripcion: descripcion.value, direccion: direccion.value,
          lat: punto?.lat ?? null, lng: punto?.lng ?? null, whatsapp: whatsapp.value, telefono: tel.value, horario: horario.value, domicilio: domicilio.checked,
        };
        const r = G.validarNegocio(datos, editar ? { version: actual?.version ?? 0 } : { terminos: G.TERMINOS_NEGOCIOS, solicitud });
        if (r.error) return marcar(r.error.campo, r.error.texto);
        if (!editar && !terminos.checked) return marcar('terminos', S.textoErrorNegocio('terminos_pendientes'));
        enviar.disabled = true; // mientras pregunta por el punto (sin «Enviando…»: todavía no se manda nada)
        const sigue = await confirmarPunto(r.cuerpo);
        if (cerrado) return;
        if (!sigue) {
          enviar.disabled = false;
          marco.classList.add('a-invalido');
          return marcar('municipio', 'Escoge el municipio donde queda tu negocio o mueve el mapa hasta él.');
        }
        ocupado(true);
        let guardado;
        try {
          guardado = G.normalizarMio(editar ? await S.editarNegocio(actual.id, r.cuerpo) : await S.crearNegocio(r.cuerpo), N.URL_API);
        } catch (err) {
          ocupado(false);
          if (err?.codigo === 'sin_sesion') return;
          if (err?.codigo === 'negocio_cambiado') return recargar();
          if (err?.codigo === 'campo_invalido' && err.campo) return marcar(err.campo, S.textoErrorNegocio(err));
          error.textContent = S.textoErrorNegocio(err);
          if (['negocio_retirado', 'negocio_no_existe', 'maximo_negocios'].includes(err?.codigo)) enviar.disabled = true;
          return;
        }
        // Guardar lo mismo que ya tenía no cambia nada en el servidor (ni el estado ni la versión), salvo un «No publicado»,
        // que vuelve a revisión (sube la versión): se compara con lo que había.
        const sinCambios = editar && Boolean(guardado) && Number.isInteger(guardado.version) && guardado.version === actual?.version && guardado.estado === actual?.estado;
        // La foto va después, con el id del negocio nuevo. Si falla, el negocio igual quedó registrado.
        let fotoFallo = null;
        if (!editar && fotoB64 && guardado) {
          enviar.querySelector('span').textContent = 'Subiendo la foto…';
          try {
            const conFoto = G.normalizarMio(await S.subirFotoNegocio(guardado.id, fotoB64), N.URL_API);
            if (conFoto) guardado = conFoto;
          } catch (err) {
            if (err?.codigo === 'sin_sesion') return;
            fotoFallo = err;
          }
        }
        alGuardar?.(guardado);
        if (cerrado) return;
        listo(guardado, fotoFallo, { sinCambios });
      });
    },
  });
}

/* ---------------- Mis negocios ---------------- */
const EXPLICACION = {
  pendiente: () => 'interOS lo está revisando. Todavía no sale en la app.',
  publicado: (mun) => `Ya sale en «Negocios de ${mun}». Si lo cambias, vuelve a revisión.`,
  // Guardarlo, aun sin cambios, lo devuelve a revisión (el motivo pudo no pedir cambios: «verifica tu WhatsApp»).
  rechazado: () => 'No lo publicamos. Corrige lo que dice el motivo y guárdalo: vuelve a revisión.',
  // Uno retirado no se edita, no se le cambia la foto ni se borra (409 negocio_retirado) y cuenta para el máximo.
  retirado: () => 'interOS lo retiró de la app: ya no se puede cambiar ni borrar, y cuenta entre tus negocios. Si crees que es un error, escríbenos a info@taxicun.com.',
};

function abrirMisNegocios(c) {
  const { N, G, S, app, avisos } = c;
  const urls = []; // blob: de las fotos sin publicar, para soltarlas al cerrar
  return abrirPanel(app, {
    titulo: 'Mis negocios',
    clase: 'a-panel-ng a-panel-ng-mios',
    alCerrar: () => urls.forEach((u) => URL.revokeObjectURL(u)),
    construir(cuerpo) {
      const intro = h('p', { clase: 'a-sub', 'data-ng-mios-intro': '' });
      const error = h('p', { clase: 'a-error', role: 'alert', 'data-error': '' });
      const lista = h('div', { clase: 'a-ng-mios', 'data-ng-mios-lista': '', 'aria-live': 'polite' });
      const otro = h('button', { type: 'button', clase: 'a-btn a-btn-tinta a-btn-bloque', 'data-ng-otro': '', hidden: true }, ico('mas', 18), h('span', { texto: 'Registra un negocio' }));
      cuerpo.append(intro, error, lista, otro);
      let datos = null;

      const alGuardar = (n) => {
        if (n === null) return cargar(); // 409: lo de esta lista también cambió
        if (n && datos) {
          const i = datos.negocios.findIndex((x) => x.id === n.id);
          if (i >= 0) datos.negocios[i] = n;
          else datos.negocios.push(n);
          pintar();
        } else cargar();
      };
      otro.addEventListener('click', () => abrirRegistro(c, { alGuardar, desdeMios: true }));

      function pintar() {
        if (!datos) return;
        const { negocios, maximo } = datos;
        intro.textContent = negocios.length
          ? `Puedes registrar hasta ${maximo} negocios. Cada cambio vuelve a revisión antes de salir en la app.`
          : 'Todavía no has registrado negocios. Registrar el tuyo es gratis: interOS lo revisa antes de publicarlo.';
        otro.hidden = negocios.length >= maximo;
        otro.querySelector('span').textContent = negocios.length ? 'Registra otro negocio' : 'Registra tu negocio';
        lista.replaceChildren(...negocios.map(tarjetaMia));
      }

      function tarjetaMia(n) {
        const mun = c.nombreMun(n.municipio);
        const art = h('article', { clase: 'a-ng-mio', 'data-mio': n.id, 'data-estado': n.estado });
        const subir = h('input', { type: 'file', accept: 'image/*', 'data-ng-mio-foto-archivo': '' });
        const accionFoto = h('span', { texto: n.foto ? 'Cambiar foto' : 'Agregar foto' });
        const acciones = h('div', { clase: 'a-ng-mio-acciones' });
        if (n.estado !== 'retirado') {
          const editar = h('button', { type: 'button', clase: 'a-btn a-btn-suave a-btn-chico', 'data-ng-editar': '' }, ico('lapiz', 16), h('span', { texto: 'Editar' }));
          editar.addEventListener('click', () => abrirRegistro(c, { negocio: n, alGuardar, desdeMios: true }));
          acciones.append(editar, h('label', { clase: 'a-btn a-btn-suave a-btn-chico a-ng-foto-btn' }, ico('camara', 16), accionFoto, subir));
        }
        // Uno retirado no se borra (409 negocio_retirado): se queda con su motivo.
        const borrar = n.estado === 'retirado' ? null : h('button', { type: 'button', clase: 'a-btn-texto a-texto-peligro', 'data-ng-borrar': '' }, ico('basura', 16), h('span', { texto: 'Borrar' }));
        if (borrar) acciones.append(borrar);
        art.append(...[
          h('div', { clase: 'a-ng-mio-cabeza' },
            fotoMia(N, n, 'a-ng-mini', urls),
            h('span', { clase: 'a-ng-mio-txt' },
              h('strong', { texto: n.nombre }),
              h('small', { texto: [G.CATEGORIA_UNA[n.categoria], mun].filter(Boolean).join(' · ') }),
              h('span', { clase: 'a-ng-estado', 'data-ng-estado': n.estado, texto: G.ESTADOS[n.estado] }))),
          h('p', { clase: 'a-ng-mio-exp', texto: EXPLICACION[n.estado](mun || 'tu municipio') }),
          n.motivo ? h('p', { clase: 'a-ng-motivo', 'data-ng-motivo': '' }, h('strong', { texto: 'Motivo: ' }), h('span', { texto: n.motivo })) : null,
          acciones.childElementCount ? acciones : null,
        ].filter(Boolean));

        subir.addEventListener('change', async () => {
          const archivo = subir.files?.[0];
          subir.value = '';
          if (!archivo) return;
          error.textContent = '';
          art.classList.add('a-ng-subiendo');
          art.setAttribute('aria-busy', 'true');
          accionFoto.textContent = 'Subiendo…';
          try {
            const imagen = await N.abierto.fotoParaSubir(archivo, { lado: LADO_FOTO });
            const r = G.normalizarMio(await S.subirFotoNegocio(n.id, imagen), N.URL_API);
            if (r) alGuardar(r);
            // La misma foto otra vez no cambia nada en el servidor (ni el estado ni la versión).
            const igual = r && Number.isInteger(r.version) && r.version === n.version && r.estado === n.estado;
            if (igual) avisos?.mostrar({ titulo: 'Es la misma foto', cuerpo: `No cambió nada: tu negocio sigue «${G.ESTADOS[r.estado]}».`, tipo: 'info' });
            else avisos?.mostrar({ titulo: 'Foto lista', cuerpo: 'Tu negocio volvió a revisión: interOS revisa la foto antes de publicarla.', tipo: 'exito' });
          } catch (err) {
            if (err?.codigo === 'sin_sesion') return;
            error.textContent = S.textoErrorNegocio(err?.codigo ? err : 'foto_invalida');
            if (err?.codigo === 'negocio_cambiado' || err?.codigo === 'negocio_retirado') cargar();
            else pintar();
          }
        });
        borrar?.addEventListener('click', async () => {
          const si = await modal(app, {
            titulo: `¿Borrar «${n.nombre}»?`,
            texto: 'Se borra con su foto y deja de salir en la app. Esto no se puede deshacer.',
            acciones: [{ texto: 'Cancelar', valor: false, clase: 'a-btn-suave' }, { texto: 'Borrar', valor: true, clase: 'a-btn-peligro', icono: 'basura' }],
          });
          if (!si) return;
          error.textContent = '';
          art.classList.add('a-ng-subiendo');
          try {
            datos = G.normalizarMios(await S.borrarNegocio(n.id), N.URL_API);
            pintar();
            avisos?.mostrar({ titulo: 'Negocio borrado', cuerpo: `«${n.nombre}» ya no sale en TaxiCun.`, tipo: 'info' });
          } catch (err) {
            art.classList.remove('a-ng-subiendo');
            if (err?.codigo === 'sin_sesion') return;
            if (err?.codigo === 'negocio_no_existe') return cargar();
            error.textContent = S.textoErrorNegocio(err);
            if (err?.codigo === 'negocio_retirado') cargar(); // lo retiraron mientras tanto: se ve con su motivo
          }
        });
        return art;
      }

      async function cargar() {
        if (!datos) lista.replaceChildren(h('div', { clase: 'a-esqueleto a-ng-esqueleto' }), h('div', { clase: 'a-esqueleto a-ng-esqueleto' }));
        try {
          const [r] = await Promise.all([S.misNegocios(), c.cargarMunicipios()]);
          datos = G.normalizarMios(r, N.URL_API);
          error.textContent = '';
          pintar();
        } catch (err) {
          if (err?.codigo === 'sin_sesion') return;
          if (!datos) lista.replaceChildren();
          error.textContent = S.textoErrorNegocio(err);
        }
      }
      cargar();
    },
  });
}

// ¿El servidor tiene «Negocios»? (para el botón del inicio y el menú; el pasajero lo deja escondido hasta saberlo). Solo un
// servidor anterior a la 0.22.0 (404) dice que no; sin red o con otro error, el botón sale igual (la lista dice qué pasó).
export async function hayNegocios({ cliente }) {
  try {
    await cliente.municipios();
    return true;
  } catch (e) {
    return e?.motivo !== 'no_disponible';
  }
}
