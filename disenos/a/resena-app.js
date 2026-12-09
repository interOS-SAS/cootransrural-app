// «Califícanos en la tienda» (9-dic-2026, Oscar: «si sale un servicio… que los clientes nos califiquen la app… en los casos
// buenos… en los dos»): cuando el pasajero termina un viaje y le pone 5 estrellas al conductor, en la app de las tiendas
// (iPhone o Android) le pedimos con un aviso amable que califique TaxiCun en la App Store o en Google Play.
//  - Nunca en la web, en la demo ni en el modo revisor de las tiendas; solo con 5 estrellas («los casos felices»).
//  - Si dice «Ahora no», no se vuelve a pedir en 120 días; si fue a calificar, no se vuelve a pedir.
//  - El enlace es fijo (las dos fichas de la app del pasajero) y lo abre el sistema en la app de la tienda
//    (nucleo/plataforma.js: las tiendas abren su propia app). No pasa por la lista de enlaces de datos del servidor.
//  - Más adelante, con un build nuevo de las apps, se puede usar la ventana nativa de calificar sin salir de la app
//    (SKStoreReviewController en iPhone, In-App Review en Android).
import { el, icono, modal } from './ui.js';
import * as EM from './empresa.js';

export const TIENDAS = Object.freeze({
  ios: 'https://apps.apple.com/app/id6818391242?action=write-review',
  android: 'https://play.google.com/store/apps/details?id=com.taxicun.app',
});
const NOMBRE_TIENDA = Object.freeze({ ios: 'la App Store', android: 'Google Play' });
export const CLAVE_RESENA = 'taxicun.calificarApp';
export const ESPERA_DIAS = 120;

// 'ios', 'android' o null (la web de un computador, otra cosa).
export function plataformaTienda() {
  try {
    const p = globalThis.Capacitor?.getPlatform?.();
    if (p === 'ios' || p === 'android') return p;
  } catch {
    /* sin Capacitor */
  }
  const ua = globalThis.navigator?.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return null;
}

function leer() {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE_RESENA) || 'null');
    return x && typeof x === 'object' ? x : {};
  } catch {
    return {};
  }
}
function guardar(x) {
  try {
    localStorage.setItem(CLAVE_RESENA, JSON.stringify(x));
  } catch {
    /* sin almacenamiento: se podría volver a pedir; no pasa nada grave */
  }
}

// ¿Toca pedirlo después de este viaje? (estrellas: las que le puso al conductor). real, nativa y plataforma salen de la app;
// se pueden dar para probarlo (pruebas/resena-app.mjs).
export function tocaPedirResena({ estrellas, revision = false, ahora = Date.now(), real = EM.MODO_REAL, nativa = EM.ES_NATIVA, plataforma = plataformaTienda() }) {
  if (!real || !nativa || revision || estrellas !== 5) return false;
  if (!Object.hasOwn(TIENDAS, plataforma || '')) return false;
  const r = leer();
  if (r.califico) return false;
  if (Number.isFinite(r.ultimo) && ahora - r.ultimo < ESPERA_DIAS * 864e5) return false;
  return true;
}

// El aviso. Devuelve 'tienda' | 'luego' | null.
export async function pedirResenaTienda(app) {
  const p = plataformaTienda();
  const url = Object.hasOwn(TIENDAS, p || '') ? TIENDAS[p] : '';
  if (!url) return null;
  guardar({ ...leer(), ultimo: Date.now() });
  const r = await modal(app, {
    titulo: '¿Te gustó viajar con TaxiCun?',
    texto: `Califícanos en ${NOMBRE_TIENDA[p]}: así más personas y más taxistas de Cundinamarca conocen la app. Solo toma un momento.`,
    icono: icono('estrella', { tam: 30 }),
    clase: 'a-modal-resena',
    acciones: [{ texto: 'Ahora no', valor: 'luego', clase: 'a-btn-texto' }],
    alAbrir(cuerpo, cerrar, caja) {
      // El botón de la tienda: un enlace fijo (no viene del servidor). Se pone de primero.
      const ir = el(`<a class="a-btn a-btn-primario a-btn-grande" href="${url}" target="_blank" rel="noopener" data-resena-tienda>${icono('estrella', { tam: 20 })}<span>Calificar TaxiCun</span></a>`);
      ir.addEventListener('click', () => {
        guardar({ ...leer(), califico: true, ultimo: Date.now() });
        setTimeout(() => cerrar('tienda'), 50);
      });
      caja.querySelector('.a-modal-acciones')?.prepend(ir);
    },
  });
  return r;
}
