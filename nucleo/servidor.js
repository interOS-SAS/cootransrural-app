// Cliente del servidor de TaxiCun (taxicun.com/api): cuenta con código por correo,
// perfil y registro del conductor. Solo se usa en MODO_REAL; la demo no lo toca.
//
//   import * as N from '../../nucleo/index.js';
//   await N.servidor.pedirCodigo(correo);
//   const { usuario, conductor } = await N.servidor.entrar(correo, codigo);
//   try { … } catch (e) { mostrar(N.textoError(e)); }
//
// Los errores del servidor llegan como { error: '<codigo>' } y aquí se lanzan como
// ErrorServidor (codigo, estado HTTP; message = la frase en español).
import { ES_NATIVA, URL_API } from './plataforma.js';
import { Emisor } from './util.js';
import { TEXTOS_CAMPO } from './negocios.js';

const CLAVE_TOKEN = 'taxicun.token';
const ESPERA_MS = 15000;
const ESPERA_NEGOCIO_MS = 45000; // registrar o editar un negocio (Negocios, servidor 0.22.0)

// Emite 'cerrada' { codigo: 'sin_sesion' } cuando el servidor dice que la sesión ya no
// vale (HTTP 401 o cierre 4401 del tiempo real). El diseño vuelve al ingreso.
export const sesion = new Emisor();

export function token() {
  try {
    return localStorage.getItem(CLAVE_TOKEN) || null;
  } catch {
    return null;
  }
}

export function guardarToken(t) {
  if (t) localStorage.setItem(CLAVE_TOKEN, String(t));
}

export function borrarToken() {
  try {
    localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* sin almacenamiento: no hay nada que borrar */
  }
}

export function haySesion() {
  return Boolean(token());
}

/* ---------------- textos de error ---------------- */

const TEXTOS = {
  // Ingreso con código
  correo_invalido: 'Revisa tu correo.',
  espera_un_minuto: 'Ya te enviamos un código; espera un minuto para pedir otro.',
  demasiados_intentos: 'Pediste muchos códigos. Intenta de nuevo en una hora.',
  correo_no_disponible: 'No pudimos enviar el correo ahora. Intenta de nuevo en un momento.',
  codigo_invalido: 'Ese código no coincide.',
  codigo_vencido: 'El código venció o se acabaron los intentos. Pide uno nuevo.',
  sin_sesion: 'Tu sesión se cerró. Ingresa de nuevo con tu correo.',
  // Ingreso rápido (Face ID / huella, app 1.2)
  llave_invalida: 'Tu ingreso rápido ya no sirve. Entra con el código del correo.',
  // Generales
  datos_invalidos: 'Revisa los datos e intenta de nuevo.',
  peticion_invalida: 'Revisa los datos e intenta de nuevo.',
  sin_red: 'Sin conexión. Revisa tus datos o el wifi e intenta de nuevo.',
  error_interno: 'Algo falló en TaxiCun. Intenta de nuevo en un momento.',
  // Perfil y conductor
  nombre_invalido: 'Escribe tu nombre completo.',
  celular_invalido: 'Celular de 10 dígitos que empiece por 3.',
  completa_tu_perfil: 'Completa tu nombre y tu celular primero.',
  empresa_desconocida: 'Esta cooperativa aún no está en TaxiCun.',
  empresa_no_disponible: 'Esta cooperativa todavía no presta servicio en TaxiCun.',
  movil_invalido: 'Revisa el número de móvil.',
  placa_invalida: 'Placa con formato ABC123.',
  placa_registrada: 'Esa placa ya está registrada en la cooperativa.',
  conductor_no_aprobado: 'Tu registro está en revisión.',
  // Tiempo real
  falta_hola: 'No pudimos conectarnos con la central. Intenta de nuevo.',
  ya_tienes_un_viaje: 'Ya tienes un viaje en curso.',
  ya_tienes_un_servicio: 'Ya tienes un servicio en curso.',
  servicio_no_disponible: 'Ese servicio ya no está disponible.',
  viaje_ajeno: 'No pudimos pedir el taxi. Intenta de nuevo.',
  solicitud_invalida: 'No pudimos pedir el taxi. Intenta de nuevo.',
  origen_invalido: 'Mueve el mapa a tu punto e intenta de nuevo.',
  // Servidor 0.2.2: topes de precio con las tarifas de la cooperativa.
  tarifa_invalida: 'No pudimos calcular la tarifa de ese viaje. Revisa el destino e intenta de nuevo.',
  valor_invalido: 'Ese valor no es válido para este viaje. Corrígelo e intenta de nuevo.',
  // Servidor 0.6.0 (fase 2 del panel): la recogida está muy lejos de la zona de servicio.
  fuera_de_zona: 'Ese punto está fuera de la zona de servicio de la cooperativa. Mueve el punto de recogida o llama a la central.',
  // Servidor 0.9.0 (ronda 4A): «Avisar a la central» (SOS).
  sos_no_disponible: 'La central de tu cooperativa no recibe avisos por la app. Si estás en peligro, llama al 123.',
  demasiados_sos: 'Ya le avisaste a la central hace un momento.',
  // Servidor 0.14.0 (ronda A de «algoritmos»): el precio del viaje lo calcula TaxiCun por la ruta en calles.
  cotizacion_vencida: 'El precio de tu viaje cambió.',
  sin_tarifas: 'No pudimos calcular la tarifa de ese viaje. Revisa el destino e intenta de nuevo.',
  // Servidor 0.16.0 (promoción «Viaje gratis», nucleo/promo.js).
  premio_no_disponible: 'Ese viaje gratis ya no está disponible.',
  no_es_conductor: 'Esta opción es solo para conductores registrados.',
  version_condiciones: 'Las condiciones cambiaron. Ábrelas de nuevo y revísalas.',
  // Servidor 0.21.0 (TaxiCun abierto): el registro en un municipio abierto y las fotos de los documentos.
  falta_afiliadora: 'Escribe la empresa a la que está afiliado tu taxi.',
  afiliadora_invalida: 'Escribe solo el nombre de la empresa de tu taxi.',
  terminos_pendientes: 'Para seguir, acepta los términos para conductores.',
  no_es_abierto: 'Esta opción es solo para conductores de TaxiCun.',
  documento_desconocido: 'Ese documento no se pide.',
  foto_invalida: 'No pudimos leer esa foto. Toma otra o escoge una de tu galería.',
  foto_muy_grande: 'La foto pesa mucho. Toma otra.',
  foto_muy_pequena: 'La foto es muy pequeña. Tómala más de cerca.',
  foto_tipo: 'No pudimos leer esa foto. Toma otra o escoge una de tu galería.',
  // Servidor 0.22.0 (Negocios, nucleo/negocios.js). campo_invalido trae el campo: su texto sale de TEXTOS_CAMPO.
  campo_invalido: 'Revisa los datos de tu negocio.',
  maximo_negocios: 'Ya tienes el máximo de negocios por cuenta. Borra uno para registrar otro.',
  negocio_cambiado: 'Tu negocio cambió mientras lo editabas. Cargamos lo último: revisa y guarda otra vez.',
  negocio_retirado: 'interOS retiró este negocio de la app: ya no se puede cambiar ni borrar. Si crees que es un error, escribe a info@taxicun.com.',
  negocio_no_existe: 'Ese negocio ya no existe.',
  municipio_desconocido: 'Ese municipio todavía no está en TaxiCun.',
};

const TEXTO_DESCONOCIDO = 'Algo falló. Intenta de nuevo.';

// e: ErrorServidor, { codigo, campo? } o el código como texto. Devuelve la frase para la persona.
export function textoError(e) {
  const codigo = typeof e === 'string' ? e : e?.codigo;
  if (codigo === 'campo_invalido' && typeof e?.campo === 'string' && Object.hasOwn(TEXTOS_CAMPO, e.campo)) return TEXTOS_CAMPO[e.campo];
  return (codigo && Object.hasOwn(TEXTOS, codigo) && TEXTOS[codigo]) || TEXTO_DESCONOCIDO;
}

// Negocios: los códigos que también usa el registro del conductor dicen otra cosa aquí (los términos son los de
// negocios) y el 429 (10 cambios por hora, 30 fotos por hora) se explica sin importar su código.
const TEXTOS_NEGOCIO = {
  terminos_pendientes: 'Para registrar tu negocio, acepta los términos para negocios.',
  demasiados: 'Hiciste muchos cambios seguidos. Intenta de nuevo en un rato.',
};
export function textoErrorNegocio(e) {
  const codigo = typeof e === 'string' ? e : e?.codigo;
  if (e?.estado === 429) return TEXTOS_NEGOCIO.demasiados;
  return (codigo && Object.hasOwn(TEXTOS_NEGOCIO, codigo) && TEXTOS_NEGOCIO[codigo]) || textoError(e);
}

export class ErrorServidor extends Error {
  // datos: lo que el servidor manda junto al código y la app puede usar: retryS (los segundos para reintentar) y campo
  // (el campo que no sirvió, en campo_invalido de Negocios).
  constructor(codigo, estado = 0, datos = null) {
    const campo = typeof datos?.campo === 'string' && /^[a-z_]{1,30}$/.test(datos.campo) ? datos.campo : null;
    super(textoError({ codigo, campo }));
    this.name = 'ErrorServidor';
    this.codigo = codigo;
    this.estado = estado;
    if (campo) this.campo = campo;
    const retryS = Number(datos?.retryS);
    if (Number.isFinite(retryS) && retryS >= 0 && retryS <= 86400) this.retryS = Math.ceil(retryS);
  }
}

/* ---------------- HTTP ---------------- */

// publica: rutas sin sesión (POST auth/llave). Ahí un 401 es «esa llave no sirve», no
// «tu sesión se cerró»: no se borra nada ni se avisa, y se lanza el código del servidor.
async function pedir(metodo, ruta, cuerpo, { avisarSesion = true, publica = false, espera = ESPERA_MS } = {}) {
  const cabeceras = { Accept: 'application/json' };
  const t = token();
  if (t) cabeceras.Authorization = `Bearer ${t}`;
  const opciones = { method: metodo, headers: cabeceras, cache: 'no-store', credentials: 'omit' };
  if (cuerpo !== undefined) {
    cabeceras['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), espera);
  opciones.signal = control.signal;
  let r;
  try {
    r = await fetch(new URL(ruta, URL_API), opciones);
  } catch {
    throw new ErrorServidor('sin_red', 0);
  } finally {
    clearTimeout(reloj);
  }
  let datos = null;
  try {
    datos = await r.json();
  } catch {
    /* respuesta vacía o que no es JSON (p. ej. la página de error de un proxy) */
  }
  if (r.status === 401 && publica) {
    const codigo = typeof datos?.error === 'string' && /^[a-z_]+$/.test(datos.error) ? datos.error : 'llave_invalida';
    throw new ErrorServidor(codigo, 401);
  }
  if (r.status === 401) {
    borrarToken();
    if (avisarSesion) sesion.emit('cerrada', { codigo: 'sin_sesion' });
    throw new ErrorServidor('sin_sesion', 401);
  }
  if (!r.ok) {
    // Solo códigos del servidor ({ error: 'codigo_en_minusculas' }); el 404 de Fastify trae otra forma.
    const codigo = typeof datos?.error === 'string' && /^[a-z_]+$/.test(datos.error) ? datos.error : 'error_interno';
    throw new ErrorServidor(codigo, r.status, datos);
  }
  return datos ?? {};
}

// ruta relativa a URL_API: 'yo', 'auth/codigo'…
// opciones: { avisarSesion: false } para no emitir 'cerrada' con un 401 (p. ej. al salir).
export function api(metodo, ruta, cuerpo, opciones) {
  return pedir(metodo, ruta, cuerpo, opciones);
}

export const pedirCodigo = (correo) => api('POST', 'auth/codigo', { correo: String(correo || '').trim() });

// Entra con el código del correo y guarda la sesión. Devuelve { usuario, conductor }.
export async function entrar(correo, codigo) {
  const r = await api('POST', 'auth/entrar', {
    correo: String(correo || '').trim(),
    codigo: String(codigo ?? '').replace(/\D/g, ''),
    dispositivo: ES_NATIVA ? 'app' : 'web',
  });
  if (!r.token) throw new ErrorServidor('error_interno', 200);
  guardarToken(r.token);
  return conMotivo({ usuario: r.usuario, conductor: r.conductor ?? null }, r);
}

// Servidor 0.6.0: el motivo de un conductor rechazado o retirado (conductor.motivo, o motivo_conductor) pasa
// tal cual; la app lo pinta como texto (S30).
function conMotivo(salida, r) {
  if (typeof r?.motivo_conductor === 'string') salida.motivo_conductor = r.motivo_conductor;
  return salida;
}

/* ---------------- Ingreso rápido (app 1.2: Face ID / huella) ----------------
 * Una «llave» es un secreto largo que el servidor da UNA vez (POST yo/llave) y que la app
 * guarda en el llavero del teléfono (nucleo/nativo.js). Con ella se entra sin el código del
 * correo (POST auth/llave), igual que con entrar(). El servidor guarda solo su huella. */
export const crearLlave = (nombre) => api('POST', 'yo/llave', nombre ? { nombre: String(nombre).slice(0, 60) } : {}); // → { id, secreto }
export const borrarLlave = (id) => api('DELETE', `yo/llave/${encodeURIComponent(id)}`, undefined, { avisarSesion: false });

// Entra con una llave guardada y guarda la sesión. Devuelve { usuario, conductor }.
// Errores: llave_invalida (revocada, borrada o de una cuenta eliminada) y los límites del código.
export async function entrarConLlave(id, secreto) {
  const r = await pedir('POST', 'auth/llave', {
    id: String(id || ''),
    secreto: String(secreto || ''),
    dispositivo: ES_NATIVA ? 'app' : 'web',
  }, { avisarSesion: false, publica: true });
  if (!r.token) throw new ErrorServidor('error_interno', 200);
  guardarToken(r.token);
  return conMotivo({ usuario: r.usuario, conductor: r.conductor ?? null }, r);
}

export const yo = () => api('GET', 'yo'); // { usuario, conductor }
export const actualizarYo = (datos) => api('PATCH', 'yo', datos); // { nombre?, celular? } → { usuario, conductor }
export const registrarConductor = (d) => api('PUT', 'conductor', d); // { empresa, movil, placa, vehiculo?, color?, ubicacion? } → { usuario, conductor }
// TaxiCun abierto (servidor 0.21.0): los documentos del conductor. subirDocumento: la foto en base64 (JPEG).
export const documentosConductor = () => api('GET', 'conductor/documentos');
export const subirDocumento = (tipo, imagen) => api('PUT', `conductor/documentos/${encodeURIComponent(tipo)}`, { imagen }, { espera: 60000 });
export const borrarDocumento = (tipo) => api('DELETE', `conductor/documentos/${encodeURIComponent(tipo)}`);

// «Lejos de toda cooperativa» (servidor 0.11.0, docs/CONTRATO.md §13; nucleo/lejos.js):
//  cercania({ lat, lng, precisionM? }) → { lejos, km, umbralKm, exento, cooperativa }. Con un servidor anterior, 404: la
//    app sigue sin aviso.
//  interesado(cuerpo de lejos.cuerpoInteresado) → { ok: true } siempre que el formato cuadre (400 datos_invalidos si no).
//    Con un servidor anterior, 404 (rutaNoDisponible): la app ofrece escribir a info@taxicun.com.
export const cercania = (pos) => api('POST', 'cercania', pos);
export const interesado = (d) => api('POST', 'interesados', d);

// Fuera de turno de verdad (servidor 0.11.1, docs/CONTRATO.md §14): la app del conductor sale de turno y la central no se
// lo confirmó por el bus (bus medio caído o cerrado). → { ok, enTurno } (enTurno: true si tiene un servicio en curso).
// Con un servidor anterior, 404 (rutaNoDisponible): no hay nada más que hacer (el «fin» del plugin ya lo dijo).
// turnoEn: cuándo salió de turno (ms): si después volvió a entrar por el bus, la central no toma este aviso atrasado.
export const fueraDeTurno = ({ motivo = 'turno_apagado', turnoEn = null } = {}) => api('POST', 'conductor/turno', {
  enTurno: false, motivo: String(motivo).slice(0, 40), ...(Number(turnoEn) > 0 ? { turnoEn: Number(turnoEn) } : {}),
});

/* ---------------- Ronda 4A: SOS y avisos de la cooperativa (servidor 0.9.0) ----------------
 * Contrato en la cabecera de nucleo/central.js. Con un servidor anterior estas rutas responden 404 (no_existe o
 * error_interno): quien llama lo toma como «no disponible» y no le dice nada a la persona. */

// «Avisar a la central»: { rol: 'pasajero'|'conductor', empresa?, viajeId?, pos?: { lat, lng, precision? }, clave }
// → { ok, id, veces, prueba? }. Errores: sos_no_disponible (403), demasiados_sos (429, con retryS). nucleo/sos.js
// reintenta con la misma clave si no hay señal.
export const sos = (d) => api('POST', 'sos', d);
// Servidor 0.17.0: el GPS del taxi del conductor ({ disponible: false } o { disponible: true, enLinea, roboAbierto }) y
// «Reportar robo» ({ clave, pos? } → { ok, enLinea }; 403 robo_no_disponible, 429 demasiados_reportes).
export const gpsMiTaxi = () => api('GET', 'conductor/gps', undefined, { espera: 8000 });
export const reportarRobo = (d) => api('POST', 'conductor/gps/robo', d, { espera: 15000 });
// Los avisos de la cooperativa de los últimos 30 días → { avisos: [{ id, titulo, texto, de, en, leido }] }.
export const avisos = (rol) => api('GET', `avisos?rol=${rol === 'conductor' ? 'conductor' : 'pasajero'}`);
// Marca leídos (hasta 50 ids) → { ok }.
export const avisosLeidos = (ids) => api('POST', 'avisos/leidos', { ids: [...ids].slice(0, 50) });
// Pasajero: las cooperativas cuyos avisos apagó → { bajas: ['cootransrural'] }.
export const bajasAvisos = () => api('GET', 'yo/avisos');
// Pasajero: apaga (recibir: false) o vuelve a encender los avisos de una cooperativa → { ok }.
export const cambiarBajaAvisos = (empresa, recibir) => api('PUT', 'yo/avisos', { empresa: String(empresa || ''), recibir: Boolean(recibir) });

/* ---------------- Ronda A de «algoritmos» (servidor 0.14.0, nucleo/reparto.js) ----------------
 * Solo se llaman si la bienvenida trae rutas (la llave de rutas está puesta): con un servidor anterior o sin llave, la
 * app no las pide. Las dos esperan poco (la app sigue como hoy si no responden a tiempo). */

// Punto para el servidor: solo lat y lng (y el id de la tabla oficial del destino, si lo tiene).
const puntoCotizacion = (p, conTarifa = false) => {
  if (!p) return null;
  const r = { lat: Number(p.lat), lng: Number(p.lng) };
  if (conTarifa && typeof p.idTarifa === 'string' && p.idTarifa) r.idTarifa = p.idTarifa.slice(0, 60);
  return r;
};
// El valor del viaje calculado por TaxiCun → { cotizacion, valor, tipo, km, min, fuente, vence, version } (crudo: lo
// valida reparto.limpiarCotizacion). Errores: 400 datos_invalidos, 403 empresa_no_disponible, 422 fuera_de_zona, 429
// demasiados_intentos, 503 sin_tarifas, sin_red (también si tarda más de 4 s).
export const cotizar = (empresa, origen, destino) => api('POST', 'viajes/cotizacion', {
  empresa: String(empresa || ''), origen: puntoCotizacion(origen), destino: puntoCotizacion(destino, true),
}, { espera: 4000 });
// «El taxi más cercano llega en ~X min» → { min: n | null, fuente }. Espera 3 s.
export const llegada = (empresa, origen) => api('POST', 'viajes/llegada', { empresa: String(empresa || ''), origen: puntoCotizacion(origen) }, { espera: 3000 });

/* ---------------- Ronda B de «algoritmos» (servidor 0.15.0, nucleo/seguridad.js) ----------------
 * «¿Todo bien en tu viaje?»: la respuesta del pasajero ({ viajeId, preguntaId, respuesta: 'vista' | 'bien' | 'ayuda' })
 * → { ok, estado: 'preguntando' | 'bien' | 'ayuda' | 'sin_respuesta' | 'cerrada' }. Errores: 400 datos_invalidos, 404
 * no_existe (no es su pregunta o ya no existe), 429 demasiados_intentos (retryS), sin_red (también si tarda más de 8 s).
 * Solo se llama cuando la central mandó una pregunta (un servidor anterior nunca la manda). */
export const seguridad = (d) => api('POST', 'viajes/seguridad', d, { espera: 8000 });

/* ---------------- Promoción «Viaje gratis» (servidor 0.16.0, nucleo/promo.js) ----------------
 * Solo se llaman si la bienvenida trajo la promoción (pasajero) o hubo un viaje con promoción (conductor): con un servidor
 * anterior no se piden (y si se pidieran, 404: la app no muestra nada nuevo). Lo que vuelve lo valida nucleo/promo.js. */

// Pasajero: la tarjeta, los viajes de la tarjeta y los últimos premios → { promo, viajes, premios }.
export const promoMia = () => api('GET', 'promociones/mia', undefined, { espera: 8000 });
// Conductor: «Pagos de TaxiCun» → { condiciones, comoMePagan, semanas, viajes }. 403 no_es_conductor.
export const promosConductor = () => api('GET', 'conductor/promociones', undefined, { espera: 8000 });
// Conductor: acepta las condiciones de pagos de la promoción → { ok, aceptadasEn }. 409 version_condiciones.
export const aceptarCondicionesPromo = (version) => api('POST', 'conductor/promociones/aceptar', { version: String(version || '') });

/* ---------------- Negocios (servidor 0.22.0, nucleo/negocios.js) ----------------
 * Los negocios del dueño, con la sesión de la app (cualquier cuenta). Lo que vuelve lo valida nucleo/negocios.js
 * (normalizarMios, normalizarMio). Errores: 422 campo_invalido (con campo), 422 terminos_pendientes, 409 maximo_negocios,
 * 409 negocio_cambiado (versión vieja), 409 negocio_retirado, 404 negocio_no_existe, 422 foto_invalida / foto_muy_grande /
 * foto_muy_pequena, 429 (textoErrorNegocio). */

// → { terminos, maximo, categorias, negocios: [NegocioDelDueno] }
export const misNegocios = () => api('GET', 'mis-negocios');
// { terminos, municipio, nombre, categoria, descripcion, direccion, lat, lng, whatsapp, telefono, horario, domicilio,
//   solicitud } → 201 NegocioDelDueno (pendiente). solicitud: la llave del formulario (negocios.nuevaSolicitud); con la
// misma llave otra vez, el servidor responde el mismo negocio en vez de registrar otro. Espera larga (datos móviles
// lentos): si la app se rinde antes que el servidor, el reintento con la misma llave no lo duplica.
export const crearNegocio = (d) => api('POST', 'mis-negocios', d, { espera: ESPERA_NEGOCIO_MS });
// Los mismos campos sin terminos y con la versión → NegocioDelDueno (vuelve a pendiente, version + 1; sin cambios, igual
// que estaba: ni el estado ni la versión cambian).
export const editarNegocio = (id, d) => api('PUT', `mis-negocios/${encodeURIComponent(id)}`, d, { espera: ESPERA_NEGOCIO_MS });
// La foto en base64 (JPEG, ya achicada en el celular) → NegocioDelDueno (vuelve a pendiente). Espera larga (datos móviles).
export const subirFotoNegocio = (id, imagen) => api('PUT', `mis-negocios/${encodeURIComponent(id)}/foto`, { imagen }, { espera: 60000 });
// → lo mismo que misNegocios().
export const borrarNegocio = (id) => api('DELETE', `mis-negocios/${encodeURIComponent(id)}`);

// La foto de un negocio para su dueño (también sin publicar): GET /api/mis-negocios/:id/foto con la sesión. Una <img> no
// puede mandar el token: se trae aquí y la pantalla la muestra con un blob:. → Blob (JPEG o PNG) o null si no hay o falla.
export async function fotoMiNegocio(id) {
  const t = token();
  if (!t) return null;
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 20000);
  try {
    const r = await fetch(new URL(`mis-negocios/${encodeURIComponent(id)}/foto`, URL_API), {
      headers: { Authorization: `Bearer ${t}` }, cache: 'no-store', credentials: 'omit', signal: control.signal,
    });
    if (!r.ok || !/^image\/(jpeg|png)\b/.test(r.headers.get('content-type') || '')) return null;
    return await r.blob();
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

// ¿La ruta no existe en este servidor (anterior a la 0.9.0)? Fastify responde 404 con otra forma (error_interno).
export const rutaNoDisponible = (e) => e?.estado === 404 || e?.estado === 405 || e?.codigo === 'no_existe';

// Borra la cuenta en el servidor y, solo si lo logró, la sesión de este teléfono.
// Si falla (sin red, error), lanza y no borra nada: la persona puede intentar otra vez.
export async function eliminarCuenta() {
  await api('DELETE', 'yo');
  borrarToken();
}

// Cierra la sesión: avisa al servidor (sin importar si falla) y la borra del teléfono.
// No emite 'cerrada': la persona lo pidió. El tiempo real lo cierra quien llama (bus.cerrar()).
export async function salir() {
  try {
    if (token()) await pedir('POST', 'auth/salir', undefined, { avisarSesion: false });
  } catch {
    /* sin red o sesión ya vencida: igual se borra aquí */
  }
  borrarToken();
}
