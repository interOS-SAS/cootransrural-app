// App del conductor — diseño A «Ámbar Urbano».
// Barra superior oscura, interruptor grande de turno, solicitud entrante como
// hoja amarilla con cuenta regresiva y «deslizar para aceptar», barra de pasos
// del servicio y cobro con QR grande. La lógica vive en el núcleo (N).
// App nativa 1.2 (con los plugins nuevos, ver disenos/a/nativa.js): «Entrar con Face ID»,
// avisos de servicios nuevos con la app cerrada (se ofrecen al ponerse en turno la primera
// vez; tocar uno vuelve a poner en turno y trae la oferta) y bloqueo opcional con Face ID.
// Con el plugin UbicacionTurno (ubicación con la app minimizada): el aviso «Tu ubicación mientras
// estás conectado» al ponerse en turno la primera vez, nativo.vigilarTurno() en el controlador, el
// WebSocket que se cierra al minimizar también en viaje y los avisos si el plugin se detuvo solo.
// Ronda 4A (modo real, servidor 0.9.0; disenos/a/central.js): el «Pedido de la central» (chip, nombre sin estrellas,
// «Llamar a {nombre}», «Confirma que es {nombre}» e «Iniciar viaje» sin código, sin calificar), el botón de ayuda
// (en la barra y en la hoja del servicio: 123, «Avisar a la central» si la recibe y «Llamar a {coop}») y los avisos de
// la cooperativa (tarjeta, «De tu cooperativa» en «Avisos» y el toque de su notificación).
// Ronda A de «algoritmos» (modo real, servidor 0.14.0; nucleo/reparto.js): la tarjeta de la solicitud dice por qué le
// llegó («Turno de paradero» con «Eres el primero de la fila en …» y su nota, «Eres el más cercano · llegas en ~X min»,
// «Estás entre los más cercanos…», «Llevas más tiempo sin servicio») y «hasta el pasajero» usa el tiempo de la central;
// en turno y libre, el chip con su puesto en la fila del paradero; y los avisos de la fila. Todo como texto. Con un
// servidor anterior (o en «todos», o en las demos), nada de esto aparece.
// Promoción «Viaje gratis» (modo real, servidor 0.16.0; disenos/a/promo.js): en la oferta, «Viaje con promoción» con
// «TaxiCun te paga $X + bono $Y» y lo que paga el pasajero (y «Registra “Cómo me pagan”…» si no lo tiene; nunca bloquea
// aceptar); el chip en el viaje; la línea de «¿Cuánto cobras?»; en el cobro, «El pasajero no te paga» con «Terminar» o
// «Cobra $300 al pasajero» con los botones de siempre, la línea de lo que paga TaxiCun y lo que falta para recibirlo; y
// «Pagos de TaxiCun» en el menú (desde el primer viaje con promoción en este celular). Con un servidor anterior, nada.
import {
  el, esc, $, $$, icono, avatar, placa, chipPrueba, franjaCuadros, Hoja, crearAvisos, modal, elegirOpcion,
  abrirMenu, estrellas, casillasCodigo, deslizador, celularTexto, decimal, ponerTexto, capaRuta, puntoVisible,
  panelEscritorio, nombreCorto, avisoDemo,
} from './ui.js';
import * as EM from './empresa.js';
import { taxiLateral } from './ilustraciones.js';
import { abrirGanancias, abrirHistorial, abrirDocumentos, abrirMiTaxi, abrirAjustesConductor, abrirAvisosConductor } from './conductor-secciones.js';
import { ofrecerAvisos, ofrecerBiometria, ingresoBiometria, montarBloqueo, ofrecerSegundoPlano } from './nativa.js';
import { avisarPolitica, marcarPoliticaVista, politicaPendiente } from './politica.js';
import { seguirSos, montarAvisosCentral } from './central.js';
import { abrirComoMePagan } from './pago-qr.js';
import * as PR from './promo.js';
import { avisoConductor } from './lejos.js';

// Foto de portada del ingreso (generada para la web, sin marcas: ver img/web/creditos.json).
const FOTO_CONDUCTOR = new URL('./img/conductor.jpg', import.meta.url).href;

// Placas que acepta el servidor: ABC123 (carros) y ABC12D (motos).
const PLACA_VALIDA = /^[A-Z]{3}\d{3}$|^[A-Z]{3}\d{2}[A-Z]$/;

const PASOS = ['Recoger', 'Llegué', 'Viaje', 'Cobrar'];
// App nativa 1.2: una notificación tocada hace más que esto ya no pone en turno.
const AVISO_VIGENTE_MS = 2 * 60 * 1000;
const PASO_DE_FASE = { confirmando: 0, hacia_origen: 0, en_origen: 1, en_viaje: 2, cobrando: 3, calificar: 3 };
// Lote final: el taxi propio fuera de turno (gris; en turno, el amarillo de siempre).
const COLOR_TAXI_FUERA = '#9AA3AE';

export async function montar(raiz, { N, diseno = 'a', vitrina = false, taxicun = null }) {
  // Modo real: TaxiCun contra el servidor (app nativa o ?real=1). Sin él, todo
  // queda como en las 77 demos.
  const REAL = Boolean(EM.MODO_REAL ?? N.MODO_REAL);
  // App nativa (Capacitor): sin «Instalar», sin «App del pasajero» ni «Cambiar de municipio».
  const NATIVA = Boolean(EM.ES_NATIVA ?? N.ES_NATIVA);
  // Modo real con una sola cooperativa en servicio: «Cambiar de municipio» la volvería a abrir.
  const UNICA = REAL && Boolean(taxicun?.unica);
  // Cliente del servidor de TaxiCun (taxicun.com/api): solo se carga en modo real;
  // las demos no lo piden.
  const servidor = REAL ? await import('../../nucleo/servidor.js') : null;
  // TaxiCun abierto (8-dic-2026): los términos para conductores y los documentos que se piden (nucleo/abierto.js).
  const TERMINOS = N.abierto?.TERMINOS_CONDUCTOR || '';
  const DOCUMENTOS = N.abierto?.DOCUMENTOS || [];
  raiz.innerHTML = '';
  raiz.classList.add('a-raiz', 'a-raiz-conductor');
  if (EM.FICHA_EQUIVOCADA) {
    EM.pantallaSinFicha(raiz);
    return;
  }
  EM.aplicarColores();
  EM.aplicarFoto(raiz, { conductor: true });
  EM.marcarNoIndexar();
  // En la app nativa no va el panel de escritorio (es para abrir la web en el celular);
  // en el modo real de la web, su QR abre el modo real (sin ?real=1 sería la demo).
  if (!vitrina && !(REAL && NATIVA)) {
    raiz.append(panelEscritorio({
      titulo: `La app de los <em>conductores</em> de ${esc(EM.NOMBRE)}.`,
      texto: REAL
        ? 'Recibe servicios cerca de ti, navega hasta el pasajero, verifica su código y cobra en efectivo.'
        : 'Recibe servicios cerca de ti, navega hasta el pasajero, verifica su código y cobra con QR de prueba o en efectivo.',
      puntos: REAL
        ? ['Conéctate y desconéctate con un toque', 'Solicitudes con cuenta regresiva', 'Código de abordaje para viajar seguros', 'Ganancias del día']
        : ['Conéctate y desconéctate con un toque', 'Solicitudes con cuenta regresiva', 'Código de abordaje para viajar seguros', 'Ganancias del día y documentos al día'],
      // El QR abre la app de conductores de esta cooperativa con el mismo diseño;
      // dentro de TaxiCun, TaxiCun con esta cooperativa (?e=).
      url: REAL ? N.urlApp('conductor', { d: diseno, real: '1' }) : N.urlApp('conductor', { d: diseno }),
    }));
  }

  // En modo real el chip dice cómo va la conexión con la central (sin «MODO PRUEBA» ni sala).
  const chipConexion = REAL
    ? '<div class="a-chip-red a-chip-red-clara" data-conexion><span class="a-led"></span><span data-conexion-txt>Conectando…</span></div>'
    : `<div class="a-chip-red a-chip-red-clara${EM.ES_PROPUESTA ? ' a-chip-red-demo' : ''}" data-conexion><span class="a-led"></span><span data-conexion-txt>Solo este equipo</span><b>MODO PRUEBA</b>${avisoDemo()}</div>`;
  const app = el(`<div class="a-app a-conductor${REAL ? ' a-real' : ''}" data-vista="carga">
    <header class="a-cbarra">
      <button class="a-cbarra-menu" type="button" data-menu aria-label="Abrir menú"><span data-avatar>${avatar('')}</span><span class="a-barra-menu-ico">${icono('menu', { tam: 13, grosor: 3 })}</span></button>
      <div class="a-cbarra-txt"><strong data-movil>Conductor</strong><small data-nombre>${esc(EM.NOMBRE)}</small></div>
      <span class="a-chip-gps" data-gps title="Fuente de la ubicación"><span class="a-led"></span><span data-gps-txt>GPS…</span></span>
      ${REAL ? `<button class="a-icono-btn a-cbarra-sos" type="button" data-ayuda data-ayuda-barra aria-label="Ayuda: Línea 123 y la central" hidden>${icono('sos')}</button>` : ''}
      <button class="a-icono-btn a-cbarra-campana" type="button" data-campana aria-label="Avisos">${icono('campana')}<span class="a-insignia" data-insignia hidden></span></button>
    </header>
    ${chipConexion}
    <button class="a-flotante a-btn-ubicacion" type="button" data-centrar aria-label="Centrar el mapa en mi taxi">${icono('mira')}</button>
    <button class="a-fab-simular" type="button" data-simular hidden>${icono('chispa', { tam: 20 })}<span>Simular solicitud (demo)</span></button>
  </div>`);
  raiz.append(app);

  const barra = $(app, '.a-cbarra');
  const arriba = () => barra.offsetTop + barra.offsetHeight;
  let sinLeer = 0;
  const avisos = crearAvisos(app, {
    alAgregar: () => {
      sinLeer += 1;
      pintarCampana();
    },
  });
  const hoja = new Hoja(app, {
    etiqueta: 'Panel del servicio',
    tope: () => arriba() + 10,
    alCambiarAlto: () => {
      app.dataset.hoja = hoja?.estado || '';
    },
  });
  // El mapa va de último en el DOM (orden del tabulador) y sus marcadores no se enfocan.
  const divMapa = el('<div class="a-mapa" role="region" aria-label="Mapa del conductor"></div>');
  app.append(divMapa);
  const L = await N.cargarLeaflet();
  L.Marker.prototype.options.keyboard = false;
  // Las capas de CARTO del núcleo hoy devuelven «API KEY REQUIRED»: se usa OpenStreetMap.
  const m = await N.crearMapa(divMapa, { capa: 'claro', controles: false, zoom: 16, colorOrigen: '#15803D', colorDestino: '#121212', colorRuta: '#121212' });
  const ruta = capaRuta(m, { color: '#121212', grosor: 6 });
  let pulso = null;

  let c = null;
  const ui = {
    vista: null,
    solicitudVista: null,
    relojSolicitud: null,
    llegoEn: null,
    ultimoEncuadre: 0,
    rutaRef: null,
    centrado: false,
    limpiezas: [],
    calif: null,
    etiquetas: new Set(),
    ultimaPos: null,
    // Modo real: cuenta del servidor ({usuario, conductor} de GET /api/yo), pantalla
    // de cuenta abierta ('ingreso' | 'datos' | 'taxi' | 'revision' | 'app') y banderas.
    cuenta: null,
    // «Lejos de toda cooperativa» (9-oct): lo que se vio al registrar el taxi ({ correo, ubicacion, cerca }; ubicacion
    // null = sin GPS, sin respuesta de /api/cercania o cuenta exenta: no se bloquea ni se manda).
    lejos: null,
    pantalla: null,
    capa: null,
    relojReenvio: null,
    creando: null,
    revisando: false,
    saliendo: false,
    saludado: false,
    // Fase 3: el diálogo «La central te sacó de turno» abierto (la promesa) y su caja (para poner el motivo).
    modalSacado: null,
    cajaSacado: null,
    firmaYo: '',
    claveRevision: '',
    // App nativa 1.2: notificación tocada antes de tener el controlador, reloj de la oferta
    // que se espera tras tocarla y la capa de bloqueo.
    avisoTocado: null,
    relojOferta: null,
    bloqueo: null,
    // Promoción «Viaje gratis»: si tiene «Cómo me pagan» (null: no se sabe todavía; se pregunta con la primera oferta).
    conCobro: null,
  };
  // «Pagos de TaxiCun» sale en el menú desde el primer viaje con promoción en este celular.
  const CLAVE_PROMO = 'tc.promo.conductor';
  const tuvoPromo = () => {
    try {
      return localStorage.getItem(CLAVE_PROMO) === '1';
    } catch {
      return false;
    }
  };
  const anotarPromo = () => {
    try {
      localStorage.setItem(CLAVE_PROMO, '1');
    } catch {
      /* sin almacenamiento */
    }
  };

  /* ---------------- utilidades de mapa ---------------- */
  function encuadrar(puntos, { maxZoom = 17 } = {}) {
    const validos = puntos.filter(Boolean).map((x) => [x.lat, x.lng]);
    if (!validos.length) return;
    ui.ultimoEncuadre = Date.now();
    if (validos.length === 1) return centrarVisible({ lat: validos[0][0], lng: validos[0][1] }, Math.min(Math.max(m.mapa.getZoom(), 15), maxZoom));
    m.mapa.fitBounds(m.L.latLngBounds(validos), { paddingTopLeft: [46, arriba() + 50], paddingBottomRight: [46, hoja.alto + 40], maxZoom, animate: true });
  }
  function centrarVisible(punto, zoom, animar = true) {
    if (!punto) return;
    const z = zoom ?? m.mapa.getZoom();
    const t = m.mapa.getSize();
    const y = (arriba() + app.clientHeight - hoja.alto) / 2;
    const px = m.mapa.project([punto.lat, punto.lng], z).subtract(m.L.point(0, y - t.y / 2));
    m.mapa.setView(m.mapa.unproject(px, z), z, { animate: animar });
  }
  function ponerPulso(pos) {
    if (!pos) return;
    if (!pulso) {
      pulso = m.L.marker([pos.lat, pos.lng], {
        icon: m.L.divIcon({ className: 'a-radar a-radar-conductor', html: '<span></span><span></span>', iconSize: [200, 200], iconAnchor: [100, 100] }),
        interactive: false,
        keyboard: false,
        zIndexOffset: -200,
      }).addTo(m.mapa);
    } else pulso.setLatLng([pos.lat, pos.lng]);
  }
  function quitarPulso() {
    pulso?.remove();
    pulso = null;
  }

  /* ---------------- barra, menú y avisos ---------------- */
  function pintarCampana() {
    // Ronda 4A: también los avisos de la cooperativa sin leer.
    const total = sinLeer + (c?.bandeja?.sinLeer?.() || 0);
    const b = $(app, '[data-insignia]');
    b.hidden = total === 0;
    b.textContent = total > 9 ? '9+' : String(total);
  }
  $(app, '[data-campana]').addEventListener('click', () => {
    sinLeer = 0;
    pintarCampana();
    abrirAvisosConductor(ctx());
  });
  $(app, '[data-menu]').addEventListener('click', abrirMenuConductor);
  // Ronda 4A: «¿Necesitas ayuda?» desde la barra o desde la hoja del servicio.
  app.addEventListener('click', (ev) => {
    if (ev.target.closest?.('[data-ayuda]')) abrirAyuda();
  });
  // Pulsación larga: diagnóstico del mapa en pantalla (nucleo/mapa.js; el mapa en blanco tras un rato en reposo).
  m.vigilarDiagnostico($(app, '[data-centrar]'));
  $(app, '[data-centrar]').addEventListener('click', () => {
    const e = c?.estado;
    if (!e?.pos) return;
    if (e.viaje) encuadrar([e.pos, e.viaje.fase === 'en_viaje' ? e.viaje.destino : e.viaje.origen]);
    else centrarVisible(e.pos, 16);
  });
  $(app, '[data-simular]').addEventListener('click', async (ev) => {
    const b = ev.currentTarget;
    if (!c || REAL || b.classList.contains('a-ocupado')) return;
    b.classList.add('a-ocupado');
    ponerTexto(b, 'span', 'Buscando un pasajero de prueba…');
    try {
      await c.simularSolicitud();
    } catch (err) {
      avisos.mostrar({ titulo: 'No se pudo simular', cuerpo: err.message, tipo: 'error' });
    }
    b.classList.remove('a-ocupado');
    ponerTexto(b, 'span', 'Simular solicitud (demo)');
  });

  // Datos del conductor para la barra, el menú y la vista libre. En modo real, mientras
  // no llega la bienvenida de la central (que los guarda en el perfil), se usan los de
  // la cuenta aprobada (GET /api/yo). En las demos es solo el perfil local.
  function yoConductor() {
    const yo = N.perfil.conductor();
    if (yo || !REAL) return yo;
    const dc = ui.cuenta?.conductor;
    if (!dc || dc.estado !== 'aprobado') return null;
    return { movil: dc.movil || '', placa: dc.placa || '', vehiculo: dc.vehiculo || '', color: dc.color || '', nombre: ui.cuenta.usuario?.nombre || '' };
  }

  function pintarBarra() {
    const yo = yoConductor();
    $(app, '[data-avatar]').innerHTML = avatar(yo?.nombre || '');
    ponerTexto(app, '[data-movil]', yo ? `Móvil ${yo.movil}` : 'Conductor');
    ponerTexto(app, '[data-nombre]', yo ? [yo.nombre, yo.placa].filter(Boolean).join(' · ') || EM.NOMBRE : EM.NOMBRE);
  }

  // Calificación y viajes del conductor: en modo real solo si el servidor los manda
  // (la bienvenida no los trae y «0,0 · 0 viajes» sería falso).
  function lineaCalificacion(yo) {
    if (!REAL) return `<span class="a-menu-cal">${icono('estrella', { tam: 14 })} ${decimal(yo.calificacion)} · ${Number(yo.viajes || 0).toLocaleString('es-CO')} viajes</span>`;
    const cal = Number(yo.calificacion) > 0 ? decimal(yo.calificacion) : '';
    const viajes = Number(yo.viajes) > 0 ? `${Number(yo.viajes).toLocaleString('es-CO')} viajes` : '';
    if (!cal && !viajes) return '';
    return `<span class="a-menu-cal">${cal ? icono('estrella', { tam: 14 }) : ''} ${esc(EM.unir([cal, viajes]))}</span>`;
  }

  function abrirMenuConductor() {
    const yo = yoConductor();
    if (!yo) return;
    const r = N.perfil.resumenDelDia();
    abrirMenu(app, {
      clase: 'a-menu-oscuro',
      cabeza: `${franjaCuadros()}
        <div class="a-menu-perfil">${avatar(yo.nombre, 'a-avatar-grande')}
          <div><strong>${esc(yo.nombre)}</strong><span>Móvil ${esc(yo.movil)} · ${esc(yo.placa)}</span>
          ${lineaCalificacion(yo)}</div>
        </div>`,
      items: [
        { icono: 'grafica', texto: 'Ganancias', detalle: `Hoy: ${N.pesos(r.ganado)} en ${r.viajes} ${r.viajes === 1 ? 'viaje' : 'viajes'}`, accion: () => abrirGanancias(ctx()) },
        { icono: 'reloj', texto: 'Historial', detalle: 'Tus servicios', accion: () => abrirHistorial(ctx()) },
        // En modo real no hay documentos de ejemplo.
        !REAL && { icono: 'documento', texto: 'Documentos', detalle: 'SOAT, técnico-mecánica, licencia', accion: () => abrirDocumentos(ctx()) },
        { icono: 'auto', texto: 'Mi taxi', detalle: REAL ? EM.unir([yo.vehiculo, yo.placa]) : `${yo.vehiculo} · ${yo.placa}`, accion: () => abrirMiTaxi(ctx()) },
        REAL && { icono: 'dinero', texto: 'Cómo me pagan', detalle: 'Tu QR o tu llave para transferencias', accion: () => abrirComoMePagan(ctx()) },
        REAL && tuvoPromo() && { icono: 'regalo', texto: 'Pagos de TaxiCun', detalle: 'Los viajes gratis de la promoción', accion: abrirPagosPromo },
        { icono: 'ajustes', texto: 'Ajustes', detalle: REAL ? 'GPS, sonido, tu cuenta' : 'GPS, sonido, sala, diseño', accion: () => abrirAjustesConductor(ctx()) },
        { separador: true },
        EM.EN_TAXICUN && !UNICA && { icono: 'pin', texto: 'Cambiar de municipio', detalle: `Ahora: ${EM.PUEBLO} · ${EM.NOMBRE}`, accion: cambiarMunicipio },
        !NATIVA && { icono: 'usuario', texto: 'App del pasajero', detalle: 'Abrir la app para pedir taxi', href: EM.urlOtraApp('pasajero', diseno), clase: 'a-menu-marca' },
        { icono: 'salir', texto: 'Cerrar sesión', accion: cerrarSesion, clase: 'a-menu-peligro' },
        REAL && { icono: 'basura', texto: 'Eliminar mi cuenta', detalle: 'Borra tu cuenta y tu registro', accion: eliminarCuenta, clase: 'a-menu-peligro' },
      ].filter(Boolean),
      pie: `<div class="a-menu-pie-marca">${EM.marcaIcono(30)}<div><strong>${esc(EM.NOMBRE)} · Conductores</strong>${EM.LEMA ? `<small>${esc(EM.LEMA)}</small>` : ''}</div></div>
        ${EM.EN_TAXICUN ? `<div class="a-menu-pie-tc">${EM.iconoApp(18)}<span>${esc(EM.TEXTO_DESARROLLO)}</span></div>` : ''}
        ${REAL
          ? `<div class="a-menu-pie-estado"><span><span class="a-led ${estadoCentral() === 'en_linea' ? 'a-led-vivo' : ''}"></span>${esc(textoCentral())}</span></div>`
          : `<div class="a-menu-pie-estado">${chipPrueba('MODO PRUEBA')}${avisoDemo('a-chip-demo a-chip-demo-claro')}<span><span class="a-led ${c?.estado.conexion === 'en-vivo' ? 'a-led-vivo' : ''}"></span>${c?.estado.conexion === 'en-vivo' ? 'En vivo' : 'Solo este equipo'} · sala «${esc(c?.estado.sala || N.salaActual())}»</span></div>`}`,
    });
  }

  // Promoción «Viaje gratis»: «Pagos de TaxiCun», las condiciones y «Cómo me pagan».
  function abrirPagosPromo() {
    if (c) PR.abrirPagosTaxiCun({ app, c, avisos, abrirComoMePagan: () => abrirComoMePagan(ctx()) });
  }
  const accionesPromo = {
    comoMePagan: () => {
      ui.conCobro = null; // al volver se pregunta otra vez
      abrirComoMePagan(ctx());
    },
    condiciones: () => c && PR.aceptarCondiciones({ app, c, avisos }),
  };
  // ¿Tiene «Cómo me pagan»? Se pregunta una vez, con la primera oferta con promoción (sin red: no se dice nada).
  function revisarCobroPromo() {
    if (ui.conCobro !== null || ui.revisandoCobro) return;
    ui.revisandoCobro = true;
    N.cobro.miCobro()
      .then((m) => {
        ui.conCobro = Boolean(m);
        const nota = $(app, '.a-solicitud [data-sol-promo-registrar]');
        if (nota && !ui.conCobro) {
          nota.textContent = N.promo.textosOferta({ cubre: 0, bono: 0, pasajeroPaga: 0 }, { sinComoMePagan: true }).registrar;
          nota.hidden = false;
        }
      })
      .catch(() => {})
      .finally(() => {
        ui.revisandoCobro = false;
      });
  }

  // Devuelve true si cerró la sesión.
  async function cerrarSesion() {
    if (c?.estado.viaje) {
      avisos.mostrar({ titulo: 'Tienes un servicio en curso', cuerpo: 'Termínalo o cancélalo antes de cerrar sesión.', tipo: 'alerta' });
      return false;
    }
    const ok = await modal(app, {
      titulo: '¿Cerrar sesión?',
      texto: 'Te desconectamos y dejas de recibir solicitudes.',
      acciones: [{ texto: 'Cancelar', valor: false }, { texto: 'Cerrar sesión', valor: true, clase: 'a-btn-peligro' }],
    });
    if (!ok) return false;
    if (REAL) {
      await cerrarSesionReal();
      return true;
    }
    c?.desconectar();
    N.perfil.cerrarSesionConductor();
    pintarBarra();
    mostrarIngreso();
    return true;
  }

  // Solo dentro de TaxiCun: vuelve a la lista de municipios (no con un servicio en curso).
  function cambiarMunicipio() {
    if (c?.estado.viaje) {
      avisos.mostrar({ titulo: 'Tienes un servicio en curso', cuerpo: 'Termínalo o cancélalo antes de cambiar de municipio.', tipo: 'alerta' });
      return;
    }
    c?.desconectar();
    location.href = EM.urlCambiarMunicipio('conductor');
  }

  function ctx() {
    return { N, app, c, avisos, diseno, cambiarMunicipio, real: REAL, nativa: NATIVA, unica: UNICA, cuenta: ui.cuenta, yo: yoConductor(), cerrarSesion, eliminarCuenta };
  }

  /* ---------------- ingreso ---------------- */
  function mostrarIngreso() {
    const capa = el(`<div class="a-ingreso" role="dialog" aria-modal="true" aria-label="Ingreso de conductores">
      <div class="a-ingreso-arte a-ingreso-con-foto">
        ${franjaCuadros()}
        <div class="a-ingreso-taxi" aria-hidden="true">${taxiLateral({ ancho: 270, movil: EM.MOVIL_DEMO })}</div>
        <div class="a-ingreso-carretera" aria-hidden="true"></div>
        <!-- Portada: foto de un conductor (si no carga, queda el taxi dibujado). -->
        <img class="a-ingreso-foto" src="${FOTO_CONDUCTOR}" alt="" decoding="async">
        <span class="a-ingreso-chip" aria-hidden="true">${icono('auto', { tam: 20 })} Móvil <b>${esc(EM.MOVIL_DEMO)}</b></span>
        <div class="a-marca a-marca-clara${EM.EN_TAXICUN ? ' a-marca-tc' : ''}">${EM.encabezadoMarca({ tam: 46, detalle: EM.EN_TAXICUN ? `App del conductor · ${EM.PUEBLO}` : 'App del conductor' })}</div>
      </div>
      <form class="a-ingreso-form" novalidate>
        <h1>Empieza tu turno</h1>
        <p class="a-sub">Ingresa con tu número de móvil y tu PIN de 4 dígitos.</p>
        <label class="a-campo">
          <span>${EM.MOVIL_MAXIMO < 999 ? `Número de móvil (001 a ${String(EM.MOVIL_MAXIMO).padStart(3, '0')})` : 'Número de móvil (3 dígitos)'}</span>
          <span class="a-campo-tel"><span class="a-prefijo">MÓVIL</span><input name="movil" inputmode="numeric" maxlength="3" placeholder="${esc(EM.MOVIL_DEMO)}" autocomplete="username" required></span>
        </label>
        <p class="a-hola" data-hola aria-live="polite"></p>
        <div class="a-campo"><span id="a-pin-txt">PIN de 4 dígitos</span><div data-pin></div></div>
        <div class="a-pista">${icono('info', { tam: 18 })}<span>Demo: móvil <b data-movil-demo>${esc(EM.MOVIL_DEMO)}</b>, PIN <b>1234</b> (cualquier PIN de 4 dígitos sirve).</span></div>
        <p class="a-error" data-error role="alert"></p>
        <button type="submit" class="a-btn a-btn-primario a-btn-grande">${icono('volante', { tam: 20 })}<span>Ingresar</span></button>
        <a class="a-btn-texto" href="${esc(EM.urlOtraApp('pasajero', diseno))}" data-ir-pasajero>¿Eres pasajero? Abre la app para pedir taxi</a>
        ${EM.EN_TAXICUN ? `<button type="button" class="a-btn-texto a-tc-cambiar" data-cambiar-municipio>${icono('pin', { tam: 16 })}<span>Cambiar de municipio</span></button>` : ''}
      </form>
    </div>`);
    app.append(capa);
    const foto = capa.querySelector('.a-ingreso-foto');
    const fotoLista = () => capa.querySelector('.a-ingreso-arte').classList.add('a-foto-lista');
    if (foto.complete && foto.naturalWidth) fotoLista();
    else foto.addEventListener('load', fotoLista, { once: true });
    foto.addEventListener('error', () => foto.remove(), { once: true });
    capa.querySelector('[data-cambiar-municipio]')?.addEventListener('click', cambiarMunicipio);
    const f = $(capa, 'form');
    const pin = casillasCodigo({ etiqueta: 'PIN', secreto: true });
    $(capa, '[data-pin]').append(pin.el);
    const hola = $(capa, '[data-hola]');
    f.movil.addEventListener('input', () => {
      f.movil.value = f.movil.value.replace(/\D/g, '').slice(0, 3);
      const n = Number(f.movil.value);
      const base = N.CONDUCTORES_DEMO?.find((x) => Number(x.movil) === n);
      hola.textContent = base ? `Hola, ${base.nombre} · ${base.placa}` : '';
      if (f.movil.value.length === 3) pin.enfocar();
    });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const error = $(capa, '[data-error]');
      const n = Number(f.movil.value);
      if (!f.movil.value || !Number.isInteger(n) || n < 1 || n > EM.MOVIL_MAXIMO) {
        error.textContent = `Escribe un número de móvil entre 001 y ${String(EM.MOVIL_MAXIMO).padStart(3, '0')}.`;
        f.movil.classList.add('a-invalido');
        f.movil.focus();
        return;
      }
      if (!/^\d{4}$/.test(pin.valor())) {
        error.textContent = 'Escribe tu PIN de 4 dígitos.';
        pin.error();
        pin.enfocar();
        return;
      }
      N.perfil.ingresarConductor({ movil: String(n).padStart(3, '0'), pin: pin.valor() });
      capa.classList.add('a-sale');
      setTimeout(() => capa.remove(), 320);
      pintarBarra();
      const yo = N.perfil.conductor();
      avisos.mostrar({ titulo: `¡Buen turno, ${nombreCorto(yo.nombre)}!`, cuerpo: 'Conéctate para empezar a recibir servicios.', tipo: 'exito' });
      ui.vista = null;
      pintar();
    });
    // Foco inicial en el móvil, salvo que la persona ya esté escribiendo (si no, el
    // foco tardío le quitaría el PIN a quien escribe rápido).
    setTimeout(() => {
      if (!capa.contains(document.activeElement)) f.movil.focus({ preventScroll: true });
    }, 300);
  }

  /* ---------------- cuenta real (servidor taxicun.com/api) ---------------- */
  // Solo en modo real. Flujo: correo → código de 6 dígitos → «Tus datos» (si falta
  // nombre o celular) → «Tu taxi» (si no hay registro) → «Tu registro está en
  // revisión» (pendiente o suspendido) → aprobado: se crea el controlador y se abre
  // el bus con la central. Todo va en una capa .a-ingreso con la portada de la foto.

  // Taxi dibujado de la portada: con el móvil de la cuenta, o sin número (nunca el de la demo).
  function taxiPortada(movil = '') {
    const svg = taxiLateral({ ancho: 270, movil });
    return movil ? svg : svg.replace(/<text[^>]*>MÓVIL[^<]*<\/text>/, '');
  }

  function capaCuenta() {
    if (ui.capa?.isConnected && !ui.capa.classList.contains('a-sale')) return ui.capa;
    const capa = el(`<div class="a-ingreso a-ingreso-real" role="dialog" aria-modal="true" aria-label="Cuenta de conductor">
      <div class="a-ingreso-arte a-ingreso-con-foto">
        ${franjaCuadros()}
        <div class="a-ingreso-taxi" aria-hidden="true">${taxiPortada(ui.cuenta?.conductor?.movil || '')}</div>
        <div class="a-ingreso-carretera" aria-hidden="true"></div>
        <img class="a-ingreso-foto" src="${FOTO_CONDUCTOR}" alt="" decoding="async">
        <div class="a-marca a-marca-clara${EM.EN_TAXICUN ? ' a-marca-tc' : ''}">${EM.encabezadoMarca({ tam: 46, detalle: EM.EN_TAXICUN ? `App del conductor · ${EM.PUEBLO}` : 'App del conductor' })}</div>
      </div>
      <div class="a-ingreso-paso" data-paso-cuenta></div>
    </div>`);
    app.append(capa);
    const foto = capa.querySelector('.a-ingreso-foto');
    const fotoLista = () => capa.querySelector('.a-ingreso-arte').classList.add('a-foto-lista');
    if (foto.complete && foto.naturalWidth) fotoLista();
    else foto.addEventListener('load', fotoLista, { once: true });
    foto.addEventListener('error', () => foto.remove(), { once: true });
    ui.capa = capa;
    return capa;
  }

  // Pone un paso en la capa de cuenta y devuelve su contenedor.
  function ponerPaso(pantalla, etiqueta, html) {
    const capa = capaCuenta();
    clearInterval(ui.relojReenvio);
    ui.pantalla = pantalla;
    if (pantalla !== 'revision') ui.claveRevision = '';
    capa.setAttribute('aria-label', etiqueta);
    const caja = $(capa, '[data-paso-cuenta]');
    caja.innerHTML = html;
    caja.classList.remove('a-entra');
    void caja.offsetWidth;
    caja.classList.add('a-entra');
    capa.scrollTop = 0;
    return caja;
  }

  function cerrarCapaCuenta() {
    clearInterval(ui.relojReenvio);
    const capa = ui.capa;
    ui.capa = null;
    ui.claveRevision = '';
    if (!capa) return;
    capa.classList.add('a-sale');
    setTimeout(() => capa.remove(), 320);
  }

  // Foco inicial, salvo que la persona ya esté escribiendo.
  function enfocar(nodo, ms = 300) {
    setTimeout(() => {
      if (nodo?.isConnected && !ui.capa?.contains(document.activeElement)) nodo.focus({ preventScroll: true });
    }, ms);
  }

  // Botón ocupado mientras responde el servidor.
  function ocupar(boton, si) {
    if (!boton) return;
    boton.classList.toggle('a-ocupado', si);
    boton.disabled = si;
  }

  // Enlaces de abajo del ingreso: la app del pasajero (no en la app nativa) y el municipio. 20-oct: «Cambiar de municipio»
  // también en la app nativa con más de una cooperativa en servicio (Oscar en Villeta veía Subachoque, la que había
  // escogido antes, y no tenía cómo cambiarla).
  function enlacesIngreso() {
    const municipio = EM.EN_TAXICUN && !UNICA ? `<button type="button" class="a-btn-texto a-tc-cambiar" data-cambiar-municipio>${icono('pin', { tam: 16 })}<span>Cambiar de municipio</span></button>` : '';
    if (NATIVA) return municipio;
    return `<a class="a-btn-texto" href="${esc(EM.urlOtraApp('pasajero', diseno))}" data-ir-pasajero>¿Eres pasajero? Abre la app para pedir taxi</a>
      ${municipio}`;
  }

  // Paso 1: correo.
  function mostrarIngresoReal(correoPrevio = '') {
    const caja = ponerPaso('ingreso', 'Ingreso de conductores', `<form class="a-ingreso-form" novalidate>
        <h1>Empieza tu turno</h1>
        <p class="a-sub">Ingresa con tu correo. Te enviamos un código de 6 dígitos para entrar, sin contraseña.</p>
        <label class="a-campo">
          <span>Correo electrónico</span>
          <input name="correo" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="254" placeholder="tucorreo@ejemplo.com" value="${esc(correoPrevio)}" required>
        </label>
        <p class="a-error" data-error role="alert"></p>
        <button type="submit" class="a-btn a-btn-primario a-btn-grande">${icono('mensaje', { tam: 20 })}<span>Recibir código</span></button>
        <p class="a-nota-prueba a-ingreso-legal">${icono('candado', { tam: 16 })}<span>Al continuar aceptas la <a href="${esc(EM.urlPrivacidad())}" target="_blank" rel="noopener">política de privacidad</a>.</span></p>
        ${enlacesIngreso()}
      </form>`);
    caja.querySelector('[data-cambiar-municipio]')?.addEventListener('click', cambiarMunicipio);
    const f = $(caja, 'form');
    const error = $(caja, '[data-error]');
    // App nativa 1.2: «Entrar con Face ID» arriba del correo si hay una llave guardada (sin
    // abrir el teclado del correo mientras se revisa).
    const conBio = Boolean(NATIVA && N.nativo?.biometriaPosible?.());
    ingresoBiometria({
      N,
      alEntrar: (r) => {
        // Como tras el código: el perfil local lo vuelve a llenar la central.
        N.perfil.cerrarSesionConductor();
        seguirConCuenta(r, { recienEntra: true });
      },
      alError: (texto) => {
        error.textContent = texto;
      },
    }).then((bloque) => {
      if (!f.isConnected) return;
      if (bloque) {
        $(f, '.a-campo')?.before(bloque);
        bloque.querySelector('[data-entrar-bio]')?.focus({ preventScroll: true });
      } else if (conBio) enfocar(f.correo, 0);
    }).catch(() => {});
    f.correo.addEventListener('input', () => {
      f.correo.classList.remove('a-invalido');
      error.textContent = '';
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const correo = f.correo.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        error.textContent = 'Escribe un correo válido, por ejemplo tunombre@gmail.com.';
        f.correo.classList.add('a-invalido');
        f.correo.focus();
        return;
      }
      const b = $(f, '[type="submit"]');
      if (b.disabled) return;
      ocupar(b, true);
      try {
        await servidor.pedirCodigo(correo);
        pasoCodigo(correo);
      } catch (err) {
        ocupar(b, false);
        // Ya se pidió un código hace menos de un minuto: el que llegó sirve.
        if (err?.codigo === 'espera_un_minuto') {
          pasoCodigo(correo, { yaEnviado: true });
          return;
        }
        error.textContent = servidor.textoError(err);
        if (err?.codigo === 'correo_invalido') f.correo.classList.add('a-invalido');
      }
    });
    if (!conBio) enfocar(f.correo);
  }

  // Paso 2: código de 6 dígitos que llegó al correo.
  function pasoCodigo(correo, { yaEnviado = false } = {}) {
    const caja = ponerPaso('ingreso', 'Código del correo', `<form class="a-ingreso-form" novalidate>
        <h1>Revisa tu correo</h1>
        <p class="a-sub a-ingreso-correo">Escribe el código de 6 dígitos que ${yaEnviado ? 'te enviamos hace poco a' : 'enviamos a'} <strong>${esc(correo)}</strong>. Si no lo ves, busca en «Spam» o «Promociones».</p>
        <div class="a-campo"><span>Código del correo</span><div data-casillas></div></div>
        <p class="a-error" data-error role="alert"></p>
        <button type="submit" class="a-btn a-btn-primario a-btn-grande" disabled>${icono('volante', { tam: 20 })}<span>Entrar</span></button>
        <div class="a-ingreso-acciones">
          <button type="button" class="a-btn-texto" data-reenviar disabled>Reenviar código en 60 s</button>
          <button type="button" class="a-btn-texto" data-cambiar-correo>Cambiar correo</button>
        </div>
      </form>`);
    const f = $(caja, 'form');
    const error = $(caja, '[data-error]');
    const entrarBtn = $(f, '[type="submit"]');
    let enviando = false;
    const intentar = async (codigo) => {
      if (enviando || !/^\d{6}$/.test(codigo)) return;
      enviando = true;
      ocupar(entrarBtn, true);
      try {
        const r = await servidor.entrar(correo, codigo);
        // «Al continuar aceptas la política de privacidad»: la vigente ya la aceptó (no se le muestra la tarjeta).
        marcarPoliticaVista(N);
        // Otra persona pudo usar este celular: el perfil local lo vuelve a llenar la central.
        N.perfil.cerrarSesionConductor();
        seguirConCuenta(r, { recienEntra: true });
        // App nativa 1.2: «¿Entrar con Face ID la próxima vez?».
        ofrecerBiometria(app, { N, correo: r?.usuario?.correo || correo, avisar: (a) => avisos.mostrar(a) }).catch(() => {});
      } catch (err) {
        enviando = false;
        entrarBtn.classList.remove('a-ocupado');
        entrarBtn.disabled = cas.valor().length !== 6;
        error.textContent = servidor.textoError(err);
        if (err?.codigo === 'codigo_invalido' || err?.codigo === 'codigo_vencido') {
          cas.error();
          setTimeout(() => cas.limpiar(), 700);
        }
        // Código vencido o agotado: el reenvío queda disponible ya.
        if (err?.codigo === 'codigo_vencido') reloj(0);
      }
    };
    const cas = casillasCodigo({
      n: 6,
      etiqueta: 'Código del correo',
      alCambiar: (v) => {
        entrarBtn.disabled = v.length !== 6 || enviando;
        if (v.length) error.textContent = '';
      },
      alCompletar: (v) => intentar(v),
    });
    // ui.js le pone la clase al pedir 6; se repite aquí por si acaso (no hace daño).
    cas.el.classList.add('a-casillas-6');
    $(caja, '[data-casillas]').append(cas.el);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      intentar(cas.valor());
    });
    $(caja, '[data-cambiar-correo]').addEventListener('click', () => mostrarIngresoReal(correo));
    const reenviar = $(caja, '[data-reenviar]');
    // El servidor deja pedir un código por minuto.
    function reloj(segundos = 60) {
      clearInterval(ui.relojReenvio);
      let s = segundos;
      const tic = () => {
        if (s <= 0) {
          clearInterval(ui.relojReenvio);
          reenviar.disabled = false;
          reenviar.textContent = 'Reenviar código';
        } else {
          reenviar.disabled = true;
          reenviar.textContent = `Reenviar código en ${s} s`;
        }
        s -= 1;
      };
      tic();
      if (segundos > 0) ui.relojReenvio = setInterval(tic, 1000);
    }
    reloj(60);
    reenviar.addEventListener('click', async () => {
      if (reenviar.disabled) return;
      reenviar.disabled = true;
      try {
        await servidor.pedirCodigo(correo);
        error.textContent = '';
        avisos.mostrar({ titulo: 'Te enviamos otro código', cuerpo: `Revisa ${correo}. El código anterior ya no sirve.`, tipo: 'info' });
        cas.limpiar();
        reloj(60);
      } catch (err) {
        error.textContent = servidor.textoError(err);
        reloj(err?.codigo === 'espera_un_minuto' ? 60 : 0);
      }
    });
    setTimeout(() => {
      if (caja.isConnected) cas.enfocar();
    }, 350);
  }

  // Motivo del estado del conductor (servidor 0.6.0): motivo_conductor de GET /api/yo (o conductor.motivo).
  // Texto plano de hasta 200 caracteres; cualquier otra cosa se ignora.
  function motivoDe(r) {
    const m = [r?.motivo_conductor, r?.conductor?.motivo, r?.motivo].find((x) => typeof x === 'string') || '';
    return N.textoPlano ? N.textoPlano(m, 200) : '';
  }
  const motivoConductor = () => ui.cuenta?.motivo || '';

  // Decide a dónde va el conductor según su cuenta ({usuario, conductor} del servidor).
  function seguirConCuenta(r, { recienEntra = false } = {}) {
    ui.cuenta = { usuario: r?.usuario || ui.cuenta?.usuario || {}, conductor: r?.conductor ?? null, motivo: motivoDe(r) };
    // Si en este celular estaban los datos de otra cuenta (historial, ganancias, el servicio
    // guardado), se borran antes de seguir.
    N.perfil.fijarDueno?.(ui.cuenta.usuario.correo);
    pintarBarra();
    const u = ui.cuenta.usuario;
    const dc = ui.cuenta.conductor;
    if (!u.nombre || !u.celular) return pasoDatos();
    if (!dc) return pasoTaxi();
    // TaxiCun abierto: mientras falten documentos (y no los haya dejado para después en esta apertura), primero las fotos.
    if (dc.estado === 'pendiente' && EM.ABIERTA && faltanDocumentos(dc).length && !ui.documentosDespues) return pasoDocumentos();
    if (dc.estado !== 'aprobado') return pantallaRevision();
    entrarAprobado({ saludar: recienEntra || ui.pantalla === 'revision' });
  }

  // Paso «Tus datos»: nombre y celular (PATCH /api/yo). Sin ellos el servidor no
  // deja registrar el taxi (completa_tu_perfil).
  function pasoDatos({ corrigiendo = false } = {}) {
    const u = ui.cuenta?.usuario || {};
    const caja = ponerPaso('datos', 'Tus datos', `<form class="a-ingreso-form" novalidate>
        <h1>Tus datos</h1>
        <p class="a-sub">Así te ven ${esc(EM.NOMBRE)} y el pasajero de cada servicio. Tu celular solo lo ve el pasajero que llevas, para llamarte.</p>
        ${u.correo ? `<p class="a-ingreso-cuenta">${icono('usuario', { tam: 16 })}<span>${esc(u.correo)}</span></p>` : ''}
        <label class="a-campo">
          <span>Nombre completo</span>
          <input name="nombre" autocomplete="name" autocapitalize="words" maxlength="80" placeholder="Ej.: Luis Alberto Rodríguez" value="${esc(u.nombre || '')}" required>
        </label>
        <label class="a-campo">
          <span>Celular</span>
          <span class="a-campo-tel"><span class="a-prefijo">+57</span><input name="celular" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="300 123 4567" maxlength="12" value="${esc(celularTexto(u.celular || ''))}" required></span>
        </label>
        <p class="a-error" data-error role="alert"></p>
        <button type="submit" class="a-btn a-btn-primario a-btn-grande">${icono('adelante', { tam: 20 })}<span>Continuar</span></button>
        <div class="a-ingreso-acciones">
          ${corrigiendo ? '<button type="button" class="a-btn-texto" data-volver>Volver</button>' : ''}
          <button type="button" class="a-btn-texto" data-salir>Cerrar sesión</button>
          <button type="button" class="a-btn-texto a-texto-peligro" data-eliminar>Eliminar mi cuenta</button>
        </div>
      </form>`);
    const f = $(caja, 'form');
    const error = $(caja, '[data-error]');
    f.celular.addEventListener('input', () => {
      const d = f.celular.value.replace(/\D/g, '').slice(0, 10);
      f.celular.value = celularTexto(d) || d;
    });
    f.addEventListener('input', (e) => {
      e.target.classList?.remove('a-invalido');
      if (!f.querySelector('.a-invalido')) error.textContent = '';
    });
    $(caja, '[data-volver]')?.addEventListener('click', () => pantallaRevision());
    $(caja, '[data-salir]').addEventListener('click', cerrarSesion);
    $(caja, '[data-eliminar]').addEventListener('click', eliminarCuenta);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nombre = f.nombre.value.trim().replace(/\s+/g, ' ');
      const celular = f.celular.value.replace(/\D/g, '');
      f.querySelectorAll('.a-invalido').forEach((x) => x.classList.remove('a-invalido'));
      const fallo = (campo, msj) => {
        error.textContent = msj;
        campo.classList.add('a-invalido');
        campo.focus();
      };
      if (nombre.length < 3 || !/[a-záéíóúñ]/i.test(nombre)) return fallo(f.nombre, 'Escribe tu nombre completo (mínimo 3 letras).');
      if (!/^3\d{9}$/.test(celular)) return fallo(f.celular, 'El celular debe tener 10 dígitos y empezar por 3.');
      const b = $(f, '[type="submit"]');
      if (b.disabled) return;
      ocupar(b, true);
      try {
        const cambio = nombre !== u.nombre || celular !== u.celular;
        const r = cambio ? await servidor.actualizarYo({ nombre, celular }) : null;
        ui.cuenta = {
          usuario: r?.usuario || { ...u, nombre, celular },
          conductor: r && 'conductor' in r ? r.conductor : ui.cuenta?.conductor ?? null,
          motivo: r ? motivoDe(r) : ui.cuenta?.motivo || '',
        };
        // El servidor toma el nombre y el celular al saludar: si el bus ya estaba abierto, se reabre.
        if (cambio && c?.real && c.bus.estado === 'en_linea') c.bus.reconectar();
        pintarBarra();
        if (corrigiendo || !ui.cuenta.conductor) pasoTaxi({ corrigiendo });
        else seguirConCuenta(ui.cuenta);
      } catch (err) {
        ocupar(b, false);
        if (err?.codigo === 'sin_sesion') return;
        error.textContent = servidor.textoError(err);
        if (err?.codigo === 'nombre_invalido') f.nombre.classList.add('a-invalido');
        if (err?.codigo === 'celular_invalido') f.celular.classList.add('a-invalido');
      }
    });
    enfocar(u.nombre ? f.celular : f.nombre);
  }

  // Paso «Tu taxi»: móvil, placa, vehículo y color (PUT /api/conductor). Queda pendiente
  // hasta que la cooperativa o interOS lo aprueben.
  // previo: lo que ya escribió (vuelve del aviso «lejos» con «Sí soy de …, continuar»); enviar: lo manda de una vez.
  function pasoTaxi({ corrigiendo = false, previo = null, enviar = false } = {}) {
    const dc = ui.cuenta?.conductor || {};
    // La primera vez (sin taxi registrado) es «registrarse»: ahí va el aviso «lejos» y la posición del registro.
    const primera = !corrigiendo && !ui.cuenta?.conductor;
    const base = previo || dc;
    const vehiculo = base.vehiculo || N.EMPRESA?.vehiculo || '';
    const color = base.color || N.EMPRESA?.colorTaxi || 'Amarillo';
    const caja = ponerPaso('taxi', 'Tu taxi', `<form class="a-ingreso-form" novalidate>
        <h1>Tu taxi</h1>
        <p class="a-sub">${esc(EM.ABIERTA ? 'Con estos datos y las fotos de tus documentos, TaxiCun revisa y aprueba tu registro.' : `Con estos datos ${EM.NOMBRE} revisa y aprueba tu registro.`)}</p>
        <div class="a-fila-2 a-fila-taxi">
          <label class="a-campo">
            <span>Número de móvil</span>
            <span class="a-campo-tel"><span class="a-prefijo">MÓVIL</span><input name="movil" inputmode="numeric" maxlength="3" placeholder="001" value="${esc(base.movil || '')}" autocomplete="off" required></span>
          </label>
          <label class="a-campo">
            <span>Placa</span>
            <input name="placa" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="7" placeholder="ABC123" value="${esc(base.placa || '')}" required>
          </label>
        </div>
        <div class="a-fila-2">
          <label class="a-campo"><span>Vehículo</span><input name="vehiculo" autocomplete="off" maxlength="60" placeholder="Marca y modelo" value="${esc(vehiculo)}"></label>
          <label class="a-campo"><span>Color</span><input name="color" autocomplete="off" maxlength="30" placeholder="Amarillo" value="${esc(color)}"></label>
        </div>
        ${EM.ABIERTA ? `<label class="a-campo"><span>Empresa a la que está afiliado tu taxi</span><input name="afiliadora" autocomplete="organization" maxlength="80" placeholder="La que te dio la tarjeta de operación" value="${esc(base.afiliadora || dc.abierto?.afiliadora || '')}"></label>
        <label class="a-check a-check-terminos"><input type="checkbox" name="terminos"${dc.abierto?.terminos === TERMINOS ? ' checked' : ''}><span class="a-check-caja">${icono('check', { tam: 16, grosor: 3 })}</span><span>Acepto los <a href="${esc(N.urlDelSitio('terminos-conductores/'))}" target="_blank" rel="noopener">términos para conductores</a> y que TaxiCun revise mis documentos.</span></label>` : ''}
        ${corrigiendo ? `<p class="a-nota-prueba">${icono('info', { tam: 16 })}<span>Si cambias el móvil o la placa, tu registro vuelve a revisión.</span></p>` : ''}
        <p class="a-error" data-error role="alert"></p>
        <button type="submit" class="a-btn a-btn-primario a-btn-grande">${icono('auto', { tam: 20 })}<span>${corrigiendo ? 'Guardar cambios' : EM.ABIERTA ? 'Seguir con mis documentos' : 'Enviar registro'}</span></button>
        <div class="a-ingreso-acciones">
          <button type="button" class="a-btn-texto" data-volver>${corrigiendo ? 'Volver' : 'Cambiar nombre o celular'}</button>
          <button type="button" class="a-btn-texto" data-salir>Cerrar sesión</button>
          <button type="button" class="a-btn-texto a-texto-peligro" data-eliminar>Eliminar mi cuenta</button>
        </div>
      </form>`);
    const f = $(caja, 'form');
    const error = $(caja, '[data-error]');
    f.movil.addEventListener('input', () => {
      f.movil.value = f.movil.value.replace(/\D/g, '').slice(0, 3);
    });
    f.placa.addEventListener('input', () => {
      const p = f.placa.selectionStart;
      f.placa.value = f.placa.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      try { f.placa.setSelectionRange(p, p); } catch { /* sin cursor */ }
    });
    f.addEventListener('input', (e) => {
      e.target.classList?.remove('a-invalido');
      if (!f.querySelector('.a-invalido')) error.textContent = '';
    });
    $(caja, '[data-volver]').addEventListener('click', () => (corrigiendo ? pantallaRevision() : pasoDatos({ corrigiendo: Boolean(ui.cuenta?.conductor) })));
    $(caja, '[data-salir]').addEventListener('click', cerrarSesion);
    $(caja, '[data-eliminar]').addEventListener('click', eliminarCuenta);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = Number(f.movil.value);
      const placaTxt = f.placa.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      f.querySelectorAll('.a-invalido').forEach((x) => x.classList.remove('a-invalido'));
      const fallo = (campo, msj) => {
        error.textContent = msj;
        campo.classList.add('a-invalido');
        campo.focus();
      };
      if (!f.movil.value || !Number.isInteger(n) || n < 1 || n > 999) return fallo(f.movil, 'Escribe tu número de móvil (de 001 a 999).');
      if (!PLACA_VALIDA.test(placaTxt)) return fallo(f.placa, 'Placa con formato ABC123.');
      const datos = {
        empresa: EM.ID,
        movil: String(n).padStart(3, '0'),
        placa: placaTxt,
        vehiculo: f.vehiculo.value.trim().replace(/\s+/g, ' '),
        color: f.color.value.trim().replace(/\s+/g, ' '),
      };
      if (EM.ABIERTA) {
        const afiliadora = f.afiliadora.value.trim().replace(/\s+/g, ' ');
        if (afiliadora.length < 2) return fallo(f.afiliadora, 'Escribe la empresa a la que está afiliado tu taxi.');
        if (!f.terminos.checked) return fallo(f.terminos, 'Para seguir, acepta los términos para conductores.');
        Object.assign(datos, { afiliadora, terminos: TERMINOS });
      }
      const b = $(f, '[type="submit"]');
      if (b.disabled) return;
      ocupar(b, true);
      // «Lejos de toda cooperativa» (servidor 0.11.0): la primera vez, una lectura del GPS y POST /api/cercania.
      if (primera && !lejosVisto() && !EM.ABIERTA) {
        const texto = $(b, 'span');
        const antes = texto?.textContent;
        if (texto) texto.textContent = 'Revisando tu ubicación…';
        const r = await revisarCercania();
        if (!f.isConnected) return;
        if (texto) texto.textContent = antes;
        ui.lejos = { correo: correoCuenta(), ...r };
        if (r.cerca?.lejos) {
          ocupar(b, false);
          pasoLejos(datos, r.cerca);
          return;
        }
      }
      // La ubicación del registro (el servidor guarda a qué distancia se hizo: «Se registró a N km» en el panel). Solo si
      // /api/cercania respondió y la cuenta no es exenta; haya habido aviso o no.
      const extra = {};
      if (primera && lejosVisto() && ui.lejos.ubicacion) extra.ubicacion = ui.lejos.ubicacion;
      try {
        const r = await servidor.registrarConductor({ ...datos, ...extra });
        seguirConCuenta(r?.usuario || r?.conductor ? r : { usuario: ui.cuenta?.usuario, conductor: { ...dc, ...datos, estado: 'pendiente' } });
      } catch (err) {
        ocupar(b, false);
        if (err?.codigo === 'sin_sesion') return;
        if (err?.codigo === 'completa_tu_perfil') {
          avisos.mostrar({ titulo: 'Faltan tus datos', cuerpo: servidor.textoError(err), tipo: 'alerta' });
          pasoDatos();
          return;
        }
        error.textContent = servidor.textoError(err);
        if (err?.codigo === 'movil_invalido') f.movil.classList.add('a-invalido');
        if (err?.codigo === 'placa_invalida' || err?.codigo === 'placa_registrada') f.placa.classList.add('a-invalido');
        if (err?.codigo === 'falta_afiliadora' || err?.codigo === 'afiliadora_invalida') f.afiliadora?.classList.add('a-invalido');
        if (err?.codigo === 'terminos_pendientes' && f.terminos) f.terminos.checked = false;
      }
    });
    if (enviar) {
      f.requestSubmit();
      return;
    }
    enfocar(base.movil ? f.placa : f.movil);
  }

  /* ---------------- TaxiCun abierto: las fotos de los documentos (8-dic-2026; servidor 0.21.0) ----------------
   * En un municipio abierto («TaxiCun <municipio>», EM.ABIERTA) el conductor sube una foto de cada documento (cédula,
   * licencia, tarjeta de operación, SOAT, técnico-mecánica si aplica y el taxi con la placa); interOS las revisa y lo
   * aprueba. Cada foto se achica en el celular (nucleo/abierto.js) y el servidor le quita los metadatos. Se pueden subir
   * después: «Mis documentos» en «Tu registro está en revisión». */
  function faltanDocumentos(dc) {
    const tiene = new Set(dc?.abierto?.documentos || []);
    return DOCUMENTOS.filter((d) => !d.opcional && !tiene.has(d.tipo));
  }

  function pasoDocumentos() {
    ui.documentosDespues = false;
    const caja = ponerPaso('documentos', 'Tus documentos', `<div class="a-ingreso-form a-docs">
        <h1>Tus documentos</h1>
        <p class="a-sub">Toma una foto de cada uno, completa y que se lea bien. Solo los ve el equipo de TaxiCun para aprobar tu registro.</p>
        <ul class="a-docs-lista">${DOCUMENTOS.map((d) => `<li class="a-doc" data-doc="${esc(d.tipo)}">
          <span class="a-doc-ico" data-doc-ico>${icono('documento', { tam: 20 })}</span>
          <span class="a-doc-txt"><strong>${esc(d.nombre)}${d.opcional ? ' <small>(si aplica)</small>' : ''}</strong><small data-doc-estado>${esc(d.detalle)}</small></span>
          <span class="a-doc-acciones">
            <label class="a-btn a-btn-suave a-doc-btn">${icono('camara', { tam: 18 })}<span data-doc-accion>Tomar foto</span><input type="file" accept="image/*" capture="environment" data-doc-archivo></label>
            <label class="a-btn-texto a-doc-galeria">Elegir de la galería<input type="file" accept="image/*" data-doc-archivo></label>
          </span>
        </li>`).join('')}</ul>
        <p class="a-error" data-error role="alert"></p>
        <button type="button" class="a-btn a-btn-primario a-btn-grande" data-listo>${icono('check', { tam: 20 })}<span>Listo</span></button>
        <div class="a-ingreso-acciones">
          <button type="button" class="a-btn-texto" data-salir>Cerrar sesión</button>
          <button type="button" class="a-btn-texto a-texto-peligro" data-eliminar>Eliminar mi cuenta</button>
        </div>
      </div>`);
    const error = $(caja, '[data-error]');
    const pintar = (tipos) => {
      const tiene = new Set(tipos);
      caja.querySelectorAll('[data-doc]').forEach((li) => {
        const d = DOCUMENTOS.find((x) => x.tipo === li.dataset.doc);
        const listo = tiene.has(d.tipo);
        li.classList.toggle('a-doc-listo', listo);
        $(li, '[data-doc-ico]').innerHTML = icono(listo ? 'check' : 'documento', { tam: 20 });
        $(li, '[data-doc-estado]').textContent = listo ? 'Listo. Si quieres, tómala de nuevo.' : d.detalle;
        $(li, '[data-doc-accion]').textContent = listo ? 'Cambiar foto' : 'Tomar foto';
      });
    };
    const guardarTipos = (tipos) => {
      const dc = ui.cuenta?.conductor;
      if (dc) dc.abierto = { ...(dc.abierto || {}), documentos: tipos };
    };
    pintar(ui.cuenta?.conductor?.abierto?.documentos || []);
    servidor.documentosConductor().then((r) => {
      const tipos = (r?.documentos || []).map((x) => x.tipo);
      guardarTipos(tipos);
      if (caja.isConnected) pintar(tipos);
    }).catch(() => { /* se queda con lo de /api/yo */ });
    caja.querySelectorAll('[data-doc-archivo]').forEach((input) => input.addEventListener('change', async () => {
      const archivo = input.files?.[0];
      input.value = '';
      if (!archivo) return;
      const li = input.closest('[data-doc]');
      const accion = $(li, '[data-doc-accion]');
      li.setAttribute('aria-busy', 'true');
      li.classList.add('a-doc-subiendo');
      accion.textContent = 'Subiendo…';
      error.textContent = '';
      try {
        const imagen = await N.abierto.fotoParaSubir(archivo);
        const r = await servidor.subirDocumento(li.dataset.doc, imagen);
        const tipos = (r?.documentos || []).map((x) => x.tipo);
        guardarTipos(tipos);
        pintar(tipos);
      } catch (err) {
        if (err?.codigo === 'sin_sesion') return;
        error.textContent = servidor.textoError(err?.codigo ? err : 'foto_invalida');
        pintar(ui.cuenta?.conductor?.abierto?.documentos || []);
      } finally {
        li.removeAttribute('aria-busy');
        li.classList.remove('a-doc-subiendo');
      }
    }));
    $(caja, '[data-listo]').addEventListener('click', () => {
      const faltan = faltanDocumentos(ui.cuenta?.conductor);
      if (faltan.length) {
        ui.documentosDespues = true;
        avisos.mostrar({ titulo: 'Te faltan documentos', cuerpo: `Sin ${faltan.map((d) => d.nombre.toLowerCase()).join(', ')} no podemos aprobarte. Súbelos cuando los tengas, desde «Mis documentos».`, tipo: 'info' });
      }
      pantallaRevision();
    });
    $(caja, '[data-salir]').addEventListener('click', cerrarSesion);
    $(caja, '[data-eliminar]').addEventListener('click', eliminarCuenta);
  }

  /* ---------------- «Lejos de toda cooperativa» (9-oct, nucleo/lejos.js; servidor 0.11.0, CONTRATO §13) ----------------
   * Al registrar el taxi por primera vez, si POST /api/cercania dice que el teléfono está a más de 30 km de la zona (o
   * del centro) de toda cooperativa real: «Todavía no hay una cooperativa de TaxiCun cerca de ti» con «Quiero TaxiCun en
   * mi cooperativa», «Ver cómo funciona» y «Sí soy de …, continuar» (el registro sigue, con la ubicación). Sin GPS, sin
   * permiso, sin red o con un error de /api/cercania (un servidor anterior): sigue normal, sin aviso ni ubicación. La
   * cuenta de revisión de las tiendas y las de prueba: el servidor responde exento y nunca hay aviso ni ubicación. */
  const correoCuenta = () => String(ui.cuenta?.usuario?.correo || '').toLowerCase();
  const lejosVisto = () => Boolean(ui.lejos && ui.lejos.correo === correoCuenta());

  // Una lectura del GPS para el registro (sin pedir precisión). null si no hay GPS, permiso o señal: no se bloquea.
  async function posicionDelRegistro() {
    let reloj = null;
    try {
      const p = await Promise.race([
        N.posicion({ precisa: false, espera: 8000, edad: 5 * 60 * 1000 }),
        // El diálogo del permiso no cuenta en la espera del GPS: un tope para no quedarse esperando.
        new Promise((_, no) => { reloj = setTimeout(() => no(new Error('tiempo')), 15000); }),
      ]);
      return Number.isFinite(p?.lat) && Number.isFinite(p?.lng) ? { lat: p.lat, lng: p.lng, precision: p.precision } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(reloj);
    }
  }

  // { ubicacion, cerca }: la ubicación que irá en el registro y la respuesta de /api/cercania (null las dos si no hay
  // GPS, si la ruta falla o si la cuenta es exenta).
  async function revisarCercania() {
    const ubicacion = N.lejos.ubicacionParaServidor(await posicionDelRegistro());
    if (!ubicacion) return { ubicacion: null, cerca: null };
    let cerca = null;
    try {
      cerca = N.lejos.respuestaCercania(await servidor.cercania(ubicacion));
    } catch {
      cerca = null;
    }
    if (!cerca || cerca.exento) return { ubicacion: null, cerca: null };
    return { ubicacion, cerca };
  }

  // Dónde queda la cooperativa real más cercana, para el texto: su municipio si la app lo sabe; si no, su nombre.
  function lugarDe(coop) {
    if (!coop) return '';
    if (coop.id === (taxicun?.cooperativa?.id || N.ID_EMPRESA)) return taxicun?.cooperativa?.pueblo || EM.PUEBLO || coop.nombre;
    const otra = (taxicun?.otras || []).find((c) => c?.id === coop.id);
    return otra?.pueblo || coop.nombre || '';
  }

  function pasoLejos(datos, cerca) {
    const caja = ponerPaso('lejos', 'Todavía no hay una cooperativa de TaxiCun cerca de ti', '');
    avisoConductor(caja, {
      N,
      cercana: { km: cerca.km, lugar: lugarDe(cerca.cooperativa) },
      inicial: ui.cuenta?.usuario || {},
      alContinuar: () => pasoTaxi({ previo: datos, enviar: true }),
      alSalir: cerrarSesion,
    });
  }

  // «Tu registro está en revisión» (pendiente), suspendido, rechazado o retirado (servidor 0.6.0,
  // fase 2 del panel), o sin conexión con la central (motivo = código del error). El motivo que
  // escribió la cooperativa (motivo_conductor de GET /api/yo) es texto plano: va con textContent (S30).
  // Aquí también va «Eliminar mi cuenta»: el menú no abre sin un conductor aprobado.
  function pantallaRevision({ motivo = '' } = {}) {
    const dc = ui.cuenta?.conductor;
    const u = ui.cuenta?.usuario || {};
    const estado = motivo ? 'error' : ['suspendido', 'rechazado', 'retirado'].includes(dc?.estado) ? dc.estado : 'pendiente';
    const porQue = estado === 'pendiente' || estado === 'error' ? '' : motivoConductor();
    const clave = JSON.stringify([estado, motivo, porQue, dc?.movil, dc?.placa, dc?.vehiculo, dc?.color, u.nombre, dc?.abierto?.documentos || []]);
    // «Revisar de nuevo» sin cambios: no se repinta (no salta la pantalla).
    if (ui.pantalla === 'revision' && ui.claveRevision === clave && ui.capa?.isConnected) return;
    const textos = {
      pendiente: {
        titulo: 'Tu registro está en revisión',
        texto: `${EM.NOMBRE} revisa tus datos antes de activar tu cuenta. Cuando te aprueben podrás conectarte y recibir servicios.`,
        chip: 'En revisión',
      },
      suspendido: {
        titulo: 'Tu cuenta está suspendida',
        texto: `Por ahora no puedes recibir servicios. Comunícate con ${EM.NOMBRE} para revisar tu caso.`,
        chip: 'Suspendida',
      },
      rechazado: {
        titulo: 'Tu registro no fue aprobado',
        texto: `${EM.NOMBRE} revisó tus datos y no aprobó tu registro. Si crees que es un error, ${EM.ABIERTA ? 'escríbenos por WhatsApp' : `comunícate con la ${EM.TIPO}`}.`,
        chip: 'No aprobado',
      },
      retirado: {
        titulo: `Ya no estás en ${EM.NOMBRE}`,
        texto: `${EM.NOMBRE} te retiró de su lista de conductores en ${EM.APP}. Si crees que es un error, ${EM.ABIERTA ? 'escríbenos por WhatsApp' : `comunícate con la ${EM.TIPO}`}.`,
        chip: 'Retirado',
      },
      error: {
        titulo: 'No pudimos conectarte',
        texto: servidor.textoError(motivo),
        chip: '',
      },
    }[estado];
    const caja = ponerPaso('revision', textos.titulo, `<div class="a-ingreso-form a-revision a-revision-${estado}">
        <h1>${esc(textos.titulo)}</h1>
        <p class="a-sub">${esc(textos.texto)}</p>
        ${porQue ? `<p class="a-revision-motivo" data-motivo-conductor><strong>Motivo:</strong> <span data-motivo-texto></span></p>` : ''}
        ${dc ? `<div class="a-revision-taxi">
          ${placa(dc.placa || '')}
          <span>${textos.chip ? `<em class="a-revision-chip">${esc(textos.chip)}</em>` : ''}<strong>${esc(EM.unir([dc.movil ? `Móvil ${dc.movil}` : '', dc.vehiculo, dc.color]))}</strong><small>${esc(EM.unir([u.nombre, u.correo]))}</small></span>
        </div>` : ''}
        ${EM.ABIERTA && dc && estado === 'pendiente' ? (() => {
          const faltan = faltanDocumentos(dc);
          return `<p class="a-revision-docs${faltan.length ? ' a-revision-docs-faltan' : ''}">${icono(faltan.length ? 'alerta' : 'check', { tam: 16 })}<span>${esc(faltan.length ? `Te ${faltan.length === 1 ? 'falta 1 documento' : `faltan ${faltan.length} documentos`}: ${faltan.map((d) => d.nombre).join(', ')}.` : 'Ya enviaste tus documentos.')}</span></p>`;
        })() : ''}
        ${estado === 'pendiente' ? `<p class="a-nota-prueba">${icono('info', { tam: 16 })}<span>Puedes cerrar la app: cuando vuelvas, revisamos de nuevo.</span></p>` : ''}
        <p class="a-error" data-error role="alert"></p>
        <button type="button" class="a-btn a-btn-primario a-btn-grande" data-revisar>${icono('reloj', { tam: 20 })}<span>${estado === 'error' ? 'Reintentar' : 'Revisar de nuevo'}</span></button>
        ${EM.ABIERTA && dc && estado === 'pendiente' ? `<button type="button" class="a-btn a-btn-suave a-btn-grande" data-documentos>${icono('camara', { tam: 20 })}<span>Mis documentos</span></button>` : ''}
        ${dc && estado !== 'retirado' && estado !== 'rechazado' ? `<button type="button" class="a-btn a-btn-suave a-btn-grande" data-corregir>${icono('documento', { tam: 20 })}<span>Corregir mis datos</span></button>` : ''}
        ${EM.TELEFONO && estado !== 'error' ? `<a class="a-btn a-btn-suave a-btn-grande" href="${esc(N.enlaceTel(EM.TELEFONO))}">${icono('telefono', { tam: 20 })}<span>${esc(`Llamar a ${EM.NOMBRE}`)}</span></a>` : ''}
        ${EM.ABIERTA && EM.WHATSAPP && estado !== 'error' ? `<a class="a-btn a-btn-suave a-btn-grande" href="https://wa.me/${esc(EM.WHATSAPP)}" target="_blank" rel="noopener">${icono('chat', { tam: 20 })}<span>Escribir a TaxiCun por WhatsApp</span></a>` : ''}
        <div class="a-ingreso-acciones">
          <button type="button" class="a-btn-texto" data-salir>Cerrar sesión</button>
          <button type="button" class="a-btn-texto a-texto-peligro" data-eliminar>Eliminar mi cuenta</button>
        </div>
      </div>`);
    ui.claveRevision = clave;
    // El motivo, como texto (nunca HTML).
    const motivoEl = $(caja, '[data-motivo-texto]');
    if (motivoEl) motivoEl.textContent = porQue;
    $(caja, '[data-revisar]').addEventListener('click', () => revisarCuenta());
    $(caja, '[data-corregir]')?.addEventListener('click', () => pasoDatos({ corrigiendo: true }));
    $(caja, '[data-documentos]')?.addEventListener('click', () => pasoDocumentos());
    $(caja, '[data-salir]').addEventListener('click', cerrarSesion);
    $(caja, '[data-eliminar]').addEventListener('click', eliminarCuenta);
  }

  // Vuelve a pedir la cuenta (GET /api/yo) y sigue según su estado.
  async function revisarCuenta({ silencioso = false } = {}) {
    if (ui.revisando) return;
    ui.revisando = true;
    const b = ui.capa && $(ui.capa, '[data-revisar]');
    if (!silencioso) ocupar(b, true);
    try {
      const r = await servidor.yo();
      const antes = ui.cuenta?.conductor?.estado;
      seguirConCuenta(r);
      const ahora = ui.cuenta?.conductor?.estado;
      if (!silencioso && ui.pantalla === 'revision' && ahora === antes) {
        const sigue = { suspendido: 'Tu cuenta sigue suspendida', rechazado: 'Tu registro sigue sin aprobar', retirado: `Sigues fuera de ${EM.NOMBRE}` }[ahora] || 'Tu registro sigue en revisión';
        avisos.mostrar({ titulo: sigue, cuerpo: 'Te avisamos aquí apenas cambie.', tipo: 'info' });
      }
    } catch (err) {
      if (err?.codigo !== 'sin_sesion' && !silencioso) {
        const error = ui.capa && $(ui.capa, '[data-error]');
        if (error) error.textContent = servidor.textoError(err);
        else avisos.mostrar({ titulo: 'No pudimos revisar tu cuenta', cuerpo: servidor.textoError(err), tipo: 'error' });
      }
    } finally {
      ui.revisando = false;
      if (b?.isConnected) ocupar(b, false);
    }
  }

  // Arranque en modo real: sin sesión → ingreso; con sesión → la cuenta decide.
  async function arrancarReal() {
    if (!servidor.haySesion()) {
      mostrarIngresoReal();
      return;
    }
    try {
      seguirConCuenta(await servidor.yo());
    } catch (err) {
      if (err?.codigo === 'sin_sesion') {
        if (ui.pantalla !== 'ingreso') mostrarIngresoReal();
        return;
      }
      // Sin señal: si este celular ya tenía un conductor aprobado, la app abre y el
      // bus se conecta solo cuando vuelva la red. Si no, «No pudimos conectarte».
      if (N.perfil.conductor()) entrarAprobado();
      else pantallaRevision({ motivo: err?.codigo || 'sin_red' });
    }
  }

  // Conductor aprobado: se crea el controlador y se abre el bus con la central. La
  // píldora de turno queda deshabilitada hasta la bienvenida.
  async function entrarAprobado({ saludar = false } = {}) {
    cerrarCapaCuenta();
    ui.pantalla = 'app';
    ui.saludado = !saludar;
    pintarBarra();
    const ctl = await prepararControlador();
    if (!ctl || ctl !== c || ui.pantalla !== 'app') return;
    if (ctl.real) ctl.bus.conectar();
    pintar();
    // App nativa 1.2: con el permiso ya dado, este teléfono queda registrado para los avisos;
    // y si se abrió tocando «Nuevo servicio», se atiende ahora.
    if (REAL) N.nativo?.reanudarPush?.('conductor');
    if (ui.avisoTocado) alTocarAviso(ui.avisoTocado);
  }

  // Suelta el controlador (cierra el bus sin reintentos) y deja la pantalla de carga.
  // Sin controlador no hay turno: el seguimiento nativo (plugin UbicacionTurno) se detiene, con
  // el último aviso a la central si la sesión sigue (cerrar sesión, rechazo) y sin él si no.
  function soltarControlador() {
    const viejo = c;
    c = null;
    ui.avisoTocado = null;
    ui.salirPendiente = false;
    clearInterval(ui.relojOferta);
    if (viejo) {
      try { viejo.desconectar(); } catch { /* ya estaba desconectado */ }
      try { viejo.destruir(); } catch (err) { console.error(err); }
    }
    const dejarTurno = ui.dejarTurno;
    ui.dejarTurno = null;
    try { dejarTurno?.(); } catch (err) { console.error(err); }
    clearInterval(ui.relojSolicitud);
    ui.solicitudVista = null;
    ui.llegoEn = null;
    ui.rutaRef = null;
    ui.firmaYo = '';
    $(app, '.a-solicitud')?.remove();
    // Ronda 4A: sin controlador no hay ayuda con la central (vuelve al entrar).
    const ayuda = $(app, '[data-ayuda-barra]');
    if (ayuda) ayuda.hidden = true;
    pintarCampana();
    // El menú y los paneles abiertos quedarían debajo de la capa de cuenta.
    $$(app, '.a-panel, .a-menu-capa').forEach((x) => x.remove());
    app.classList.remove('a-con-solicitud', 'a-en-linea');
    quitarPulso();
    ruta.quitar();
    m.quitarOrigen();
    m.quitarDestino();
    renderVista('carga');
  }

  async function cerrarSesionReal() {
    ui.saliendo = true;
    soltarControlador();
    // App nativa 1.2: este teléfono deja de recibir los avisos de esta cuenta. La llave de
    // Face ID se conserva para volver a entrar con ella.
    await N.nativo?.olvidarPush?.();
    await servidor.salir();
    N.perfil.cerrarSesionConductor();
    const correo = ui.cuenta?.usuario?.correo || '';
    ui.cuenta = null;
    ui.saliendo = false;
    pintarBarra();
    mostrarIngresoReal(correo);
  }

  // «Eliminar mi cuenta» (menú, Ajustes y pantalla de revisión). Devuelve true si se eliminó.
  async function eliminarCuenta() {
    if (!REAL) return false;
    if (c?.estado.viaje) {
      avisos.mostrar({ titulo: 'Tienes un servicio en curso', cuerpo: 'Termínalo o cancélalo antes de eliminar tu cuenta.', tipo: 'alerta' });
      return false;
    }
    const ok = await modal(app, {
      titulo: '¿Eliminar tu cuenta?',
      texto: `Borramos tu cuenta de ${EM.APP}, tu registro de conductor y tus sesiones en todos tus equipos. No se puede deshacer.`,
      icono: icono('basura', { tam: 30 }),
      acciones: [{ texto: 'Cancelar', valor: false }, { texto: 'Eliminar mi cuenta', valor: true, clase: 'a-btn-peligro' }],
    });
    if (!ok) return false;
    // El servidor cierra el bus con «sesión cerrada»: no es un cierre inesperado.
    ui.saliendo = true;
    try {
      // Con el plugin: deja de enviar la ubicación ya (el último aviso sale con la sesión viva).
      await N.nativo?.detenerTurnoNativo?.('turno_apagado');
      await N.nativo?.olvidarPush?.();
      await servidor.eliminarCuenta();
    } catch (err) {
      ui.saliendo = false;
      // La sesión ya no sirve (venció, se cerró en otra pestaña, o la cuenta se borró y se
      // perdió la respuesta): de vuelta al ingreso, diciendo qué pasó.
      if (err?.codigo === 'sin_sesion' || !servidor.haySesion()) {
        sesionCerrada({ cuerpo: 'Ingresa de nuevo con tu correo para eliminar tu cuenta.' });
        return true;
      }
      avisos.mostrar({ titulo: 'No pudimos eliminar tu cuenta', cuerpo: servidor.textoError(err), tipo: 'error' });
      return false;
    }
    soltarControlador();
    // La cuenta ya no existe: tampoco su llave de Face ID ni el bloqueo en este teléfono.
    await N.nativo?.olvidarTodo?.();
    N.perfil.borrarDatosLocales?.();
    ui.cuenta = null;
    ui.saliendo = false;
    pintarBarra();
    mostrarIngresoReal();
    avisos.mostrar({ titulo: 'Eliminamos tu cuenta', cuerpo: `Tus datos se borraron de ${EM.APP} y de este celular.`, tipo: 'info' });
    return true;
  }

  // La central dijo que la sesión no sirve (HTTP 401 o cierre 4401): de vuelta al ingreso.
  function sesionCerrada({ cuerpo = 'Ingresa de nuevo con tu correo.' } = {}) {
    if (ui.saliendo || ui.pantalla === 'ingreso') return;
    ui.bloqueo?.quitar();
    soltarControlador();
    N.perfil.cerrarSesionConductor();
    const correo = ui.cuenta?.usuario?.correo || '';
    ui.cuenta = null;
    pintarBarra();
    mostrarIngresoReal(correo);
    avisos.mostrar({ titulo: 'Tu sesión se cerró', cuerpo, tipo: 'alerta' });
  }

  // El bus no reintenta: 4403 (no aprobado), 4401 (sin sesión) o 4404 (el 4400 sí se reintenta).
  async function alRechazo({ codigo } = {}) {
    if (ui.saliendo) return;
    if (codigo === 'sin_sesion') {
      sesionCerrada();
      return;
    }
    soltarControlador();
    if (codigo !== 'conductor_no_aprobado') {
      pantallaRevision({ motivo: codigo || 'error_interno' });
      return;
    }
    // Pendiente o suspendido: solo GET /api/yo lo distingue. Si la cuenta dice
    // «aprobado» (cambió hace un instante), se muestra la revisión igual y el
    // conductor entra con «Revisar de nuevo» (sin vueltas automáticas).
    let r = null;
    try { r = await servidor.yo(); } catch (err) { if (err?.codigo === 'sin_sesion') return; }
    if (ui.saliendo || c || ui.pantalla === 'ingreso') return;
    if (r) ui.cuenta = { usuario: r.usuario || ui.cuenta?.usuario || {}, conductor: r.conductor ?? null, motivo: motivoDe(r) };
    const dc = ui.cuenta?.conductor;
    if (dc && dc.estado === 'aprobado') ui.cuenta.conductor = { ...dc, estado: 'pendiente' };
    // Sin registro de taxi (lo borraron): a registrarlo. Sin datos (sin red): revisión.
    if (r && !r.conductor) pasoTaxi();
    else pantallaRevision();
  }

  // Bienvenida de la central: el núcleo ya guardó el conductor (id c_…) en el perfil.
  function alBienvenida() {
    pintarBarra();
    // App nativa 1.2: si el token de los avisos no alcanzó a llegar al servidor, sale ahora.
    N.nativo?.reintentarPush?.();
    const yo = yoConductor();
    const firma = JSON.stringify([yo?.movil, yo?.placa, yo?.vehiculo, yo?.nombre]);
    // La primera vez la tarjeta del taxi pudo pintarse sin datos: se vuelve a pintar.
    if (firma !== ui.firmaYo && ui.vista === 'libre') ui.vista = null;
    ui.firmaYo = firma;
    pintar();
    if (!ui.saludado) {
      ui.saludado = true;
      avisos.mostrar({ titulo: `¡Buen turno, ${nombreCorto(yo?.nombre || '') || 'conductor'}!`, cuerpo: 'Conéctate para empezar a recibir servicios.', tipo: 'exito' });
    }
    revisarPolitica();
  }

  // S36: «Actualizamos la política de privacidad» (con la 1.3 publicada, una vez). Solo fuera de turno, sin servicio y
  // sin otro diálogo: el diálogo quedaría encima de una oferta. Si no se puede ahora, en la próxima bienvenida.
  function revisarPolitica() {
    const ctl = c;
    if (!REAL || !ctl?.real || ui.pantalla !== 'app' || !politicaPendiente(N)) return;
    const e = ctl.estado;
    if (e.conectado || e.viaje || e.solicitudes.length || $(app, '.a-modal-capa')) return;
    avisarPolitica(app, { N, rol: 'conductor' }).catch(() => {});
  }

  // Estado de la conexión con la central (modo real).
  function estadoCentral() {
    if (!REAL) return 'en_linea';
    return c?.real ? c.bus.estado || 'sin_conectar' : 'sin_conectar';
  }
  function textoCentral() {
    const est = estadoCentral();
    if (est === 'en_linea') return 'En línea';
    if (est === 'reconectando') return 'Sin conexión, reintentando…';
    if (est === 'rechazado') return 'Sin conexión';
    return 'Conectando…';
  }

  /* ---------------- piezas ---------------- */
  function barraPasos(fase) {
    const actual = PASO_DE_FASE[fase] ?? 0;
    return `<ol class="a-pasos-barra" aria-label="Progreso del servicio">${PASOS.map((n, i) => `<li class="${i < actual ? 'a-hecho' : ''} ${i === actual ? 'a-actual' : ''}" ${i === actual ? 'aria-current="step"' : ''}><span>${i < actual ? icono('check', { tam: 14, grosor: 3 }) : i + 1}</span>${n}</li>`).join('')}</ol>`;
  }
  // En modo real el pago es solo en efectivo (no hay QR de prueba).
  function metodoTexto(m) {
    if (REAL) return 'Efectivo';
    return m === 'qr' ? 'QR (prueba)' : 'Efectivo';
  }
  function metodoIcono(m) {
    return !REAL && m === 'qr' ? 'qr' : 'efectivo';
  }
  function navegar(p) {
    if (!p) return '';
    return `<div class="a-nav">
      <a class="a-nav-btn" href="${esc(N.urlSegura(N.enlaceNavegacion(p, 'google')))}" target="_blank" rel="noopener">${icono('navegar', { tam: 18 })}<span>Google Maps</span></a>
      <a class="a-nav-btn" href="${esc(N.urlSegura(N.enlaceNavegacion(p, 'waze')))}" target="_blank" rel="noopener">${icono('navegar', { tam: 18 })}<span>Waze</span></a>
    </div>`;
  }
  // Llamar o escribir al pasajero. En modo real el celular llega con la asignación
  // (viaje.pasajero.celular); si no lo registró, se dice.
  function contacto(v) {
    const cel = v.pasajero?.celular;
    // El celular llega del servidor: el enlace solo con dígitos (S30).
    const tel = N.enlaceTel(cel);
    // Ronda 4A: el pedido de la central: «Llamar a {nombre}» con el celular de quien llamó (sin WhatsApp). Los textos
    // con el nombre los pone rellenarCentral (textContent).
    if (REAL && v.pedidoCentral) {
      if (!cel || !tel) return `<p class="a-sin-celular">${icono('telefono', { tam: 16 })}<span data-llamante-sin-celular></span></p>`;
      return `<div class="a-nav a-nav-contacto a-nav-llamante">
      <a class="a-nav-btn" href="${esc(tel)}" data-llamar-llamante>${icono('telefono', { tam: 18 })}<span data-llamante-llamar></span></a>
    </div>`;
    }
    if (!cel || !tel) return REAL ? `<p class="a-sin-celular">${icono('telefono', { tam: 16 })}<span>El pasajero no tiene celular registrado</span></p>` : '';
    return `<div class="a-nav a-nav-contacto">
      <a class="a-nav-btn" href="${esc(tel)}">${icono('telefono', { tam: 18 })}<span>Llamar</span></a>
      <a class="a-nav-btn" href="${esc(N.urlSegura(N.enlaceWhatsApp(cel, `Hola ${nombreCorto(v.pasajero.nombre)}, soy el conductor del móvil ${yoConductor()?.movil || ''} de ${EM.NOMBRE}.`)))}" target="_blank" rel="noopener">${icono('chat', { tam: 18 })}<span>WhatsApp</span></a>
    </div>`;
  }
  function tarjetaPasajero(v) {
    // Ronda 4A: el pedido de la central, sin estrellas (quien llamó no tiene calificación).
    if (REAL && v?.pedidoCentral) {
      return `<div class="a-pasajero-fila a-pasajero-central" data-pedido-central>
      <span class="a-avatar a-avatar-tinta a-avatar-central" aria-hidden="true">${icono('telefono', { tam: 20 })}</span>
      <span><strong data-llamante-nombre></strong><small><span class="a-chip-central">${icono('antena', { tam: 12 })} Pedido de la central</span> · ${metodoTexto(v.metodoPago)}</small></span>
      <b>${N.pesos(v.tarifa)}</b>
    </div>`;
    }
    return `<div class="a-pasajero-fila">
      ${avatar(v.pasajero?.nombre || 'Pasajero', 'a-avatar-tinta')}
      <span><strong>${esc(v.pasajero?.nombre || 'Pasajero')}</strong><small>${icono('estrella', { tam: 12 })} ${decimal(v.pasajero?.calificacion || 5)} · ${metodoTexto(v.metodoPago)}${v.simulado ? ' · demo' : ''}</small></span>
      <b>${N.pesos(v.tarifa)}</b>
    </div>`;
  }
  // Ronda 4A: el botón de ayuda en la hoja del servicio (solo modo real).
  function botonAyuda() {
    return REAL ? `<button type="button" class="a-btn a-btn-sos-c" data-ayuda data-ayuda-hoja>${icono('sos', { tam: 18 })}<span>¿Necesitas ayuda?</span></button>` : '';
  }

  // Ronda 4A: textos del pedido de la central con el nombre de quien llamó (texto plano de la central: textContent).
  function rellenarCentral(raices, v) {
    if (!REAL || !v?.pedidoCentral) return;
    const t = N.textosCentral.pedidoCentral({ nombre: v.pasajero?.nombre });
    const nombre = N.lineaCentral(v.pasajero?.nombre || '', 40) || 'Pedido de la central';
    for (const r of raices) {
      if (!r) continue;
      for (const n of r.querySelectorAll('[data-llamante-nombre]')) n.textContent = nombre;
      for (const n of r.querySelectorAll('[data-llamante-llamar]')) n.textContent = t.llamar;
      for (const n of r.querySelectorAll('[data-llamante-sin-celular]')) n.textContent = t.sinCelular;
      for (const n of r.querySelectorAll('[data-llamante-confirmar]')) n.textContent = t.confirmar;
      for (const n of r.querySelectorAll('[data-llamante-confirmar-detalle]')) n.textContent = t.confirmarDetalle;
    }
  }

  // Ronda 4A: «¿Necesitas ayuda?» del conductor: la Línea 123, «Avisar a la central» (si la central lo recibe) y la
  // central por teléfono (a los revisores de las tiendas no se les ofrece la central de verdad).
  async function abrirAyuda() {
    const ctl = c;
    if (!REAL || !ctl?.real || ui.pantalla !== 'app') return;
    if ($(app, '.a-modal-sos')) return;
    const central = ctl.estado.avisarCentral === true;
    const tel = !ctl.revision && EM.TELEFONO ? N.enlaceTel(EM.TELEFONO) : '';
    const r = await modal(app, {
      titulo: '¿Necesitas ayuda?',
      texto: central
        ? `Si estás en peligro, llama a la Línea 123 de la Policía. También puedes avisarle a la central de ${EM.NOMBRE}: le llegan tu ubicación y tu servicio.`
        : 'Si estás en peligro, llama a la Línea 123 de la Policía.',
      icono: `<span class="a-sos-ico">${icono('sos', { tam: 34 })}</span>`,
      clase: 'a-modal-sos a-modal-ayuda-c',
      acciones: [
        { texto: 'Llamar a la Línea 123', href: 'tel:123', clase: 'a-btn-peligro', icono: 'telefono' },
        ...(central ? [{ texto: N.textosCentral.sos({ empresa: EM.NOMBRE }).botonCorto, valor: 'central', clase: 'a-btn-aviso-central', icono: 'antena' }] : []),
        ...(tel ? [{ texto: `Llamar a ${EM.NOMBRE}`, href: tel, clase: 'a-btn-suave', icono: 'telefono' }] : []),
        { texto: 'Cancelar', valor: null, clase: 'a-btn-texto' },
      ],
    });
    if (r === 'central' && ctl === c) seguirSos(app, { N, envio: ctl.avisarCentral(), empresa: EM.NOMBRE, avisos });
  }

  async function cancelarServicio() {
    // Ronda 4A: en el pedido de la central no hay app del pasajero: se entera la central.
    const central = REAL && c?.estado?.viaje?.pedidoCentral;
    const motivo = await elegirOpcion(app, { titulo: '¿Por qué cancelas el servicio?', texto: central ? N.textosCentral.pedidoCentral().cancelar : 'Le avisamos al pasajero.', opciones: N.MOTIVOS_CANCELACION.conductor, confirmar: 'Cancelar servicio', clasePeligro: true });
    if (motivo) c.cancelar(motivo);
  }

  // Modo real: antes de cobrar, el conductor confirma o corrige el valor del viaje. La
  // tarifa la estimó el teléfono del pasajero y, con «Destino a convenir», es solo la
  // carrera mínima: aquí se escribe lo que de verdad se cobra (le llega al pasajero y a
  // la central). Devuelve el valor, o null si sigue el viaje.
  const VALOR_MIN = 1000;
  const VALOR_MAX = 2000000;
  async function pedirValorCobro(v, { antesDelDestino = false } = {}) {
    const estimado = Math.round(Number(v?.tarifa) || 0);
    const sinDestino = !v?.destino;
    const miles = (n) => Number(n).toLocaleString('es-CO');
    const texto = sinDestino
      ? `Destino a convenir: escribe el valor del recorrido${estimado ? ` (la carrera mínima es ${N.pesos(estimado)})` : ''}.`
      : antesDelDestino
        ? 'Todavía no llegas al destino marcado. Confirma o corrige el valor del viaje.'
        : 'Confirma o corrige el valor del viaje antes de cobrar.';
    const leer = (cuerpo) => Number(String(cuerpo.querySelector('[name=valor]')?.value || '').replace(/\D/g, '')) || 0;
    const valido = (n) => Number.isInteger(n) && n >= VALOR_MIN && n <= VALOR_MAX;
    const valor = await modal(app, {
      titulo: '¿Cuánto cobras?',
      texto,
      cuerpo: `<label class="a-campo a-campo-valor"><span>Valor del viaje</span>
          <span class="a-campo-tel"><span class="a-prefijo">$</span><input name="valor" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="${esc(estimado ? miles(estimado) : '15.000')}" value="${sinDestino || !estimado ? '' : esc(miles(estimado))}"></span>
        </label>
        <p class="a-ayuda-txt" data-valor-ayuda>${esc(`Entre ${N.pesos(VALOR_MIN)} y ${N.pesos(VALOR_MAX)}.`)}</p>
        ${REAL && v?.promo ? `<p class="a-ayuda-txt a-promo-cobro-nota" data-promo-cobro-nota>${esc(N.promo.textoCuantoCobras(v.promo, { pesos: N.pesos }))}</p>` : ''}`,
      acciones: [
        { texto: 'Seguir el viaje', valor: null },
        { texto: 'Terminar y cobrar', valor: (cuerpo) => leer(cuerpo), clase: 'a-btn-tinta' },
      ],
      alAbrir(cuerpo, cerrar, caja) {
        const input = cuerpo.querySelector('[name=valor]');
        const listo = caja.querySelector('.a-modal-acciones .a-btn-tinta');
        const revisar = () => {
          const d = input.value.replace(/\D/g, '').slice(0, 7);
          input.value = d ? miles(d) : '';
          listo.disabled = !valido(Number(d));
        };
        input.addEventListener('input', revisar);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !listo.disabled) listo.click();
        });
        input.setAttribute('autofocus', '');
        revisar();
      },
    });
    return valido(valor) ? valor : null;
  }

  /* ---------------- solicitud entrante ---------------- */
  // Fase 2 del panel: la central marca la oferta cuya recogida está fuera de la zona de servicio
  // (fueraZona: { km } del límite, §5.7). Solo números: el texto lo arma la app.
  function chipFueraDeZona(s) {
    const fz = s?.fueraZona;
    if (!fz) return '';
    // km null: la central retomó el viaje y no guardó la distancia (solo sabe que estaba fuera).
    const km = fz.km == null || fz.km === '' ? NaN : Number(fz.km);
    const texto = Number.isFinite(km) && km >= 0 && km < 1000 ? `Fuera de zona · ${N.kmTexto(km)} del límite` : 'Fuera de zona';
    return `<em class="a-chip-zona" data-fuera-zona>${icono('alerta', { tam: 14 })} ${esc(texto)}</em>`;
  }

  function pintarSolicitud(e) {
    const s = !e.viaje && e.solicitudes.length ? e.solicitudes[0] : null;
    if (!s) {
      if (ui.solicitudVista) {
        const vieja = $(app, '.a-solicitud');
        clearInterval(ui.relojSolicitud);
        ui.solicitudVista = null;
        app.classList.remove('a-con-solicitud');
        vieja?.classList.remove('a-abierta');
        setTimeout(() => vieja?.remove(), 320);
        m.quitarOrigen();
        if (!e.viaje) m.quitarDestino();
      }
      return;
    }
    if (ui.solicitudVista === s.viajeId) {
      ponerTexto(app, '[data-en-espera]', e.solicitudes.length > 1 ? `+${e.solicitudes.length - 1} en espera` : '');
      return;
    }
    $(app, '.a-solicitud')?.remove();
    clearInterval(ui.relojSolicitud);
    ui.solicitudVista = s.viajeId;
    app.classList.add('a-con-solicitud');
    // Lo que dura esta oferta (modo real: segundosOferta de las reglas de la cooperativa; en la demo, 25 s).
    const total = s.expira - s.recibida || N.TIEMPOS?.aceptar || 25000;
    const circ = 2 * Math.PI * 34;
    // Ronda A: el tiempo de llegada que calculó la central (por calles) si lo trae; si no, el de siempre.
    const minHasta = Number.isFinite(s.llegadaMin) ? s.llegadaMin : Math.max(1, Math.round(((s.distanciaAMi * 1.3) / 25) * 60));
    // Ronda 4A: el pedido que la central tomó por teléfono (nombre de quien llamó, sin estrellas).
    const pedidoCentral = REAL && N.esPedidoCentral(s);
    // Ronda A: por qué le llegó (turno de paradero, el más cercano, entre los más cercanos). La central tiene prioridad.
    const porQue = REAL && !pedidoCentral && !N.ofrecidaPorCentral(s) ? N.reparto.textosOferta(s) : null;
    const capa = el(`<section class="a-solicitud" role="alertdialog" aria-modal="true" aria-labelledby="a-sol-titulo" aria-describedby="a-sol-desc">
      ${franjaCuadros()}
      <div class="a-sol-cuerpo">
        <div class="a-sol-cabeza">
          <div class="a-cuenta" aria-hidden="true">
            <svg viewBox="0 0 80 80" width="84" height="84"><circle class="a-cuenta-fondo" cx="40" cy="40" r="34"/><circle class="a-cuenta-valor" cx="40" cy="40" r="34" style="stroke-dasharray:${circ}" data-anillo/></svg>
            <span><b data-seg>${Math.ceil((s.expira - Date.now()) / 1000)}</b><small>seg</small></span>
          </div>
          <div class="a-sol-quien">
            ${pedidoCentral
    ? `<small class="a-sol-pedido-central" data-pedido-central>${icono('antena', { tam: 14 })} Pedido de la central</small>`
    : REAL && N.ofrecidaPorCentral(s)
      ? `<small class="a-sol-central" data-de-central>${icono('antena', { tam: 14 })} La central te ofrece este servicio</small>`
      : porQue
        ? `<small class="a-sol-motivo" data-sol-motivo="${esc(porQue.motivo)}">${icono(porQue.motivo === 'fila' ? 'pin' : 'navegar', { tam: 14 })} <span data-sol-motivo-txt></span></small>`
        : `<small>${icono('campana', { tam: 14 })} Nueva solicitud${s.simulada ? ' · demo' : ''}</small>`}
            <h2 id="a-sol-titulo">${pedidoCentral ? '' : esc(s.pasajero?.nombre || 'Pasajero')}</h2>
            ${pedidoCentral
    ? `<span data-pedido-detalle>${icono('telefono', { tam: 14 })} <span data-pedido-detalle-txt></span></span>`
    : `<span>${icono('estrella', { tam: 14 })} ${decimal(s.pasajero?.calificacion || 5)} · pasajero verificado</span>`}
            ${porQue?.detalle ? '<span class="a-sol-fila" data-sol-fila-detalle></span>' : ''}
            ${porQue?.equidad ? `<span class="a-sol-equidad" data-sol-equidad>${icono('reloj', { tam: 14 })} <span data-sol-equidad-txt></span></span>` : ''}
          </div>
          <span class="a-en-espera" data-en-espera></span>
        </div>
        <div class="a-sol-tarifa" id="a-sol-desc">
          <span><small>Tarifa estimada</small><strong>${N.pesos(s.tarifa)}</strong></span>
          <span class="a-chip-metodo">${icono(metodoIcono(s.metodoPago), { tam: 16 })} ${metodoTexto(s.metodoPago)}</span>
        </div>
        ${REAL && s.promo ? PR.htmlOferta(s.promo, { sinComoMePagan: ui.conCobro === false }) : ''}
        <div class="a-sol-datos">
          <span><strong>${esc(N.kmTexto(s.distanciaAMi))}</strong><small>hasta el pasajero · ${minHasta} min</small></span>
          <span><strong>${s.km ? esc(N.kmTexto(s.km)) : '—'}</strong><small>de viaje${s.min ? ` · ${esc(N.minutosTexto(s.min))}` : ''}</small></span>
        </div>
        <div class="a-sol-ruta">
          <div><span class="a-punto a-punto-verde"></span><span><small>Recoger en</small><strong>${esc(s.origen?.titulo || 'Punto en el mapa')}</strong>${chipFueraDeZona(s)}</span></div>
          <div><span class="a-punto a-punto-negro"></span><span><small>Destino</small><strong>${esc(s.destino?.titulo || 'A convenir con el pasajero')}</strong></span></div>
        </div>
        ${s.nota ? `<p class="a-sol-nota">${icono('mensaje', { tam: 16 })}<span data-sol-nota></span></p>` : ''}
      </div>
      <div class="a-sol-acciones">
        <div data-deslizar></div>
        <div class="a-sol-botones">
          <button type="button" class="a-btn a-btn-suave" data-rechazar>${icono('cerrar', { tam: 18 })} Rechazar</button>
          <!-- Aceptar se hace deslizando (evita aceptar sin querer). Este botón es solo para el lector de pantalla
               (VoiceOver/TalkBack), que no puede deslizar: no se ve. -->
          <button type="button" class="a-solo-lector" data-aceptar>Aceptar el servicio</button>
        </div>
        ${porQue?.nota ? '<p class="a-sol-nota-fila" data-sol-nota-fila></p>' : ''}
      </div>
    </section>`);
    // Lo que escribió la central o el pasajero va como texto (textContent).
    const nota = $(capa, '[data-sol-nota]');
    if (nota) nota.textContent = `«${s.nota}»`;
    // Ronda A: el nombre del paradero lo escribió el gerente: como texto.
    if (porQue) {
      ponerTexto(capa, '[data-sol-motivo-txt]', porQue.etiqueta);
      ponerTexto(capa, '[data-sol-fila-detalle]', porQue.detalle);
      ponerTexto(capa, '[data-sol-equidad-txt]', porQue.equidad);
      ponerTexto(capa, '[data-sol-nota-fila]', porQue.nota);
    }
    if (pedidoCentral) {
      const t = N.textosCentral.pedidoCentral({ nombre: s.pasajero?.nombre });
      $(capa, '#a-sol-titulo').textContent = N.lineaCentral(s.pasajero?.nombre || '', 40) || t.chip;
      $(capa, '[data-pedido-detalle-txt]').textContent = N.ofrecidaPorCentral(s) ? `${t.detalle} · Te lo ofrece a ti` : t.detalle;
    }
    app.append(capa);
    // Promoción «Viaje gratis»: «Pagos de TaxiCun» en el menú y la pregunta de «Cómo me pagan» (nunca bloquea aceptar).
    if (REAL && s.promo) {
      anotarPromo();
      revisarCobroPromo();
    }
    const aceptar = async () => {
      if (capa.dataset.ocupado) return;
      capa.dataset.ocupado = '1';
      N.prepararSonido();
      // Modo real: se nota que ya se está aceptando (la central asigna al primero).
      const boton = $(capa, '[data-aceptar]');
      if (REAL) {
        capa.classList.add('a-aceptando');
        boton.disabled = true;
        $(capa, '[data-rechazar]').disabled = true;
        d.ponerTexto('Aceptando…');
      }
      const ok = await c.aceptar(s.viajeId);
      if (!ok) {
        avisos.mostrar({ titulo: 'Ya no está disponible', cuerpo: 'Otro conductor tomó el servicio o la solicitud venció.', tipo: 'info' });
        if (REAL && capa.isConnected) {
          delete capa.dataset.ocupado;
          capa.classList.remove('a-aceptando');
          boton.disabled = false;
          $(capa, '[data-rechazar]').disabled = false;
          d.reiniciar();
        }
      }
    };
    const d = deslizador({ texto: 'Desliza para aceptar', alConfirmar: aceptar });
    $(capa, '[data-deslizar]').append(d.el);
    $(capa, '[data-aceptar]').addEventListener('click', aceptar);
    $(capa, '[data-rechazar]').addEventListener('click', () => c.rechazar(s.viajeId));
    const anillo = $(capa, '[data-anillo]');
    const seg = $(capa, '[data-seg]');
    const tic = () => {
      const resta = Math.max(0, s.expira - Date.now());
      anillo.style.strokeDashoffset = String(circ * (1 - resta / total));
      ponerTexto(capa, seg, String(Math.ceil(resta / 1000)));
      capa.classList.toggle('a-urgente', resta < 8000);
    };
    tic();
    ui.relojSolicitud = setInterval(tic, 200);
    m.ponerOrigen(s.origen);
    if (s.destino) m.ponerDestino(s.destino);
    requestAnimationFrame(() => {
      capa.classList.add('a-abierta');
      $(capa, '.a-deslizador-mango').focus({ preventScroll: true });
      // El mapa queda arriba, en la franja que deja la hoja amarilla.
      const alto = capa.offsetHeight;
      const yo = e.pos || N.CENTRO;
      m.mapa.fitBounds(m.L.latLngBounds([[yo.lat, yo.lng], [s.origen.lat, s.origen.lng]]), { paddingTopLeft: [40, arriba() + 46], paddingBottomRight: [40, alto + 16], maxZoom: 16 });
    });
  }

  /* ---------------- vistas del panel ---------------- */
  const VISTAS = {
    carga: {
      html: () => `<div class="a-cargando"><span class="a-girador"></span><div><strong>Ubicando tu taxi…</strong><small>Buscando la señal del GPS</small></div></div><div class="a-esqueleto" style="height:72px"></div>`,
    },

    libre: {
      altura: 'media',
      html(e) {
        const yo = yoConductor();
        const docs = Object.values(yo?.documentos || {});
        const alDia = docs.every((d) => new Date(d.vence) > Date.now());
        const p = textoPildora(e);
        // En modo real no hay documentos de ejemplo: la tarjeta dice que el registro está aprobado.
        const lineaTaxi = REAL
          ? `<small class="a-ok-txt">${icono('check', { tam: 14 })} Registro aprobado</small>`
          : `<small class="${alDia ? 'a-ok-txt' : 'a-mal-txt'}">${icono(alDia ? 'check' : 'alerta', { tam: 14 })} ${alDia ? 'Documentos al día' : 'Revisa tus documentos'}</small>`;
        return `
          <button type="button" class="a-pildora" role="switch" aria-checked="${e.conectado}" data-conectar aria-label="Turno: ${e.conectado ? 'en turno' : 'fuera de turno'}"${turnoBloqueado(e) ? ' disabled' : ''}>
            <span class="a-pildora-perilla">${icono('potencia', { tam: 26, grosor: 2.6 })}</span>
            <span class="a-pildora-txt"><strong data-pildora-titulo>${p.titulo}</strong><small data-pildora-sub>${p.sub}</small></span>
          </button>
          ${REAL ? `<p class="a-fila-chip" data-fila hidden role="status">${icono('pin', { tam: 16 })}<span data-fila-txt></span></p>` : ''}
          <div class="a-hoy">
            <div class="a-hoy-total"><small>Ganado hoy</small><strong data-ganado>${N.pesos(e.resumen.ganado)}</strong></div>
            <div class="a-kpis">
              <span><strong data-viajes>${e.resumen.viajes}</strong><small>${e.resumen.viajes === 1 ? 'viaje' : 'viajes'}</small></span>
              <span><strong data-prom>${textoPromedio(e)}</strong><small>calificación</small></span>
              <span><strong data-km>${esc(N.kmTexto(e.resumen.km || 0))}</strong><small>recorridos</small></span>
            </div>
          </div>
          <div data-corte></div>
          <button type="button" class="a-tarjeta-taxi" data-mi-taxi>
            ${placa(yo?.placa || '')}
            <span><strong>Móvil ${esc(yo?.movil || '')} · ${esc(yo?.vehiculo || '')}</strong>${lineaTaxi}</span>
            ${icono('adelante', { tam: 18 })}
          </button>
          <div class="a-atajos-c">
            <button type="button" class="a-atajo-c" data-ganancias>${icono('grafica', { tam: 20 })}<span>Ganancias</span></button>
            <button type="button" class="a-atajo-c" data-historial>${icono('reloj', { tam: 20 })}<span>Historial</span></button>
            ${REAL
              ? `<button type="button" class="a-atajo-c" data-mi-taxi>${icono('auto', { tam: 20 })}<span>Mi taxi</span></button>`
              : `<button type="button" class="a-atajo-c" data-documentos>${icono('documento', { tam: 20 })}<span>Documentos</span></button>`}
          </div>
          ${REAL
            ? `<p class="a-ayuda-txt">${icono('info', { tam: 14 })} <span data-ayuda-turno>${esc(textoAyudaTurno())}</span></p>`
            : `<p class="a-ayuda-txt">${icono('info', { tam: 14 })} Con el botón «Simular solicitud» te llega un pasajero de prueba para enseñar la app.</p>`}`;
      },
      montar(cont) {
        cont.addEventListener('click', (ev) => {
          const t = ev.target;
          if (t.closest('[data-conectar]')) {
            N.prepararSonido();
            ui.salirPendiente = false; // lo decide ahora con el interruptor
            if (c.estado.conectado) c.desconectar();
            else if (REAL) conectarTurnoReal();
            else c.conectar();
          }
          if (t.closest('[data-mi-taxi]')) abrirMiTaxi(ctx());
          if (t.closest('[data-ganancias]')) abrirGanancias(ctx());
          if (t.closest('[data-historial]')) abrirHistorial(ctx());
          if (t.closest('[data-documentos]')) abrirDocumentos(ctx());
        });
      },
      entrar(e) {
        ruta.quitar();
        ui.rutaRef = null;
        m.quitarOrigen();
        m.quitarDestino();
        if (e.pos) centrarVisible(e.pos, 16, ui.centrado);
        ui.centrado = true;
      },
      actualizar(e) {
        const cnt = hoja.contenido;
        const b = $(cnt, '[data-conectar]');
        if (b && b.getAttribute('aria-checked') !== String(e.conectado)) {
          const p = textoPildora(e);
          b.setAttribute('aria-checked', String(e.conectado));
          b.setAttribute('aria-label', `Turno: ${e.conectado ? 'en turno' : 'fuera de turno'}`);
          ponerTexto(cnt, '[data-pildora-titulo]', p.titulo);
          ponerTexto(cnt, '[data-pildora-sub]', p.sub);
        }
        if (REAL) {
          pintarPildoraReal(e);
          ponerTexto(cnt, '[data-ayuda-turno]', textoAyudaTurno());
          pintarFila(e);
        }
        ponerTexto(cnt, '[data-ganado]', N.pesos(e.resumen.ganado));
        ponerTexto(cnt, '[data-viajes]', String(e.resumen.viajes));
        ponerTexto(cnt, '[data-prom]', textoPromedio(e));
        ponerTexto(cnt, '[data-km]', N.kmTexto(e.resumen.km || 0));
      },
    },

    confirmando: {
      altura: 'media',
      html: (e) => `${barraPasos('confirmando')}
        ${REAL
          ? `<div class="a-cargando"><span class="a-girador"></span><div><strong>${esc(e.viaje?.esperaTexto || 'Confirmando con la central…')}</strong><small>En segundos sabrás si el servicio es tuyo.</small></div></div>`
          : '<div class="a-cargando"><span class="a-girador"></span><div><strong>Esperando al pasajero</strong><small>Confirmando que el servicio es tuyo…</small></div></div>'}
        ${tarjetaPasajero(e.viaje)}`,
      entrar(e) {
        m.ponerOrigen(e.viaje.origen);
        encuadrar([e.pos, e.viaje.origen]);
      },
    },

    hacia_origen: {
      altura: 'media',
      html(e) {
        const v = e.viaje;
        return `${barraPasos('hacia_origen')}
          ${REAL ? PR.htmlChipConductor(v) : ''}
          <div class="a-estado-viaje" data-arrastre>
            <span class="a-eta"><strong data-eta-num>—</strong><small>min</small></span>
            <span class="a-estado-txt"><h2>Recoge a ${esc(nombreCorto(v.pasajero?.nombre || 'tu pasajero'))}</h2><small data-estado-sub>Calculando la ruta…</small></span>
          </div>
          <div class="a-llegaste" data-llegaste hidden>${icono('pin', { tam: 18 })}<span>${REAL && v.pedidoCentral ? esc(N.textosCentral.pedidoCentral().llegueAyuda) : 'Estás en el punto de recogida. Toca <b>Llegué</b> para avisarle.'}</span></div>
          <div class="a-dir">${icono('pin', { tam: 20 })}<span><small>Punto de recogida</small><strong>${esc(v.origen?.titulo || 'Punto en el mapa')}</strong>${v.origen?.detalle ? `<em>${esc(v.origen.detalle)}</em>` : ''}</span></div>
          ${navegar(v.origen)}
          <div class="a-msj-pasajero" data-msj hidden></div>
          <div data-corte></div>
          ${v.nota ? `<p class="a-sol-nota">${icono('mensaje', { tam: 16 })}<span>«${esc(v.nota)}»</span></p>` : ''}
          ${tarjetaPasajero(v)}
          ${contacto(v)}
          ${botonAyuda()}
          <button type="button" class="a-btn-texto a-texto-peligro" data-cancelar>Cancelar servicio</button>`;
      },
      pie: () => `<button type="button" class="a-btn a-btn-primario a-btn-grande" data-llegue>${icono('check', { tam: 22, grosor: 2.6 })}<span>Llegué</span></button>`,
      montar(cont, pie) {
        cont.addEventListener('click', (ev) => {
          if (ev.target.closest('[data-cancelar]')) cancelarServicio();
        });
        $(pie, '[data-llegue]').addEventListener('click', () => c.llegue());
      },
      entrar(e) {
        quitarPulso();
        m.ponerOrigen(e.viaje.origen);
        if (e.viaje.destino) m.ponerDestino(e.viaje.destino);
        encuadrar([e.pos, e.viaje.origen]);
      },
      actualizar(e) {
        const cnt = hoja.contenido;
        if (e.etaMin != null && ui.llegoEn !== 'hacia_origen') {
          ponerTexto(cnt, '[data-eta-num]', String(Math.max(1, Math.round(e.etaMin))));
          ponerTexto(cnt, '[data-estado-sub]', `${e.kmRestantes != null ? `A ${N.kmTexto(e.kmRestantes)} · ` : ''}llegas a las ${N.horaTexto(Date.now() + e.etaMin * 60000)}`);
        }
        const llego = ui.llegoEn === 'hacia_origen';
        $(hoja.pie, '[data-llegue]')?.classList.toggle('a-resaltar', llego);
        const aviso = $(cnt, '[data-llegaste]');
        if (aviso) aviso.hidden = !llego;
        if (llego) marcarLlegada(cnt, 'Ya llegaste al punto');
        pintarMensaje(e);
      },
    },

    en_origen: {
      altura: 'media',
      maxMedia: 0.82,
      html(e) {
        const v = e.viaje;
        // Ronda 4A: el pedido de la central no tiene código de abordaje: «Confirma que es {nombre}» e «Iniciar viaje».
        if (REAL && v.pedidoCentral) {
          return `${barraPasos('en_origen')}
          <div class="a-codigo-c a-confirmar-llamante" data-confirmar-llamante>
            <h2 data-llamante-confirmar></h2>
            <p data-llamante-confirmar-detalle></p>
          </div>
          <div data-corte></div>
          ${tarjetaPasajero(v)}
          ${contacto(v)}
          ${botonAyuda()}
          <div class="a-fila-botones">
            <button type="button" class="a-btn-texto a-texto-peligro" data-cancelar>Cancelar servicio</button>
          </div>`;
        }
        return `${barraPasos('en_origen')}
          <div class="a-codigo-c">
            <h2>Pide el código de abordaje</h2>
            <p>${esc(nombreCorto(v.pasajero?.nombre || 'El pasajero'))} te dice los 4 dígitos que ve en su app.</p>
            ${v.codigoSimulado ? `<div class="a-pista">${icono('info', { tam: 18 })}<span>Pista de la demo: el código del pasajero de prueba es <b data-pista>${esc(v.codigoSimulado)}</b></span></div>` : ''}
            ${v.codigoRevision ? `<div class="a-pista" data-pista-revision>${icono('info', { tam: 18 })}<span>Pasajero automático de prueba: su código de abordaje es <b>${esc(v.codigoRevision)}</b></span></div>` : ''}
            <div data-casillas></div>
            <p class="a-error" data-error role="alert"></p>
          </div>
          <div class="a-msj-pasajero" data-msj hidden></div>
          <div data-corte></div>
          ${tarjetaPasajero(v)}
          ${contacto(v)}
          ${botonAyuda()}
          <div class="a-fila-botones">
            <button type="button" class="a-btn-texto" data-sin-codigo>Iniciar sin código</button>
            <button type="button" class="a-btn-texto a-texto-peligro" data-cancelar>Cancelar servicio</button>
          </div>`;
      },
      pie: (e) => (REAL && e.viaje?.pedidoCentral
        ? `<button type="button" class="a-btn a-btn-primario a-btn-grande" data-iniciar-central>${icono('volante', { tam: 22 })}<span>Iniciar viaje</span></button>`
        : `<button type="button" class="a-btn a-btn-primario a-btn-grande" data-iniciar disabled>${icono('volante', { tam: 22 })}<span>Iniciar viaje</span></button>`),
      montar(cont, pie) {
        // Ronda 4A: el pedido de la central se inicia sin código (codigoHash vacío).
        const central = $(pie, '[data-iniciar-central]');
        if (central) {
          central.addEventListener('click', async () => {
            if (central.classList.contains('a-ocupado')) return;
            central.classList.add('a-ocupado');
            try {
              await c.iniciar(null, { sinCodigo: true });
            } finally {
              central.classList.remove('a-ocupado');
            }
          });
          cont.addEventListener('click', (ev) => {
            if (ev.target.closest('[data-cancelar]')) cancelarServicio();
          });
          return;
        }
        const btn = $(pie, '[data-iniciar]');
        const error = $(cont, '[data-error]');
        const intentar = async (codigo) => {
          if (btn.classList.contains('a-ocupado')) return;
          btn.classList.add('a-ocupado');
          const ok = await c.iniciar(codigo);
          btn.classList.remove('a-ocupado');
          if (!ok) {
            error.textContent = 'Ese código no coincide. Pídeselo de nuevo al pasajero.';
            cas.error();
            hoja.fijar(hoja.estado);
            setTimeout(() => cas.limpiar(), 650);
          }
        };
        const cas = casillasCodigo({
          etiqueta: 'Código de abordaje',
          alCambiar: (v) => {
            btn.disabled = v.length !== 4;
            if (v.length) error.textContent = '';
          },
          alCompletar: (v) => intentar(v),
        });
        $(cont, '[data-casillas]').append(cas.el);
        btn.addEventListener('click', () => intentar(cas.valor()));
        cont.addEventListener('click', async (ev) => {
          if (ev.target.closest('[data-cancelar]')) cancelarServicio();
          if (ev.target.closest('[data-sin-codigo]')) {
            const ok = await modal(app, {
              titulo: '¿Iniciar sin el código?',
              texto: 'El código confirma que subió la persona correcta. Úsalo solo si el pasajero no puede verlo (por ejemplo, se le apagó el celular).',
              acciones: [{ texto: 'Volver', valor: false }, { texto: 'Iniciar sin código', valor: true, clase: 'a-btn-tinta' }],
            });
            if (ok) c.iniciar(null, { sinCodigo: true });
          }
        });
        setTimeout(() => cas.enfocar(), 400);
      },
      entrar(e) {
        ruta.quitar();
        ui.rutaRef = null;
        m.ponerOrigen(e.viaje.origen);
        centrarVisible(e.viaje.origen, 17);
      },
      actualizar: (e) => pintarMensaje(e),
    },

    en_viaje: {
      altura: 'media',
      html(e) {
        const v = e.viaje;
        return `${barraPasos('en_viaje')}
          ${REAL ? PR.htmlChipConductor(v) : ''}
          <div class="a-estado-viaje" data-arrastre>
            <span class="a-eta a-eta-tinta"><strong data-eta-num>—</strong><small>min</small></span>
            <span class="a-estado-txt"><h2>${v.destino ? `Rumbo a ${esc(v.destino.titulo || 'destino')}` : 'Viaje en curso'}</h2><small data-estado-sub>${v.destino ? 'Calculando…' : 'Destino a convenir con el pasajero'}</small></span>
          </div>
          <div class="a-llegaste" data-llegaste hidden>${icono('bandera', { tam: 18 })}<span>Llegaste al destino. Toca <b>Terminar viaje</b> para cobrar.</span></div>
          ${v.destino ? `<div class="a-dir">${icono('bandera', { tam: 20 })}<span><small>Destino</small><strong>${esc(v.destino.titulo || 'Punto en el mapa')}</strong>${v.destino.detalle ? `<em>${esc(v.destino.detalle)}</em>` : ''}</span></div>${navegar(v.destino)}` : ''}
          <div data-corte></div>
          ${tarjetaPasajero(v)}
          ${botonAyuda()}`;
      },
      pie: () => `<button type="button" class="a-btn a-btn-tinta a-btn-grande" data-terminar>${icono('bandera', { tam: 22 })}<span>Terminar viaje</span></button>`,
      montar(cont, pie) {
        $(pie, '[data-terminar]').addEventListener('click', async () => {
          const antesDelDestino = !ui.llegoEn && c.estado.viaje?.destino && (c.estado.kmRestantes || 0) > 0.3;
          // Modo real: un solo diálogo con el valor (y el aviso si aún no llega al destino).
          if (REAL) {
            const v = c.estado.viaje;
            if (!v || v.fase !== 'en_viaje') return;
            const valor = await pedirValorCobro(v, { antesDelDestino });
            if (valor != null && c.estado.viaje?.id === v.id) c.finalizar(valor);
            return;
          }
          if (antesDelDestino) {
            const ok = await modal(app, {
              titulo: '¿Terminar el viaje aquí?',
              texto: 'Todavía no llegas al destino marcado. El cobro se hace con la tarifa estimada.',
              acciones: [{ texto: 'Seguir', valor: false }, { texto: 'Terminar', valor: true, clase: 'a-btn-tinta' }],
            });
            if (!ok) return;
          }
          c.finalizar();
        });
      },
      entrar(e) {
        quitarPulso();
        m.quitarOrigen();
        if (e.viaje.destino) m.ponerDestino(e.viaje.destino);
        encuadrar([e.pos, e.viaje.destino || e.viaje.origen]);
      },
      actualizar(e) {
        const cnt = hoja.contenido;
        if (e.etaMin != null && e.viaje.destino && ui.llegoEn !== 'en_viaje') {
          ponerTexto(cnt, '[data-eta-num]', String(Math.max(1, Math.round(e.etaMin))));
          ponerTexto(cnt, '[data-estado-sub]', `${e.kmRestantes != null ? `Faltan ${N.kmTexto(e.kmRestantes)} · ` : ''}llegas a las ${N.horaTexto(Date.now() + e.etaMin * 60000)}`);
        }
        const llego = ui.llegoEn === 'en_viaje';
        $(hoja.pie, '[data-terminar]')?.classList.toggle('a-resaltar', llego);
        const aviso = $(cnt, '[data-llegaste]');
        if (aviso) aviso.hidden = !llego;
        if (llego) marcarLlegada(cnt, 'Ya llegaste al destino');
      },
    },

    cobrando: {
      altura: 'completa',
      html(e) {
        const v = e.viaje;
        // Modo real: solo efectivo (valor + «Recibí efectivo»), sin QR ni chip de prueba.
        if (REAL && v.promo) {
          // Promoción «Viaje gratis»: lo que paga el pasajero (0 o la diferencia) y lo que paga TaxiCun.
          const paga = c.pasajeroPagaPromo() ?? 0;
          return `${barraPasos('cobrando')}
          <div class="a-cobro a-cobro-real a-cobro-promo">
            <small>Valor del viaje: ${esc(N.pesos(v.valor))}</small>
            <strong class="a-cobro-valor" data-promo-paga>${N.pesos(paga)}</strong>
            <div class="a-promo-cobro" data-promo-cobro hidden></div>
            <div class="a-pago-anunciado" role="status" data-pago-anunciado${v.pagoAnunciado ? '' : ' hidden'}>${icono('efectivo', { tam: 18 })}<span data-pago-anunciado-txt></span></div>
          </div>`;
        }
        if (REAL) {
          return `${barraPasos('cobrando')}
          <div class="a-cobro a-cobro-real">
            <small>Cobra a ${esc(nombreCorto(v.pasajero?.nombre || 'tu pasajero'))}</small>
            <strong class="a-cobro-valor">${N.pesos(v.valor)}</strong>
            <span class="a-cobro-chips"><span class="a-chip-metodo">${icono('efectivo', { tam: 15 })} Pago en efectivo o transferencia</span></span>
            <p>Recibe el pago del pasajero y toca <b>Recibí efectivo</b> o <b>Recibí la transferencia</b> para registrarlo. Si guardaste tu QR o tu llave en «Cómo me pagan», el pasajero los ve en su app.</p>
            <div class="a-pago-anunciado" role="status" data-pago-anunciado${v.pagoAnunciado ? '' : ' hidden'}>${icono('efectivo', { tam: 18 })}<span data-pago-anunciado-txt></span></div>
          </div>`;
        }
        return `${barraPasos('cobrando')}
          <div class="a-cobro">
            <small>Cobra a ${esc(nombreCorto(v.pasajero?.nombre || 'tu pasajero'))}</small>
            <strong class="a-cobro-valor">${N.pesos(v.valor)}</strong>
            <span class="a-cobro-chips">${chipPrueba('PAGO DE PRUEBA')}<span class="a-chip-metodo">${icono(v.metodoPago === 'qr' ? 'qr' : 'efectivo', { tam: 15 })} Prefiere: ${metodoTexto(v.metodoPago)}</span></span>
            <div class="a-cobro-breb" data-qr-cobro>${N.tarjetaBreB({ url: v.urlCobro, valor: v.valor, movil: c.perfil?.movil, compacta: true })}</div>
            <p>Muéstrale este QR Bre-B al pasajero. Lo escanea desde su app o con la cámara del celular.</p>
            <div class="a-esperando-pago" role="status"><span class="a-girador"></span>Esperando el pago…</div>
          </div>`;
      },
      pie: (e) => `${REAL && e.viaje?.promo ? `<button type="button" class="a-btn a-btn-verde a-btn-grande" data-promo-terminar hidden>${icono('check', { tam: 22, grosor: 3 })}<span>Terminar</span></button>` : ''}<button type="button" class="a-btn a-btn-verde a-btn-grande" data-efectivo>${icono('efectivo', { tam: 22 })}<span>Recibí efectivo</span></button>${REAL ? `<button type="button" class="a-btn a-btn-suave a-btn-grande" data-transferencia>${icono('dinero', { tam: 22 })}<span>Recibí la transferencia</span></button>` : ''}`,
      montar(cont, pie) {
        // Promoción «Viaje gratis»: el pasajero no paga nada → «Terminar» (pago_confirmado con metodo 'promocion').
        $(pie, '[data-promo-terminar]')?.addEventListener('click', () => c.confirmarPromocion());
        // Modo real (0.10.0): la transferencia a su QR o su llave; la puede marcar aunque el pasajero no lo diga.
        $(pie, '[data-transferencia]')?.addEventListener('click', async () => {
          const ok = await modal(app, {
            titulo: '¿Te llegó la transferencia?',
            texto: `Revisa en tu app del banco o billetera que te llegaron ${N.pesos(c.pasajeroPagaPromo() ?? (c.estado.viaje?.valor || 0))} antes de confirmar.`,
            acciones: [{ texto: 'Todavía no', valor: false }, { texto: 'Sí, me llegó', valor: true, clase: 'a-btn-verde' }],
          });
          if (ok) c.confirmarTransferencia();
        });
        $(pie, '[data-efectivo]').addEventListener('click', async () => {
          const ok = await modal(app, {
            titulo: '¿Recibiste el efectivo?',
            texto: `Confirma que el pasajero te pagó ${N.pesos(c.pasajeroPagaPromo() ?? (c.estado.viaje?.valor || 0))}.`,
            acciones: [{ texto: 'Todavía no', valor: false }, { texto: 'Sí, recibí el pago', valor: true, clase: 'a-btn-verde' }],
          });
          if (ok) c.confirmarEfectivo();
        });
      },
      entrar(e) {
        ruta.quitar();
        ui.rutaRef = null;
        if (e.viaje.destino) m.ponerDestino(e.viaje.destino);
      },
      // Modo real: el pasajero avisa que pagó en efectivo; el conductor lo confirma.
      actualizar(e) {
        if (!REAL) return;
        // Promoción «Viaje gratis»: con promo_final (o, mientras llega, lo de la oferta).
        if (e.viaje?.promo) {
          const t = PR.pintarCobrando($(hoja.contenido, '[data-promo-cobro]'), e.viaje, accionesPromo);
          const gratis = t?.pasajeroPaga === 0;
          ponerTexto(hoja.contenido, '[data-promo-paga]', N.pesos(t?.pasajeroPaga ?? 0));
          const bt = $(hoja.pie, '[data-promo-terminar]');
          if (bt) bt.hidden = !gratis;
          for (const sel of ['[data-efectivo]', '[data-transferencia]']) {
            const b = $(hoja.pie, sel);
            if (b) b.hidden = gratis;
          }
        }
        const anuncio = e.viaje?.pagoAnunciado || null;
        const dijo = Boolean(anuncio);
        const porTransferencia = anuncio?.metodo === 'transferencia';
        const caja = $(hoja.contenido, '[data-pago-anunciado]');
        if (caja) caja.hidden = !dijo;
        // La entidad la escribe la app del pasajero: va como texto.
        const txt = $(hoja.contenido, '[data-pago-anunciado-txt]');
        if (txt) {
          txt.textContent = porTransferencia
            ? `El pasajero dice que ya te transfirió${anuncio.billetera ? ` (${anuncio.billetera})` : ''}. Revisa tu app del banco y confírmalo.`
            : 'El pasajero dice que ya te pagó. Confírmalo cuando tengas el efectivo.';
        }
        const be = $(hoja.pie, '[data-efectivo]');
        if (be) {
          be.classList.toggle('a-resaltar', dijo && !porTransferencia);
          be.classList.toggle('a-btn-verde', !porTransferencia);
          be.classList.toggle('a-btn-suave', porTransferencia);
        }
        const bt = $(hoja.pie, '[data-transferencia]');
        if (bt) {
          bt.classList.toggle('a-resaltar', porTransferencia);
          bt.classList.toggle('a-btn-verde', porTransferencia);
          bt.classList.toggle('a-btn-suave', !porTransferencia);
        }
      },
    },

    calificar: {
      altura: 'completa',
      html(e) {
        const v = e.viaje;
        const pago = v.pago || {};
        // En modo real no hay pago con QR de prueba.
        const esQR = !REAL && pago.metodo === 'qr';
        const esTransferencia = REAL && pago.metodo === 'transferencia';
        // Promoción «Viaje gratis»: lo que TaxiCun le paga en la liquidación.
        const esPromo = REAL && pago.metodo === 'promocion';
        return `${barraPasos('calificar')}
          <div class="a-pago-recibido" role="status">
            <span class="a-check-anim" aria-hidden="true">${icono('check', { tam: 30, grosor: 3 })}</span>
            <small>${esPromo ? 'Viaje gratis registrado · TaxiCun te paga' : esQR ? 'Pago recibido por QR (prueba)' : esTransferencia ? `Transferencia registrada${pago.billetera ? ` · ${esc(pago.billetera)}` : ''}` : 'Pago en efectivo registrado'}</small>
            <strong>${esPromo ? (v.promoFinal ? N.pesos(v.promoFinal.total) : 'En la liquidación') : N.pesos(pago.valor || v.valor)}</strong>
            <span>${esPromo ? esc(v.promoFinal?.corte ? `En la liquidación del ${N.promo.diaConNombre(v.promoFinal.corte)}` : 'En la liquidación semanal') : esQR ? `${pago.billetera ? `${esc(pago.billetera)} · ` : ''}${pago.ref ? `Ref. ${esc(pago.ref)} ` : ''}${chipPrueba()}` : `Recibido a las ${esc(N.horaTexto(pago.hora || Date.now()))}`}</span>
          </div>
          <div class="a-calificar">
            ${avatar(v.pasajero?.nombre || 'Pasajero', 'a-avatar-xl a-avatar-tinta')}
            <h2>¿Cómo te fue con ${esc(nombreCorto(v.pasajero?.nombre || 'el pasajero'))}?</h2>
            <div data-estrellas></div>
            <div class="a-etiquetas" role="group" aria-label="¿Qué destacas del pasajero?">
              ${N.ETIQUETAS_CALIFICACION.pasajero.map((t) => `<button type="button" class="a-etiqueta" aria-pressed="false" data-etiqueta="${esc(t)}">${esc(t)}</button>`).join('')}
            </div>
          </div>`;
      },
      pie: () => `<button type="button" class="a-btn a-btn-primario a-btn-grande" data-enviar>Calificar y seguir</button>`,
      montar(cont, pie) {
        ui.etiquetas = new Set();
        const env = $(pie, '[data-enviar]');
        ui.calif = estrellas({ valor: 5, etiqueta: 'Califica al pasajero', alCambiar: (n) => (env.disabled = !n) });
        $(cont, '[data-estrellas]').append(ui.calif.el, ui.calif.leyenda);
        cont.addEventListener('click', (ev) => {
          const t = ev.target.closest('[data-etiqueta]');
          if (!t) return;
          const on = t.getAttribute('aria-pressed') !== 'true';
          t.setAttribute('aria-pressed', String(on));
          if (on) ui.etiquetas.add(t.dataset.etiqueta);
          else ui.etiquetas.delete(t.dataset.etiqueta);
        });
        env.addEventListener('click', () => {
          const n = ui.calif.valor();
          if (n) c.calificar(n, { etiquetas: [...ui.etiquetas] });
        });
      },
      entrar() {
        ruta.quitar();
        ui.rutaRef = null;
      },
    },
  };

  // Al llegar, el recuadro del tiempo deja de decir «0 min» y muestra un visto bueno.
  function marcarLlegada(cnt, texto) {
    const eta = $(cnt, '.a-estado-viaje .a-eta');
    if (eta && !eta.classList.contains('a-eta-llego')) {
      eta.classList.add('a-eta-llego');
      eta.innerHTML = `${icono('check', { tam: 30, grosor: 3 })}<small>listo</small>`;
    }
    ponerTexto(cnt, '[data-estado-sub]', texto);
  }

  function pintarMensaje(e) {
    const caja = $(hoja.contenido, '[data-msj]');
    if (!caja) return;
    const antes = caja.hidden;
    if (e.mensajePasajero) {
      if (caja.dataset.texto !== e.mensajePasajero) {
        caja.dataset.texto = e.mensajePasajero;
        caja.innerHTML = `${icono('chat', { tam: 18 })}<span><small>Mensaje del pasajero</small>${esc(e.mensajePasajero)}</span>`;
      }
      caja.hidden = false;
    } else caja.hidden = true;
    // Si apareció el mensaje, la hoja crece para que se vea.
    if (antes !== caja.hidden && hoja.estado === 'media') hoja.fijar('media');
  }

  /* ---------------- pintado ---------------- */
  function renderVista(clave) {
    const e = c?.estado || {};
    const v = VISTAS[clave];
    if (!v) return;
    ui.limpiezas.splice(0).forEach((f) => f());
    // Un «Código incorrecto» de la fase anterior ya no aplica.
    if (ui.vista && ui.vista !== clave) avisos.limpiar(['error']);
    ui.vista = clave;
    app.dataset.vista = clave;
    hoja.el.dataset.maxMedia = String(v.maxMedia || 0.74);
    hoja.el.dataset.peek = String(v.peek || 92);
    hoja.renovar();
    hoja.contenido.innerHTML = v.html(e);
    hoja.pie.innerHTML = v.pie ? v.pie(e) : '';
    hoja.pie.hidden = !v.pie;
    // Ronda 4A: los textos con el nombre de quien llamó a la central (textContent).
    rellenarCentral([hoja.contenido, hoja.pie], e.viaje);
    hoja.contenido.scrollTop = 0;
    hoja.contenido.classList.remove('a-entra');
    void hoja.contenido.offsetWidth;
    hoja.contenido.classList.add('a-entra');
    v.montar?.(hoja.contenido, hoja.pie, e);
    hoja.fijar(v.altura || 'media');
    if (c) v.entrar?.(e);
  }

  let pendiente = false;
  function pintar() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      pintarAhora();
    });
  }

  function pintarAhora() {
    if (!c) return;
    const e = c.estado;
    const ingresado = Boolean(N.perfil.conductor());
    const clave = !ingresado ? 'libre' : e.viaje ? e.viaje.fase : 'libre';
    if (e.viaje?.fase !== ui.faseLlegada) {
      // La marca de «llegaste» vale solo para la fase en que ocurrió.
      if (ui.llegoEn && ui.llegoEn !== e.viaje?.fase) ui.llegoEn = null;
      ui.faseLlegada = e.viaje?.fase;
    }
    if (clave !== ui.vista) {
      renderVista(clave);
      recordarServicio(e);
    }
    VISTAS[ui.vista]?.actualizar?.(e);
    pintarSolicitud(e);
    actualizarMapa(e);
    // Barra: GPS y conexión.
    const gps = $(app, '[data-gps]');
    gps.classList.toggle('a-gps-real', e.gpsReal);
    // En modo real nunca hay GPS simulado: sin señal es «Sin GPS».
    ponerTexto(app, '[data-gps-txt]', e.gpsReal ? 'GPS real' : REAL ? 'Sin GPS' : 'GPS simulado');
    if (REAL) pintarConexionReal();
    else {
      const vivo = e.conexion === 'en-vivo';
      $(app, '[data-conexion]').classList.toggle('a-vivo', vivo);
      ponerTexto(app, '[data-conexion-txt]', vivo ? `En vivo · sala ${e.sala}` : 'Solo este equipo');
    }
    const fab = $(app, '[data-simular]');
    fab.hidden = REAL || !ingresado || Boolean(e.viaje) || e.solicitudes.length > 0;
    // Ronda 4A: el botón de ayuda de la barra, con la app abierta (aprobado y con el controlador).
    const ayuda = $(app, '[data-ayuda-barra]');
    if (ayuda) ayuda.hidden = !(REAL && c?.real && ui.pantalla === 'app');
    app.classList.toggle('a-en-linea', e.conectado);
  }

  /* ---------------- turno y conexión en modo real ---------------- */
  // Textos de la píldora de turno (lote final: «En turno» / «Fuera de turno», lo mismo que cree la central).
  const TITULO_TURNO = { true: 'En turno', false: 'Fuera de turno' };
  function textoPildora(e) {
    const titulo = TITULO_TURNO[Boolean(e.conectado)];
    // Modo real: mientras se espera la primera lectura del GPS (hasta 7 s).
    if (REAL && !e.conectado && (c?.conectandoTurno || c?.buscandoGps)) {
      return { titulo, sub: 'Buscando tu ubicación…' };
    }
    if (REAL && estadoCentral() !== 'en_linea') {
      const est = estadoCentral();
      return {
        titulo,
        sub: est === 'reconectando' ? 'Sin conexión, reintentando…' : est === 'rechazado' ? 'Sin conexión con la central' : 'Conectando con la central…',
      };
    }
    // Modo real: en línea pero sin GPS, la central no le manda servicios (no está disponible).
    if (REAL && e.conectado && !e.gpsReal) {
      return { titulo, sub: 'Sin GPS: no te llegan servicios', alerta: true };
    }
    // Fase 3: la central lo sacó de turno (hasta que vuelva a conectarse).
    if (REAL && !e.conectado && e.sacado) {
      return { titulo, sub: 'La central te sacó de turno. Toca para volver', alerta: true };
    }
    return {
      titulo,
      sub: e.conectado ? 'Recibiendo solicitudes cercanas' : 'Toca para empezar a recibir servicios',
    };
  }
  // El turno solo se abre con la central en línea (después de la bienvenida) y sin otro
  // intento en curso; desconectarse siempre se puede.
  function turnoBloqueado(e) {
    return REAL && !e.conectado && (estadoCentral() !== 'en_linea' || Boolean(c?.conectandoTurno));
  }
  function pintarPildoraReal(e) {
    const cnt = hoja.contenido;
    const b = $(cnt, '[data-conectar]');
    if (!b) return;
    const p = textoPildora(e);
    b.disabled = turnoBloqueado(e);
    b.classList.toggle('a-pildora-alerta', Boolean(p.alerta));
    ponerTexto(cnt, '[data-pildora-titulo]', p.titulo);
    ponerTexto(cnt, '[data-pildora-sub]', p.sub);
  }
  // Ronda A: su puesto en la fila del paradero (en turno, libre y sin solicitud en pantalla). Solo el suyo.
  function pintarFila(e) {
    const caja = $(hoja.contenido, '[data-fila]');
    if (!caja) return;
    const txt = e.conectado && !e.viaje && !e.solicitudes.length ? N.reparto.textoChipFila(e.fila) : null;
    if (caja.hidden !== !txt) {
      caja.hidden = !txt;
      hoja.fijar(hoja.estado, false);
    }
    if (txt) ponerTexto(caja, '[data-fila-txt]', txt);
    caja.classList.toggle('a-fila-primero', e.fila?.puesto === 1);
  }
  // Ayuda de la vista libre (modo real). Con el plugin UbicacionTurno, el aviso aceptado y los
  // avisos del celular listos, ya no hace falta dejar la app abierta.
  function textoAyudaTurno() {
    const minimizable = NATIVA && N.nativo?.turnoNativoDisponible?.() && N.nativo.aceptoSegundoPlano() && N.nativo.pushListo();
    return minimizable
      ? 'Puedes usar otras apps o bloquear el celular: mientras estés conectado te llegan los servicios y tu ubicación sigue al día.'
      : 'Para recibir servicios, deja la app abierta con la ubicación activada.';
  }
  // Calificación de la vista libre: en modo real el promedio que manda la central
  // (no las estrellas de cada pasajero); en las demos, el promedio del día.
  function textoPromedio(e) {
    if (!REAL) return e.resumen.promedio ? decimal(e.resumen.promedio) : '—';
    const cal = Number(yoConductor()?.calificacion);
    return cal > 0 ? decimal(cal) : '—';
  }
  async function conectarTurnoReal() {
    if (!c || turnoBloqueado(c.estado)) return;
    const ctl = c;
    // App nativa 1.2: la primera vez, «Te avisamos de servicios nuevos…» antes de quedar en turno.
    if (NATIVA && N.nativo?.pushDisponible?.()) {
      await ofrecerAvisos(app, { N, rol: 'conductor' }).catch(() => {});
      if (ctl !== c || turnoBloqueado(ctl.estado) || ctl.estado.conectado) return;
    }
    // Con el plugin UbicacionTurno: la primera vez, «Tu ubicación mientras estás conectado» antes de
    // que arranque el seguimiento (lo arranca nativo.vigilarTurno al quedar en turno).
    if (NATIVA && N.nativo?.turnoNativoDisponible?.()) {
      await ofrecerSegundoPlano(app, { N }).catch(() => {});
      if (ctl !== c || turnoBloqueado(ctl.estado) || ctl.estado.conectado) return;
    }
    try {
      await ctl.conectar();
    } catch (err) {
      avisos.mostrar({ titulo: 'No pudimos conectarte', cuerpo: err?.message || 'Intenta de nuevo.', tipo: 'error' });
    } finally {
      // Se suelta el «Buscando tu ubicación…» aunque no haya cambiado el estado.
      if (ctl === c && ui.vista === 'libre') pintarPildoraReal(ctl.estado);
    }
  }
  /* ---------------- app nativa 1.2: notificaciones ----------------
   * Se tocó una notificación. «Nuevo servicio» (tipo solicitud): el conductor estaba en turno
   * con la app cerrada; vuelve a quedar en turno con la central (presencia + consulta_solicitudes)
   * y la oferta aparece como siempre, en la hoja amarilla. Si en 10 s no aparece, otro la tomó o
   * el pasajero la canceló. «Tu turno quedó en pausa» (tipo turno_pausa): pasó el plazo con la app
   * cerrada y la central dejó de mandarle servicios; vuelve a quedar en turno (ver volverAlTurno).
   * Otros avisos (cancelación): el tiempo real trae lo que cambió. */
  function alTocarAviso(a) {
    if (!a) return;
    if (!REAL || ui.pantalla !== 'app' || !c) {
      ui.avisoTocado = a;
      return;
    }
    ui.avisoTocado = null;
    // Fase 3: «La central te sacó de turno». Vale aunque se haya tocado hace rato (no pone en turno a nadie).
    if (a.tipo === 'sacado_de_turno') {
      abrirSacado(a);
      return;
    }
    // Ronda 4A: un aviso de la cooperativa ({ tipo: 'aviso', id }): su tarjeta, aunque se toque mucho después.
    if (a.tipo === 'aviso') {
      $$(app, '.a-panel, .a-menu-capa').forEach((x) => x.remove());
      c.bandeja?.mostrar(a.datos?.id).catch(() => {});
      return;
    }
    // Promoción «Viaje gratis» (servidor 0.16.0): la liquidación o el pago de TaxiCun abren «Pagos de TaxiCun».
    if (a.tipo === 'promo_liquidacion' || a.tipo === 'promo_pago') {
      $$(app, '.a-panel, .a-menu-capa').forEach((x) => x.remove());
      anotarPromo();
      abrirPagosPromo();
      return;
    }
    // Uno que esperó mucho (por ejemplo, mientras se volvía a ingresar) ya no pone en turno.
    if (Date.now() - (a.cuando || Date.now()) > AVISO_VIGENTE_MS) {
      if (a.tipo === 'turno_pausa' && c.real && !c.estado.conectado && !c.estado.viaje) avisarPonteEnTurno();
      return;
    }
    abrirAviso(a);
  }
  async function abrirAviso(a) {
    const ctl = c;
    if (!ctl?.real) return;
    $$(app, '.a-panel, .a-menu-capa').forEach((x) => x.remove());
    if (a.tipo === 'turno_pausa' && !ctl.estado.viaje) {
      await volverAlTurno(ctl, a);
      return;
    }
    if (a.tipo !== 'solicitud' || ctl.estado.viaje) {
      reconectarCentral(ctl);
      return;
    }
    // La notificación se queda en el centro de notificaciones: si se toca cuando ese servicio ya
    // dejó de buscar (datos.hasta, servidor 0.3.0), no se vuelve a poner en turno a nadie solo.
    if (ofertaVencida(a)) {
      if (ctl.estado.conectado) reconectarCentral(ctl);
      avisos.mostrar({
        titulo: 'Ese servicio ya no está disponible',
        cuerpo: ctl.estado.conectado ? 'Ya pasó su tiempo. Sigue en turno para recibir los nuevos.' : 'Ya pasó su tiempo. Ponte en turno para recibir los nuevos.',
        tipo: 'info',
      });
      return;
    }
    if (!ctl.estado.conectado) {
      // Con la central aún saludando, la presencia y la consulta salen con la bienvenida.
      // Fuera de turno «Conectarme» lee antes el GPS (batería: no se sigue fuera de turno), así
      // que los 10 s de la oferta cuentan desde que queda en turno. Si no quedó (sin GPS, otro
      // «Conectarme» en curso…), el núcleo ya dijo por qué: no se dice que el servicio no está.
      const enTurno = await ctl.conectar();
      if (ctl === c && ui.vista === 'libre') pintarPildoraReal(ctl.estado);
      if (enTurno && ctl === c) esperarOferta(ctl, a.viajeId);
      return;
    }
    esperarOferta(ctl, a.viajeId);
    // En turno: con la bienvenida salen otra vez la presencia y consulta_solicitudes.
    reconectarCentral(ctl);
  }
  // Se tocó «La central te sacó de turno»: queda «Desconectado» ya (si después no se volvió a conectar) y se saluda a
  // la central, que con la bienvenida lo confirma (sacadoDeTurno) y trae el motivo si el aviso no lo traía.
  function abrirSacado(a) {
    const ctl = c;
    if (!ctl?.real) return;
    $$(app, '.a-panel, .a-menu-capa').forEach((x) => x.remove());
    ctl.sacadoDeTurno({ motivo: a.datos?.motivo, en: a.datos?.en }, { origen: 'push' });
    reconectarCentral(ctl);
  }

  // Fase 3: la central lo sacó de turno (el núcleo ya lo dejó «Desconectado» o lo deja al terminar el servicio, y
  // manda el aviso con el texto). Sin servicio, un diálogo que se queda hasta que lo cierre: con la app minimizada el
  // aviso pequeño se iría sin verse. Si el motivo llega después (bienvenida), se pone en el diálogo abierto.
  function alSacadoDeTurno(d) {
    if (c && ui.vista === 'libre') pintarPildoraReal(c.estado);
    if (d.conServicio || d.alTerminar) return; // el aviso lo dice; la píldora queda «Desconectado»
    if (ui.modalSacado) {
      if (ui.cajaSacado) ponerTexto(ui.cajaSacado, '.a-modal-texto', d.cuerpo);
      return;
    }
    if (d.actualizado) return; // sin el diálogo abierto, el aviso con el motivo sale como siempre
    $$(app, '.a-menu-capa').forEach((x) => x.remove());
    ui.modalSacado = modal(app, {
      titulo: d.titulo,
      texto: d.cuerpo,
      icono: `<span class="a-sacado-ico">${icono('alerta', { tam: 30 })}</span>`,
      clase: 'a-modal-sacado',
      acciones: [{ texto: 'Entendido', valor: true, clase: 'a-btn-primario' }],
      alAbrir: (_cuerpo, _cerrar, caja) => {
        ui.cajaSacado = caja;
      },
    }).finally(() => {
      ui.modalSacado = null;
      ui.cajaSacado = null;
    });
  }

  // datos.hasta: hasta cuándo pudo seguir buscando ese servicio (ms; en Android llega como texto).
  // Con 2 min de margen por si la hora del celular no está bien. Sin el dato (otro servidor), no vence.
  function ofertaVencida(a) {
    const hasta = Number(a?.datos?.hasta);
    return Number.isFinite(hasta) && hasta > 0 && Date.now() > hasta + AVISO_VIGENTE_MS;
  }
  // «Tu turno quedó en pausa» (servidor 0.3.0). Antes de datos.hasta (el vencimiento + 2 h), tocarlo
  // lo vuelve a poner en turno por el mismo camino que una «Nuevo servicio» vigente; después, no
  // (la notificación se pudo quedar horas en el centro de notificaciones): solo se le dice.
  async function volverAlTurno(ctl, a) {
    if (ctl.estado.conectado) {
      // La app seguía viva en segundo plano y en turno: con la bienvenida se anuncia otra vez.
      reconectarCentral(ctl);
    } else {
      if (!pausaVigente(a)) {
        avisarPonteEnTurno();
        return;
      }
      // Con la central aún saludando, la presencia y la consulta salen con la bienvenida.
      const enTurno = await ctl.conectar();
      if (ctl === c && ui.vista === 'libre') pintarPildoraReal(ctl.estado);
      // Si no se pudo (sin GPS, sin sesión…), el núcleo ya dijo por qué.
      if (!enTurno || ctl !== c) return;
      avisos.limpiar(['exito']); // este aviso reemplaza a «Estás en turno»
    }
    avisos.mostrar({ titulo: 'Volviste a estar en turno.', cuerpo: 'Te llegarán las solicitudes cercanas.', tipo: 'exito' });
  }
  function pausaVigente(a) {
    const hasta = Number(a?.datos?.hasta);
    return Number.isFinite(hasta) && hasta > 0 && Date.now() <= hasta;
  }
  function avisarPonteEnTurno() {
    avisos.mostrar({ titulo: 'Ponte en turno para recibir servicios.', cuerpo: 'Tu turno quedó en pausa mientras la app estaba cerrada.', tipo: 'info' });
  }
  // La central manda push solo cuando no ve el WebSocket de este conductor: si el bus dice
  // «en línea», esa conexión ya murió sin aviso (app en segundo plano); se abre otra ya.
  function reconectarCentral(ctl = c) {
    if (!ctl?.real) return;
    if (ctl.bus.estado === 'en_linea') ctl.bus.reconectar();
    else ctl.bus.conectar();
  }
  function esperarOferta(ctl, viajeId) {
    clearInterval(ui.relojOferta);
    if (!viajeId) return;
    const hasta = Date.now() + 10000;
    ui.relojOferta = setInterval(() => {
      if (ctl !== c) return clearInterval(ui.relojOferta);
      const vista = ctl.estado.solicitudes.some((x) => x.viajeId === viajeId) || ctl.estado.viaje?.id === viajeId;
      if (vista) return clearInterval(ui.relojOferta);
      if (Date.now() < hasta) return;
      clearInterval(ui.relojOferta);
      if (!ctl.estado.viaje) {
        avisos.mostrar({ titulo: 'Ese servicio ya no está disponible', cuerpo: 'Otro conductor lo tomó o el pasajero lo canceló. Sigue en turno para recibir los nuevos.', tipo: 'info' });
      }
    }, 500);
  }

  /* ---------------- ubicación con la app minimizada (plugin UbicacionTurno) ----------------
   * El plugin se detuvo sin que la app lo pidiera (nativo.alDetenerTurno). alCargar: se supo al
   * abrir la app (la página se recargó con el teléfono vivo); el conductor ya arranca fuera de turno.
   * 'servidor' (seguir: false sin pedirlo): la central lo sacó de turno (fase 3). Por otra cosa,
   * nativo.vigilarTurno lo vuelve a iniciar con la app al frente mientras siga en turno. */
  function alDetenerTurno({ motivo = '', alCargar = false } = {}) {
    const ctl = c;
    const enTurnoLibre = Boolean(ctl?.estado.conectado && !ctl.estado.viaje);
    switch (motivo) {
      case 'turno_apagado':
        // «Salir de turno» en la notificación fija de Android. La notificación no lo trae durante un
        // servicio (taxicun-app, entrega 2): si la app aún tiene uno (se canceló o terminó con la app
        // minimizada y todavía no lo sabe, o está cobrando o calificando), sale de turno en cuanto la
        // app quede sin servicio (salirSiQuedoPendiente).
        if (ctl?.estado.viaje) {
          ui.salirPendiente = true;
          avisos.mostrar({ titulo: 'Saldrás de turno al terminar el servicio.', cuerpo: 'Tocaste «Salir de turno» en la notificación.', tipo: 'info' });
          break;
        }
        if (enTurnoLibre) ctl.desconectar();
        avisos.mostrar({ titulo: 'Te desconectaste desde la notificación.', cuerpo: 'Ya no te llegan servicios. Conéctate cuando quieras seguir.', tipo: 'info' });
        break;
      case 'permiso':
        avisos.mostrar({ titulo: 'Sin permiso de ubicación', cuerpo: 'Actívalo en Ajustes para seguir conectado.', tipo: 'error' });
        break;
      case 'tope':
        if (enTurnoLibre) ctl.desconectar();
        avisos.mostrar({ titulo: 'Tu turno se cerró después de 14 horas', cuerpo: 'Conéctate otra vez si sigues trabajando.', tipo: 'info' });
        break;
      case 'sin_sesion':
        // La central le dijo al plugin que la sesión no sirve: si es así, GET /api/yo responde 401
        // y la app vuelve al ingreso (servidor.sesion 'cerrada'). Si la sesión sí sirve, se vuelve
        // a saludar a la central: con la bienvenida, el seguimiento arranca otra vez.
        if (servidor?.haySesion() && ui.pantalla === 'app') {
          servidor.yo().then(() => ctl === c && reconectarCentral(ctl)).catch(() => {});
        }
        break;
      case 'conductor_no_aprobado':
      case 'empresa_no_disponible':
        // La central lo confirma al saludar (rechazo) y la app muestra por qué.
        if (ctl?.real && ui.pantalla === 'app') reconectarCentral(ctl);
        break;
      case 'servidor':
        // La central respondió seguir: false sin que la app lo pidiera (fase 3: lo sacó de turno desde su mapa). Queda
        // «Desconectado» ya (con un servicio, al terminarlo) y se saluda a la central: la bienvenida trae el motivo
        // (sacadoDeTurno). El plugin no se vuelve a iniciar hasta esa bienvenida (nucleo/nativo.js).
        if (!ctl?.real) break;
        ctl.sacadoDeTurno({}, { origen: 'plugin' });
        if (ui.pantalla === 'app') reconectarCentral(ctl);
        break;
      default:
        break;
    }
  }

  function salirSiQuedoPendiente() {
    if (!ui.salirPendiente || !c || c.estado.viaje) return;
    ui.salirPendiente = false;
    if (!c.estado.conectado) return;
    c.desconectar();
    avisos.mostrar({ titulo: 'Te desconectaste desde la notificación.', cuerpo: 'Ya no te llegan servicios. Conéctate cuando quieras seguir.', tipo: 'info' });
  }

  // Chip de conexión con la central y píldora (el estado del bus cambia sin «cambio»). Lote final: el aviso de arriba solo
  // se ve cuando hay un problema (conectando, sin conexión); «En línea» no se dice.
  function pintarConexionReal() {
    const est = estadoCentral();
    const chip = $(app, '[data-conexion]');
    chip.hidden = est === 'en_linea';
    chip.classList.toggle('a-vivo', est === 'en_linea');
    chip.classList.toggle('a-reintentando', est === 'reconectando' || est === 'rechazado');
    ponerTexto(app, '[data-conexion-txt]', textoCentral());
    if (c && ui.vista === 'libre') pintarPildoraReal(c.estado);
  }

  function actualizarMapa(e) {
    const movil = yoConductor()?.movil || '';
    // Lote final: fuera de turno (y sin un servicio) el taxi propio va gris con «Tú · fuera de turno»: así se ve en el mapa
    // que nadie lo está viendo como disponible.
    const fuera = !e.conectado && !e.viaje;
    if (e.pos && (e.pos !== ui.ultimaPos || movil !== ui.movilEtiqueta || fuera !== ui.taxiFuera)) {
      ui.ultimaPos = e.pos;
      ui.movilEtiqueta = movil;
      ui.taxiFuera = fuera;
      m.ponerTaxi('yo', e.pos, fuera
        ? { rumbo: e.pos.rumbo || 0, destacado: true, color: COLOR_TAXI_FUERA, etiqueta: '<span class="a-etiqueta-fuera">Tú · fuera de turno</span>' }
        : { rumbo: e.pos.rumbo || 0, destacado: true, etiqueta: movil ? esc(`Móvil ${movil}`) : '' });
      if (e.conectado && !e.viaje) ponerPulso(e.pos);
      if (e.viaje) {
        ruta.recortar(e.pos);
        const objetivo = e.viaje.fase === 'en_viaje' ? e.viaje.destino : e.viaje.origen;
        if (['hacia_origen', 'en_viaje'].includes(e.viaje.fase) && Date.now() - ui.ultimoEncuadre > 2500 && !puntoVisible(m, e.pos, { arriba: arriba() + 64, abajo: hoja.alto })) {
          encuadrar([e.pos, objetivo]);
        }
      }
    }
    if (!e.conectado || e.viaje) quitarPulso();
    else if (e.pos && !pulso) ponerPulso(e.pos);
    if (e.rutaActual !== ui.rutaRef) {
      ui.rutaRef = e.rutaActual;
      if (e.rutaActual?.length && e.viaje) ruta.poner(e.rutaActual, { color: e.viaje.fase === 'en_viaje' ? '#121212' : '#1F2937' });
      else ruta.quitar();
    }
  }

  // El núcleo del conductor no guarda el servicio al recargar la página: se pierde
  // sin aviso y, si era un pasajero real, este se queda esperando. Aquí se anota el
  // servicio en curso para avisar al volver y liberar al pasajero.
  // En modo real no aplica: el núcleo guarda el viaje en el celular y lo retoma con
  // el viaje_actual de la central (no se cancela un servicio real por recargar).
  const CLAVE_SERVICIO = EM.clave('servicio');
  function recordarServicio(e) {
    if (REAL) return;
    try {
      if (e.viaje) sessionStorage.setItem(CLAVE_SERVICIO, JSON.stringify({ id: e.viaje.id, fase: e.viaje.fase, simulado: e.viaje.simulado, pasajero: e.viaje.pasajero?.nombre || '', guardado: Date.now() }));
      else sessionStorage.removeItem(CLAVE_SERVICIO);
    } catch { /* sin sessionStorage */ }
  }
  function revisarServicioPerdido() {
    if (REAL) return;
    let previo = null;
    try { previo = JSON.parse(sessionStorage.getItem(CLAVE_SERVICIO) || 'null'); } catch { previo = null; }
    if (!previo || c.estado.viaje || Date.now() - previo.guardado > 30 * 60 * 1000) return;
    sessionStorage.removeItem(CLAVE_SERVICIO);
    const real = !previo.simulado && !['cobrando', 'calificar'].includes(previo.fase);
    if (real && c.perfil) c.bus.publicar('cancelacion', { viajeId: previo.id, conductorId: c.perfil.id, por: 'conductor', motivo: 'Se cerró la app del conductor' });
    avisos.mostrar({
      titulo: 'Tu servicio anterior se cerró',
      cuerpo: real ? `Al recargar la página se pierde el servicio. Le avisamos a ${nombreCorto(previo.pasajero) || 'tu pasajero'} y su app ya le busca otro taxi.` : 'Al recargar la página se pierde el servicio de prueba. Toca «Simular solicitud» para empezar otro.',
      tipo: 'alerta',
    });
  }

  window.addEventListener('resize', () => {
    m.refrescar();
    hoja.fijar(hoja.estado, false);
  });
  const desbloquear = () => {
    N.prepararSonido();
    document.removeEventListener('pointerdown', desbloquear);
    document.removeEventListener('keydown', desbloquear);
  };
  document.addEventListener('pointerdown', desbloquear);
  document.addEventListener('keydown', desbloquear);

  /* ---------------- controlador ---------------- */
  // Crea el controlador del núcleo y se suscribe a sus eventos. En las demos se crea
  // al arrancar; en modo real, solo con un conductor aprobado (y el bus no abre solo:
  // lo abre entrarAprobado con c.bus.conectar()). Devuelve el controlador o null.
  function prepararControlador() {
    if (c) return Promise.resolve(c);
    if (ui.creando) return ui.creando;
    ui.creando = (async () => {
      try {
        const nuevo = await N.crearConductor();
        // Mientras se creaba, la sesión pudo cerrarse (modo real): se descarta.
        if (REAL && ui.pantalla !== 'app') {
          nuevo.destruir();
          return null;
        }
        c = nuevo;
        // Los eventos de un controlador ya soltado (modo real) no pintan nada.
        const vigente = () => c === nuevo;
        c.on('cambio', pintar);
        // La solicitud entrante ya ocupa la pantalla (hoja amarilla): su aviso solo va al historial.
        c.on('aviso', (a) => {
          if (!vigente()) return;
          // El pasajero de prueba manda una referencia también cuando paga en efectivo: no aplica.
          const aviso = /efectivo/i.test(a.titulo || '') ? { ...a, cuerpo: String(a.cuerpo || '').replace(/ · Ref\. \S+/, '') } : a;
          // «La central te sacó de turno» con el diálogo abierto: solo a la campana (el diálogo ya lo dice).
          avisos.mostrar(aviso, { silencioso: a.tipo === 'solicitud' || (a.clave === 'sacado_de_turno' && Boolean(ui.modalSacado)) });
        });
        c.on('llegada', () => {
          if (!vigente()) return;
          ui.llegoEn = c.estado.viaje?.fase || null;
          pintar();
          // El taxi quedó en el punto: se centra en la franja visible del mapa.
          if (c.estado.pos) setTimeout(() => c && centrarVisible(c.estado.pos, 17), 120);
        });
        c.on('vencida', () => vigente() && avisos.mostrar({ titulo: 'La solicitud venció', cuerpo: 'No se respondió a tiempo. Sigue atento a las nuevas.', tipo: 'info' }));
        if (REAL && c.real) {
          // App nativa 1.2: en turno, libre y con los avisos del celular listos, el WebSocket se
          // cierra al minimizar: la central lo deja «en turno en segundo plano» y le manda las
          // solicitudes por push. Con un viaje en curso sigue abierto, salvo que la ubicación siga
          // por el plugin UbicacionTurno: entonces todo va por HTTP nativo + push y no queda un
          // WebSocket «medio vivo» que muere con el ping. Sin avisos no se cierra nunca (sería el
          // único camino para enterarse, por ejemplo, de una cancelación).
          // Con el plugin llevando el turno libre (o recién recargada la página con su marca: el
          // turno se retoma al volver) tampoco se abre con la app oculta (ver nucleo/bus.js): oculta
          // no manda presencia y la central lo despertaría sin ella, fuera del mapa y sin servicios.
          c.bus.cerrarAlOcultar = () => {
            const e = nuevo.estado;
            const nativo = Boolean(N.nativo?.turnoNativoEnCurso?.());
            if (!e.conectado) return nativo;
            const avisosListos = Boolean(N.nativo?.pushListo?.());
            return e.viaje ? nativo && avisosListos : nativo || avisosListos;
          };
          // Con el plugin: lo arranca, le cambia el modo o lo detiene según el turno, el viaje y los
          // avisos, y retoma el turno si la página se recargó con el seguimiento vivo (sin el
          // plugin no hace nada).
          ui.dejarTurno = NATIVA ? N.nativo?.vigilarTurno?.(nuevo, { libre: () => Boolean(N.nativo?.pushListo?.()) }) || null : null;
          c.on('bienvenida', () => vigente() && alBienvenida());
          // Ronda 4A: los avisos de la cooperativa como tarjeta y en la campana. La tarjeta espera a que no haya una oferta
          // en pantalla, otro diálogo ni un servicio en curso (no se lee manejando: al terminarlo sale).
          montarAvisosCentral(app, {
            N,
            bandeja: nuevo.bandeja,
            ocupado: () => !vigente() || ui.pantalla !== 'app' || Boolean($(app, '.a-solicitud')) || nuevo.estado.solicitudes.length > 0 || Boolean(nuevo.estado.viaje),
            alCambiar: () => vigente() && pintarCampana(),
          });
          pintarCampana();
          // Fase 3: la central lo sacó de turno desde su mapa (bus, bienvenida, push o el plugin detenido).
          c.on('sacado_de_turno', (d) => vigente() && alSacadoDeTurno(d || {}));
          // Ronda A: entrar a la fila, pasar al final, salir (servicio, fuera de turno y sacado ya tienen su pantalla).
          c.on('fila', (d) => {
            const a = vigente() && N.reparto.avisoFila(d?.fila, EM.NOMBRE);
            if (a) avisos.mostrar(a);
          });
          c.on('cambio', () => vigente() && salirSiQuedoPendiente());
          c.bus.on('rechazo', (d) => vigente() && alRechazo(d || {}));
          c.bus.on('conexion', () => vigente() && pintarConexionReal());
          // El núcleo reemite el estado del bus (conectando, en_linea, reconectando…).
          c.on('conexion', () => vigente() && pintarConexionReal());
          // Errores de la central: el núcleo ya avisa los que importan; aquí solo quedan
          // en la lista de la campana (sin aviso repetido en pantalla).
          c.on('error_servidor', (d) => vigente() && avisos.mostrar({ titulo: 'Aviso de la central', cuerpo: d?.texto || servidor.textoError(d?.codigo), tipo: 'info' }, { silencioso: true }));
        }
        revisarServicioPerdido();
        ui.vista = null;
        pintarAhora();
        return c;
      } catch (err) {
        console.error(err);
        avisos.mostrar({ titulo: 'No pudimos iniciar la app', cuerpo: err.message, tipo: 'error' });
        return null;
      } finally {
        ui.creando = null;
      }
    })();
    return ui.creando;
  }

  /* ---------------- arranque ---------------- */
  pintarBarra();
  renderVista('carga');

  if (REAL) {
    // Sesión cerrada por la central (HTTP 401 o cierre 4401): al ingreso.
    servidor.sesion.on('cerrada', () => sesionCerrada());
    // En revisión: al volver a la app se pregunta otra vez si ya lo aprobaron.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && ui.pantalla === 'revision') revisarCuenta({ silencioso: true });
    });
    // El estado del bus (conectando, en línea, reintentando) cambia sin aviso del controlador.
    // Solo con la app a la vista (al volver se pinta de una vez).
    N.relojVisible(() => {
      if (c) pintarConexionReal();
    }, 1000);
    // App nativa 1.2 (sin los plugins no hace nada): bloqueo con Face ID y avisos tocados.
    if (NATIVA && N.nativo) {
      // «¿No puedes? Cierra sesión» en la capa: ya lo confirmó ahí, no se pregunta otra vez.
      ui.bloqueo = montarBloqueo(app, { N, alSalir: () => cerrarSesionReal() });
      N.nativo.alTocarAviso(alTocarAviso);
      // Llegó un aviso con la app abierta: la central cree que no hay conexión (lo manda por
      // push solo sin WebSocket); se reconecta ya y con la bienvenida sale la consulta.
      N.nativo.eventos.on('recibida', () => {
        if (ui.pantalla === 'app') reconectarCentral();
      });
      // Con el plugin UbicacionTurno: el seguimiento se detuvo sin que la app lo pidiera, o el
      // teléfono solo da la ubicación aproximada.
      N.nativo.alDetenerTurno?.(alDetenerTurno);
      N.nativo.eventos.on('turno_impreciso', () => {
        const android = N.nativo.plataforma?.() === 'android';
        avisos.mostrar({
          titulo: android ? 'Activa «Usar ubicación precisa»' : 'Activa «Ubicación exacta»',
          cuerpo: `Para que tu pasajero te vea llegar. Está en los ajustes del celular, en ${EM.APP} Conductor › Ubicación.`,
          tipo: 'alerta',
        });
      });
    }
    arrancarReal();
    return;
  }

  if (!N.perfil.conductor()) mostrarIngreso();
  prepararControlador();
}
