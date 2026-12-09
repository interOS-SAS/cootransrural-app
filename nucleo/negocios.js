// Negocios en TaxiCun (modo real, servidor 0.22.0; docs/CONTRATO.md §22 del servidor). Pedido de Oscar (8-dic-2026):
// «que cualquier negocio se pueda registrar y cualquier persona lo pueda ver, pedir a domicilio… en la app de TaxiCun
// crear la opción de registrar comercio».
//  - Cualquier persona ve los negocios PUBLICADOS por interOS en un municipio de TaxiCun abierto (API pública, sin sesión)
//    y les escribe por WhatsApp, los llama o pide un taxi hasta allá («Llévame»).
//  - Cualquier cuenta de la app registra hasta MAXIMO_NEGOCIOS negocios (con la sesión: nucleo/servidor.js
//    misNegocios, crearNegocio, editarNegocio, subirFotoNegocio, borrarNegocio). Quedan «pendiente» hasta que interOS los
//    publica; cualquier cambio del dueño los devuelve a revisión.
//
// Contrato (lo que usa la app):
//   GET /api/negocios/municipios → { version: 1, municipios: [{ id: 'taxicun-<slug>', nombre, centro: { lat, lng },
//                                    negocios: <publicados> }] }                  (Cache-Control: public, max-age=60)
//   GET /api/negocios?municipio=<id> → { version: 1, municipio, total, negocios: [NegocioPublico] }   (ETag, max-age=60)
//       404 { error: 'municipio_desconocido' }; 404/405 de otra forma (servidor anterior) → SinNegocios('no_disponible').
//   GET /api/negocios/<id>/foto?v=<foto> → la foto (solo de los publicados).
//   NegocioPublico: { id (uuid), municipio, nombre, categoria, descripcion|null, direccion, lat, lng, whatsapp|null,
//                     telefono|null, horario|null, domicilio, foto: null | 16 hex }
//   NegocioDelDueno: NegocioPublico + { estado, motivo|null, version, creado, actualizado }
//   POST /api/mis-negocios lleva además la llave del formulario (solicitud, nuevaSolicitud): la misma llave otra vez
//   devuelve el mismo negocio. Guardar lo mismo no cambia nada, salvo un rechazado (vuelve a pendiente). Uno retirado no se
//   edita ni se borra (409 negocio_retirado).
//
// Todo lo que llega del servidor pasa por los normalizadores (lo raro se descarta) y se pinta como texto (S30). Los
// enlaces de WhatsApp y de llamada se arman SOLO con dígitos validados; la foto, solo del mismo origen bajo /api/negocios/.
// Sin DOM y sin config.js: se prueba en Node (pruebas/negocios-nucleo.mjs).
import { distanciaKm } from './util.js';
import { plano, planoLineas, idMunicipio } from './que-hacer.js';

// La versión de taxicun.com/terminos-negocios/ que la app muestra y manda al registrar (si no coincide con la del
// servidor, responde terminos_pendientes).
export const TERMINOS_NEGOCIOS = 'negocios-0.1-borrador';
export const MAXIMO_NEGOCIOS = 3;
// Categorías: el nombre del grupo (chips) y el de uno solo (tarjetas y formulario).
export const CATEGORIAS = Object.freeze({
  comida: 'Comida', tienda: 'Tiendas', drogueria: 'Droguerías', ferreteria: 'Ferreterías', belleza: 'Belleza',
  salud: 'Salud', hospedaje: 'Hospedaje', servicios: 'Servicios', otro: 'Otros',
});
export const CATEGORIA_UNA = Object.freeze({
  comida: 'Comida', tienda: 'Tienda', drogueria: 'Droguería', ferreteria: 'Ferretería', belleza: 'Belleza',
  salud: 'Salud', hospedaje: 'Hospedaje', servicios: 'Servicios', otro: 'Otro',
});
// Estados del negocio para su dueño.
export const ESTADOS = Object.freeze({ pendiente: 'En revisión', publicado: 'Publicado', rechazado: 'No publicado', retirado: 'Retirado' });
export const SALUDO_WHATSAPP = 'Hola, te encontré en TaxiCun';
// Largo de los textos (los mismos del servidor).
export const LIMITES = Object.freeze({ nombre: [2, 80], descripcion: [1, 400], direccion: [3, 120], horario: [1, 160] });
// El punto del negocio: Cundinamarca y alrededores (la caja del servidor).
export const CAJA_PUNTO = Object.freeze({ sur: 3, norte: 6.2, oeste: -75.2, este: -72.8 });

// Qué decirle a la persona cuando un campo no sirve (también el 422 campo_invalido del servidor, en nucleo/servidor.js).
export const TEXTOS_CAMPO = Object.freeze({
  municipio: 'Escoge el municipio de tu negocio.',
  nombre: 'Escribe el nombre de tu negocio (de 2 a 80 letras).',
  categoria: 'Escoge la categoría de tu negocio.',
  descripcion: 'La descripción puede tener hasta 400 letras.',
  direccion: 'Escribe la dirección de tu negocio (de 3 a 120 letras).',
  punto: 'Mueve el mapa hasta que el pin quede en tu negocio.',
  whatsapp: 'El WhatsApp debe ser un celular de 10 dígitos que empiece por 3.',
  telefono: 'El teléfono debe ser un celular de 10 dígitos o un fijo que empiece por 60 (por ejemplo 601 234 5678).',
  horario: 'El horario puede tener hasta 160 letras.',
  contacto: 'Escribe un WhatsApp o un teléfono para que tus clientes te contacten.',
});
const NOMBRE_CAMPO = { nombre: 'El nombre', descripcion: 'La descripción', direccion: 'La dirección', horario: 'El horario' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_MUNICIPIO = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FOTO = /^[0-9a-f]{16}$/;
const CACHE_MS = 60 * 1000; // la API pública manda max-age=60
const ESPERA_MS = 12000;
// Lo que el servidor no acepta en un texto: < > ` y los caracteres de control (en la descripción, el salto de línea sí).
const RAROS = /[<>`\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const RAROS_LARGO = /[<>`\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/;
// Lo que se cuela al copiar y pegar y el servidor rechaza (src/negocios.js textoPlano, por clases de Unicode): control
// (Cc), formato (Cf: invisibles y de dirección), uso privado (Co), sustitutos sueltos (Cs), separadores de línea y párrafo,
// los «ignorables» (Default_Ignorable_Code_Point), el braille en blanco (U+2800) y los sin asignar (Cn) fuera de los bloques
// de emojis (U+1F000–1FAFF). Se quitan sin decir nada, salvo lo que arma un emoji: la unión U+200D entre dos pictogramas y
// el selector U+FE0E/FE0F justo después de un emoji (el cocinero, el corazón rojo), que el servidor sí acepta.
// Sin lookbehind (Safari anterior a la 16.4 no lo entiende y la página entera no cargaría): se revisa letra por letra. Si
// el navegador no conoce estas clases, queda la lista a mano de antes (quita también la unión de los emojis).
const INVISIBLES = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
const CLASES = (() => {
  try {
    return {
      raro: new RegExp('[\\p{Cc}\\p{Cf}\\p{Co}\\p{Cs}\\p{Zl}\\p{Zp}\\p{Default_Ignorable_Code_Point}\\u{2800}]', 'u'),
      sinAsignar: new RegExp('\\p{Cn}', 'u'),
      picto: new RegExp('\\p{Extended_Pictographic}', 'u'),
      emoji: new RegExp('\\p{Emoji}', 'u'),
      modificador: new RegExp('\\p{Emoji_Modifier}', 'u'),
    };
  } catch {
    return null;
  }
})();
// ¿Es esta letra algo que el servidor no acepta? (sin contar < > `, que se le dicen a la persona)
function esRaro(c) {
  if (CLASES.raro.test(c)) return true;
  const n = c.codePointAt(0);
  return CLASES.sinAsignar.test(c) && !(n >= 0x1f000 && n <= 0x1faff);
}
// Una línea sin lo raro (la unión y los selectores de un emoji armado se quedan).
function quitarRaros(t) {
  if (!CLASES) return t.replace(INVISIBLES, '');
  const l = [...t];
  const es = (x, re) => x !== undefined && re.test(x);
  let r = '';
  for (let i = 0; i < l.length; i += 1) {
    const c = l[i];
    if (c === '\u200d') {
      const antes = es(l[i - 1], CLASES.picto) || ((l[i - 1] === '\ufe0f' || es(l[i - 1], CLASES.modificador)) && es(l[i - 2], CLASES.picto));
      if (antes && es(l[i + 1], CLASES.picto)) r += c;
    } else if (c === '\ufe0e' || c === '\ufe0f') {
      if (es(l[i - 1], CLASES.emoji)) r += c;
    } else if (!esRaro(c)) r += c;
  }
  return r;
}
// Distancia del pin al centro del municipio escogido desde la que se pregunta si el negocio sí queda allí.
export const LEJOS_MUNICIPIO_KM = 4;

// Largo en caracteres, como el servidor ([...t].length): un emoji cuenta uno (en .length contaría dos).
export const letras = (t) => [...String(t ?? '')].length;
const esIdMunicipio = (v) => typeof v === 'string' && v.length >= 3 && v.length <= 40 && ID_MUNICIPIO.test(v);
const numero = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
const sinTildes = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/* ---------------- Teléfonos ---------------- */

export const whatsappValido = (v) => typeof v === 'string' && /^3\d{9}$/.test(v);
export const telefonoValido = (v) => typeof v === 'string' && /^(3\d{9}|60\d{8})$/.test(v);

// Lo que escribe o pega la persona («310 123 4567», «+57 (310) 555-1234», «0057 310 555 1234») en 10 dígitos; '' si
// no queda nada. Quita el +57, el 57 y el 0057 de adelante, como el servidor.
export function soloDigitos(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 14 && d.startsWith('0057')) d = d.slice(4);
  else if (d.length === 12 && d.startsWith('57')) d = d.slice(2);
  return d;
}

// «310 123 4567» / «601 234 5678».
export function telefonoTexto(n) {
  const d = String(n ?? '');
  return /^\d{10}$/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : '';
}

// https://wa.me/57<10 dígitos>?text=… — solo con un celular validado; si no, ''.
export function enlaceWhatsApp(numero, texto = SALUDO_WHATSAPP) {
  const n = String(numero ?? '');
  if (!whatsappValido(n)) return '';
  return `https://wa.me/57${n}?text=${encodeURIComponent(plano(texto, 200) || SALUDO_WHATSAPP)}`;
}

// tel:+57<10 dígitos> — solo con un celular o un fijo (60…) validados; si no, ''.
export function enlaceLlamar(numero) {
  const n = String(numero ?? '');
  return telefonoValido(n) ? `tel:+57${n}` : '';
}

/* ---------------- Fotos ---------------- */

// Dirección de una foto de negocio: del mismo origen que la API y bajo /api/negocios/; si no, ''.
export function urlFotoSegura(u, urlApi) {
  if (typeof u !== 'string' || !u || u.length > 300) return '';
  let base;
  let url;
  try {
    base = new URL(urlApi);
    url = new URL(u, base);
  } catch {
    return '';
  }
  if (url.origin !== base.origin || url.username || url.password || url.hash) return '';
  if (!url.pathname.startsWith(`${base.pathname.replace(/\/?$/, '/')}negocios/`) || url.pathname.includes('..')) return '';
  return url.href;
}

// /api/negocios/<id>/foto?v=<foto> (la foto pública de un negocio publicado).
export function urlFotoNegocio(id, foto, urlApi) {
  if (!UUID.test(String(id || '')) || !FOTO.test(String(foto || ''))) return '';
  return urlFotoSegura(`negocios/${id}/foto?v=${foto}`, urlApi);
}

/* ---------------- Normalizadores (lo que manda el servidor) ---------------- */

export function normalizarNegocio(n, urlApi) {
  if (!n || typeof n !== 'object' || !UUID.test(String(n.id || ''))) return null;
  const nombre = plano(n.nombre, LIMITES.nombre[1]);
  const lat = numero(n.lat, -5, 14);
  const lng = numero(n.lng, -82, -66);
  if (!nombre || lat === null || lng === null) return null; // sin nombre o con un punto fuera de Colombia: fuera
  const foto = typeof n.foto === 'string' && FOTO.test(n.foto) ? n.foto : null;
  return {
    id: n.id.toLowerCase(),
    municipio: esIdMunicipio(n.municipio) ? n.municipio : '',
    nombre,
    categoria: Object.hasOwn(CATEGORIAS, n.categoria) ? n.categoria : 'otro',
    descripcion: planoLineas(n.descripcion, LIMITES.descripcion[1]),
    direccion: plano(n.direccion, LIMITES.direccion[1]),
    lat,
    lng,
    whatsapp: whatsappValido(n.whatsapp) ? n.whatsapp : '',
    telefono: telefonoValido(n.telefono) ? n.telefono : '',
    horario: plano(n.horario, LIMITES.horario[1]),
    domicilio: n.domicilio === true,
    foto,
    fotoUrl: foto ? urlFotoNegocio(n.id.toLowerCase(), foto, urlApi) : '',
  };
}

const fecha = (v) => (typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : '');

// El negocio para su dueño: además el estado, el motivo (si no se publicó o se retiró) y la versión (para editar).
export function normalizarMio(n, urlApi) {
  const base = normalizarNegocio(n, urlApi);
  if (!base) return null;
  const estado = Object.hasOwn(ESTADOS, n.estado) ? n.estado : 'pendiente';
  return {
    ...base,
    // La foto pública solo existe si está publicado; la del dueño se pide con la sesión (servidor.fotoMiNegocio).
    fotoUrl: estado === 'publicado' ? base.fotoUrl : '',
    estado,
    motivo: estado === 'rechazado' || estado === 'retirado' ? plano(n.motivo, 300) : '',
    version: Number.isInteger(n.version) && n.version >= 0 ? n.version : null,
    creado: fecha(n.creado),
    actualizado: fecha(n.actualizado),
  };
}

// GET /api/mis-negocios → { terminos, maximo, negocios }.
export function normalizarMios(r, urlApi) {
  const vistos = new Set();
  const negocios = (Array.isArray(r?.negocios) ? r.negocios : []).slice(0, 20)
    .map((n) => normalizarMio(n, urlApi)).filter((n) => n && !vistos.has(n.id) && vistos.add(n.id));
  const maximo = Number.isInteger(r?.maximo) && r.maximo >= 1 && r.maximo <= 50 ? r.maximo : MAXIMO_NEGOCIOS;
  const terminos = typeof r?.terminos === 'string' && /^[a-z0-9.-]{1,40}$/.test(r.terminos) ? r.terminos : TERMINOS_NEGOCIOS;
  return { terminos, maximo, negocios };
}

export function normalizarMunicipio(m) {
  if (!m || typeof m !== 'object' || !esIdMunicipio(m.id)) return null;
  const nombre = plano(m.nombre, 60);
  if (!nombre) return null;
  const lat = numero(m.centro?.lat, -5, 14);
  const lng = numero(m.centro?.lng, -82, -66);
  return {
    id: m.id,
    nombre,
    centro: lat !== null && lng !== null ? { lat, lng } : null,
    negocios: Number.isInteger(m.negocios) && m.negocios >= 0 ? m.negocios : 0,
  };
}

/* ---------------- Lista ---------------- */

// Le pone los km a cada uno y los ordena del más cercano al más lejano (sin «desde», el orden del servidor: por nombre).
export function ordenarPorDistancia(negocios, desde) {
  if (!desde || !Number.isFinite(desde.lat) || !Number.isFinite(desde.lng)) return negocios.map((n) => ({ ...n, km: null }));
  return negocios.map((n) => ({ ...n, km: distanciaKm(desde, n) })).sort((a, b) => a.km - b.km);
}

// Las categorías que tienen negocios (en el orden de CATEGORIAS), para los chips: [{ id, nombre, n }].
export function categoriasDe(negocios) {
  const cuenta = new Map();
  for (const n of negocios) cuenta.set(n.categoria, (cuenta.get(n.categoria) || 0) + 1);
  return Object.keys(CATEGORIAS).filter((c) => cuenta.has(c)).map((c) => ({ id: c, nombre: CATEGORIAS[c], n: cuenta.get(c) }));
}

export const deCategoria = (negocios, categoria) => (categoria && categoria !== 'todos' ? negocios.filter((n) => n.categoria === categoria) : negocios);

/* ---------------- Municipio ---------------- */

/**
 * El municipio de TaxiCun abierto para la lista de negocios:
 *  1) el de la empresa actual si es de TaxiCun abierto (EM.ABIERTA: su id);
 *  2) si no, el de la lista con el mismo nombre de pueblo («Facatativá» → taxicun-facatativa);
 *  3) si no, el centro más cercano a la posición del pasajero (o, sin ella, al centro de la cooperativa).
 * empresa: { id, abierta, pueblo, centro }. municipios: los de GET /api/negocios/municipios (normalizados).
 * Devuelve { id, nombre } o null.
 */
export function escogerMunicipio({ empresa = null, municipios = [], posicion = null } = {}) {
  const lista = (Array.isArray(municipios) ? municipios : []).filter((m) => m && esIdMunicipio(m.id));
  if (empresa?.abierta && esIdMunicipio(empresa.id)) {
    const igual = lista.find((m) => m.id === empresa.id);
    return { id: empresa.id, nombre: igual?.nombre || plano(empresa.pueblo, 60) || 'tu municipio' };
  }
  const llave = sinTildes(empresa?.pueblo);
  const porNombre = llave ? lista.find((m) => sinTildes(m.nombre) === llave || m.id === `taxicun-${idMunicipio(empresa.pueblo)}`) : null;
  if (porNombre) return { id: porNombre.id, nombre: porNombre.nombre };
  const valido = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  const desde = valido(posicion) ? posicion : valido(empresa?.centro) ? empresa.centro : null;
  if (!desde) return null;
  const cerca = lista.filter((m) => valido(m.centro)).map((m) => ({ m, km: distanciaKm(desde, m.centro) })).sort((a, b) => a.km - b.km)[0];
  return cerca ? { id: cerca.m.id, nombre: cerca.m.nombre } : null;
}

// El municipio abierto con el centro más cercano al punto (hasta maxKm, si se da) → el municipio o null.
export function municipioCercano(punto, municipios, { maxKm = Infinity } = {}) {
  if (!punto || !Number.isFinite(punto.lat) || !Number.isFinite(punto.lng)) return null;
  const cerca = (Array.isArray(municipios) ? municipios : [])
    .filter((m) => m && esIdMunicipio(m.id) && Number.isFinite(m.centro?.lat) && Number.isFinite(m.centro?.lng))
    .map((m) => ({ m, km: distanciaKm(punto, m.centro) })).sort((a, b) => a.km - b.km)[0];
  return cerca && cerca.km <= maxKm ? cerca.m : null;
}

/**
 * ¿El pin quedó lejos del municipio escogido? Solo si está a más de LEJOS_MUNICIPIO_KM de su centro Y el centro de otro
 * municipio le queda más cerca (en un municipio grande, una vereda lejos del centro no cuenta).
 * → { municipio (el escogido), cerca (el más cercano al pin), km (del pin al centro del escogido) } o null.
 */
export function puntoFueraDeMunicipio(punto, municipioId, municipios) {
  const lista = Array.isArray(municipios) ? municipios : [];
  const m = lista.find((x) => x?.id === municipioId);
  if (!m?.centro || !punto || !Number.isFinite(punto.lat) || !Number.isFinite(punto.lng)) return null;
  const km = distanciaKm(punto, m.centro);
  if (!(km > LEJOS_MUNICIPIO_KM)) return null;
  const cerca = municipioCercano(punto, lista);
  return cerca && cerca.id !== m.id ? { municipio: m, cerca, km } : null;
}

/* ---------------- Formulario (registro y edición) ---------------- */

// Como el servidor (src/negocios.js unaLinea y variasLineas): primero los espacios (\u2028, \ufeff, \u00a0… quedan como un
// espacio, igual que allá), luego lo raro de cada línea, y otra vez los espacios (quitar algo pudo dejar dos seguidos).
const espacios = (v) => v.replace(/\s+/g, ' ').trim();
const lineas = (v) => v.replace(/\r\n?/g, '\n').split('\n').map(espacios).join('\n').replace(/\n{3,}/g, '\n\n').trim();
const unaLinea = (v) => espacios(quitarRaros(espacios(String(v ?? ''))));
const variasLineas = (v) => lineas(lineas(String(v ?? '')).split('\n').map(quitarRaros).join('\n'));

// Los valores del formulario a partir de un negocio del dueño (para editar).
export function datosFormulario(n) {
  return {
    municipio: n?.municipio || '',
    nombre: n?.nombre || '',
    categoria: n?.categoria || '',
    descripcion: n?.descripcion || '',
    direccion: n?.direccion || '',
    lat: Number.isFinite(n?.lat) ? n.lat : null,
    lng: Number.isFinite(n?.lng) ? n.lng : null,
    whatsapp: n?.whatsapp || '',
    telefono: n?.telefono || '',
    horario: n?.horario || '',
    domicilio: n?.domicilio === true,
  };
}

/**
 * Revisa el formulario como lo revisa el servidor y arma el cuerpo:
 *  - registro (terminos: la versión aceptada; solicitud: la llave del formulario, nuevaSolicitud): POST /api/mis-negocios
 *    { terminos, municipio, nombre, categoria, descripcion, direccion, lat, lng, whatsapp, telefono, horario, domicilio,
 *      solicitud }
 *  - edición (version): PUT /api/mis-negocios/:id con los mismos campos sin terminos y con la versión.
 * Los opcionales vacíos van en null. → { cuerpo } o { error: { campo, texto } } (el primero que falle, en el orden del
 * formulario).
 */
export function validarNegocio(d, { terminos = null, version = null, solicitud = null } = {}) {
  const mal = (campo, texto = TEXTOS_CAMPO[campo]) => ({ error: { campo, texto } });
  const texto = (campo, { opcional = false, multilinea = false } = {}) => {
    const v = multilinea ? variasLineas(d?.[campo]) : unaLinea(d?.[campo]);
    const [min, max] = LIMITES[campo];
    if (!v) return opcional ? { v: null } : mal(campo);
    if ((multilinea ? RAROS_LARGO : RAROS).test(v)) return mal(campo, `${NOMBRE_CAMPO[campo]} no puede llevar los signos < > ni \`.`);
    const n = letras(v); // en caracteres, como el servidor
    if (n < min || n > max) return mal(campo);
    return { v };
  };
  const municipio = String(d?.municipio ?? '');
  if (!esIdMunicipio(municipio)) return mal('municipio');
  const nombre = texto('nombre');
  if (nombre.error) return nombre;
  const categoria = String(d?.categoria ?? '');
  if (!Object.hasOwn(CATEGORIAS, categoria)) return mal('categoria');
  const descripcion = texto('descripcion', { opcional: true, multilinea: true });
  if (descripcion.error) return descripcion;
  const direccion = texto('direccion');
  if (direccion.error) return direccion;
  const lat = Number(d?.lat);
  const lng = Number(d?.lng);
  if (d?.lat === null || d?.lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)
    || lat < CAJA_PUNTO.sur || lat > CAJA_PUNTO.norte || lng < CAJA_PUNTO.oeste || lng > CAJA_PUNTO.este) return mal('punto');
  const whatsapp = soloDigitos(d?.whatsapp) || null;
  if (whatsapp && !whatsappValido(whatsapp)) return mal('whatsapp');
  const telefono = soloDigitos(d?.telefono) || null;
  if (telefono && !telefonoValido(telefono)) return mal('telefono');
  if (!whatsapp && !telefono) return mal('contacto');
  const horario = texto('horario', { opcional: true });
  if (horario.error) return horario;
  const campos = {
    municipio,
    nombre: nombre.v,
    categoria,
    descripcion: descripcion.v,
    direccion: direccion.v,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    whatsapp,
    telefono,
    horario: horario.v,
    domicilio: d?.domicilio === true,
  };
  if (version !== null && version !== undefined) return { cuerpo: { ...campos, version } };
  const llave = typeof solicitud === 'string' && UUID.test(solicitud) ? { solicitud: solicitud.toLowerCase() } : {};
  return { cuerpo: { terminos: terminos || TERMINOS_NEGOCIOS, ...campos, ...llave } };
}

// La llave del registro (POST /api/mis-negocios { solicitud }): un uuid en minúsculas por formulario. Si el registro sí
// se guardó pero la respuesta no llegó (datos lentos, sin red, un 5xx del proxy) y la app lo manda otra vez con la misma
// llave, el servidor responde el que ya está en vez de registrarlo dos veces (también con el máximo lleno).
// Sin crypto (no debería pasar en la app), null: la llave es opcional y el registro va igual, sin ella.
export function nuevaSolicitud() {
  try {
    const c = globalThis.crypto;
    if (typeof c?.randomUUID === 'function') return c.randomUUID().toLowerCase();
    const b = c.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; // versión 4
    b[8] = (b[8] & 0x3f) | 0x80; // variante
    const x = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
  } catch {
    return null;
  }
}

/* ---------------- Cliente de la API pública ---------------- */

export class SinNegocios extends Error {
  constructor(motivo) {
    super(motivo);
    this.motivo = motivo; // 'no_disponible' (servidor anterior) | 'municipio_desconocido' | 'sin_red' | 'error'
  }
}

// Cliente con caché corta en memoria. urlApi: N.URL_API; pedir: fetch (en las pruebas, uno falso).
export function crearNegocios({ urlApi, pedir = (...a) => globalThis.fetch(...a) } = {}) {
  const cache = new Map();
  async function json(ruta) {
    const guardado = cache.get(ruta);
    if (guardado && Date.now() - guardado.t < CACHE_MS) return guardado.datos;
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ESPERA_MS);
    let r;
    try {
      // Pública: sin token ni cookies. «no-cache» revalida con el ETag (304 si nada cambió).
      r = await pedir(new URL(ruta, urlApi).href, { headers: { Accept: 'application/json' }, cache: 'no-cache', credentials: 'omit', signal: control.signal });
    } catch {
      throw new SinNegocios('sin_red');
    } finally {
      clearTimeout(reloj);
    }
    let datos = null;
    try {
      datos = await r.json();
    } catch {
      datos = null;
    }
    if (r.status === 404 && datos?.error === 'municipio_desconocido') throw new SinNegocios('municipio_desconocido');
    if (r.status === 404 || r.status === 405) throw new SinNegocios('no_disponible');
    if (!r.ok || !datos || typeof datos !== 'object') throw new SinNegocios('error');
    cache.set(ruta, { t: Date.now(), datos });
    return datos;
  }
  const api = {
    // Los municipios de TaxiCun abierto con cuántos negocios publicados tiene cada uno.
    async municipios() {
      const d = await json('negocios/municipios');
      return (Array.isArray(d?.municipios) ? d.municipios : []).slice(0, 300).map(normalizarMunicipio).filter(Boolean);
    },
    // Los publicados de un municipio → { municipio, total, negocios } (normalizados, sin repetidos).
    async listar(municipio) {
      if (!esIdMunicipio(municipio)) throw new SinNegocios('municipio_desconocido');
      const d = await json(`negocios?municipio=${encodeURIComponent(municipio)}`);
      const vistos = new Set();
      const negocios = (Array.isArray(d?.negocios) ? d.negocios : []).slice(0, 500)
        .map((n) => normalizarNegocio(n, urlApi)).filter((n) => n && !vistos.has(n.id) && vistos.add(n.id));
      return { municipio, total: negocios.length, negocios };
    },
    // El municipio para la lista (ver escogerMunicipio). Sin la lista (servidor anterior, sin red), solo la empresa
    // abierta; si no, null.
    async escoger({ empresa = null, posicion = null } = {}) {
      let municipios = [];
      try {
        municipios = await api.municipios();
      } catch (e) {
        if (!(empresa?.abierta && esIdMunicipio(empresa.id))) throw e;
      }
      return escogerMunicipio({ empresa, municipios, posicion });
    },
    olvidar: () => cache.clear(),
  };
  return api;
}
