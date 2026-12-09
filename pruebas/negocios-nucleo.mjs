// Negocios (nucleo/negocios.js), sin navegador, con la forma del contrato del servidor 0.22.0 (§22): validación de lo que
// manda la API pública y la del dueño, enlaces de WhatsApp y de llamada solo con dígitos validados, fotos solo del mismo
// origen bajo /api/negocios/, el municipio para la lista, el formulario (el cuerpo exacto del POST y del PUT) y el
// cliente (caché, municipio desconocido, servidor anterior, sin red).
// Uso: node pruebas/negocios-nucleo.mjs   (sale con 1 si algo falla)
import * as G from '../nucleo/negocios.js';

let bien = 0;
let fallas = 0;
const ok = (c, m) => {
  console.log(`${c ? '✔' : '✘'} ${m}`);
  if (c) bien += 1;
  else fallas += 1;
};
const API = 'https://taxicun.com/api/';
const ID = '3f1c2b9a-5d4e-4f60-8a7b-1c2d3e4f5a6b';
const negocio = (extra = {}) => ({
  id: ID, municipio: 'taxicun-facatativa', nombre: 'Panadería La Espiga', categoria: 'comida', descripcion: 'Pan caliente.\nAlmojábanas los domingos.',
  direccion: 'Calle 6 # 3-21, centro', lat: 4.8105, lng: -74.3541, whatsapp: '3101234567', telefono: '6018421234', horario: 'Lunes a sábado, 6 a. m. a 8 p. m.',
  domicilio: true, foto: 'a1b2c3d4e5f60718', ...extra,
});

// Teléfonos y enlaces
ok(G.enlaceWhatsApp('3101234567') === 'https://wa.me/573101234567?text=Hola%2C%20te%20encontr%C3%A9%20en%20TaxiCun', 'WhatsApp: wa.me/57<10 dígitos> con «Hola, te encontré en TaxiCun»');
ok(G.enlaceWhatsApp('6018421234') === '' && G.enlaceWhatsApp('31012345678') === '' && G.enlaceWhatsApp('310123456a') === '' && G.enlaceWhatsApp(null) === '', 'WhatsApp: un fijo, 11 dígitos, letras o nada no arman enlace');
ok(G.enlaceWhatsApp('3101234567&text=x') === '' && G.enlaceWhatsApp('3101234567"><script>') === '', 'WhatsApp: nada pegado al número pasa');
ok(G.enlaceLlamar('3101234567') === 'tel:+573101234567' && G.enlaceLlamar('6018421234') === 'tel:+576018421234', 'llamar: tel:+57 con celular o fijo (60…)');
ok(G.enlaceLlamar('7018421234') === '' && G.enlaceLlamar('123') === '' && G.enlaceLlamar('javascript:alert(1)') === '', 'llamar: otros números no arman enlace');
ok(G.soloDigitos('+57 310-123 4567') === '3101234567' && G.soloDigitos('(601) 842 1234') === '6018421234' && G.soloDigitos('') === '', 'lo que escribe la persona queda en 10 dígitos');
ok(G.telefonoTexto('3101234567') === '310 123 4567' && G.telefonoTexto('6018421234') === '601 842 1234' && G.telefonoTexto('12') === '', 'teléfono para mostrar: «310 123 4567»');

// Fotos
ok(G.urlFotoNegocio(ID, 'a1b2c3d4e5f60718', API) === `https://taxicun.com/api/negocios/${ID}/foto?v=a1b2c3d4e5f60718`, 'foto: /api/negocios/<id>/foto?v=<foto> del mismo origen');
ok(G.urlFotoNegocio('../yo', 'a1b2c3d4e5f60718', API) === '' && G.urlFotoNegocio(ID, 'ZZZ', API) === '', 'foto: id o huella raros, sin foto');
ok(G.urlFotoSegura('https://evil.test/api/negocios/x', API) === '' && G.urlFotoSegura('/api/que-hacer/fotos/a.jpg', API) === '' && G.urlFotoSegura('javascript:alert(1)', API) === '' && G.urlFotoSegura('//evil.test/api/negocios/a', API) === '', 'foto: otro dominio, otra ruta o javascript: no pasan');

// Normalizadores
const n = G.normalizarNegocio(negocio(), API);
ok(n && n.nombre === 'Panadería La Espiga' && n.categoria === 'comida' && n.domicilio === true && n.descripcion === 'Pan caliente.\nAlmojábanas los domingos.', 'negocio público con su descripción (con salto de línea)');
ok(n.fotoUrl.endsWith(`/api/negocios/${ID}/foto?v=a1b2c3d4e5f60718`) && n.whatsapp === '3101234567' && n.telefono === '6018421234', 'con la foto y los teléfonos validados');
const raro = G.normalizarNegocio(negocio({ nombre: '  <img src=x onerror=alert(1)>\u202e Tienda ', categoria: 'casino', whatsapp: '57310', telefono: 'tel:123', domicilio: 'sí', foto: '../../yo', municipio: '../x', horario: 'Lunes\na viernes' }), API);
ok(raro && raro.nombre === '<img src=x onerror=alert(1)> Tienda' && raro.categoria === 'otro', 'textos planos (sin controles) y categoría desconocida → «otro»');
ok(raro.whatsapp === '' && raro.telefono === '' && raro.domicilio === false && raro.foto === null && raro.fotoUrl === '' && raro.municipio === '' && raro.horario === 'Lunes a viernes', 'teléfonos, domicilio, foto y municipio raros se descartan; el horario va en una línea');
ok(G.normalizarNegocio(negocio({ id: 'x' }), API) === null && G.normalizarNegocio(negocio({ lat: '4.8' }), API) === null && G.normalizarNegocio(negocio({ lng: 10 }), API) === null && G.normalizarNegocio(negocio({ nombre: '' }), API) === null, 'id que no es uuid, punto raro o sin nombre: fuera');
const mio = G.normalizarMio(negocio({ estado: 'rechazado', motivo: 'La foto no es del negocio.', version: 3, creado: '2026-12-08T10:00:00Z', actualizado: '2026-12-08T11:00:00Z' }), API);
ok(mio && mio.estado === 'rechazado' && mio.motivo === 'La foto no es del negocio.' && mio.version === 3 && mio.fotoUrl === '', 'del dueño: estado, motivo y versión; sin publicar, la foto pública no se pide');
ok(G.normalizarMio(negocio({ estado: 'publicado', motivo: 'viejo', version: 1 }), API).motivo === '' && G.normalizarMio(negocio({ estado: 'publicado', version: 1 }), API).fotoUrl !== '', 'publicado: sin motivo y con la foto pública');
ok(G.normalizarMio(negocio({ estado: 'raro', version: 'x' }), API).estado === 'pendiente' && G.normalizarMio(negocio({ version: 'x' }), API).version === null, 'estado o versión raros');
const mios = G.normalizarMios({ terminos: 'negocios-0.1-borrador', maximo: 3, negocios: [negocio({ estado: 'pendiente', version: 1 }), negocio({ estado: 'pendiente', version: 1 }), { id: 'malo' }] }, API);
ok(mios.negocios.length === 1 && mios.maximo === 3 && mios.terminos === 'negocios-0.1-borrador', 'mis negocios sin repetidos ni dañados');
ok(G.ESTADOS.pendiente === 'En revisión' && G.ESTADOS.rechazado === 'No publicado' && G.CATEGORIAS.drogueria === 'Droguerías' && G.CATEGORIA_UNA.drogueria === 'Droguería', 'textos en español de estados y categorías');

// Lista
const lista = [G.normalizarNegocio(negocio({ id: '00000000-0000-4000-8000-000000000001', lat: 4.83, categoria: 'tienda' }), API), G.normalizarNegocio(negocio(), API), G.normalizarNegocio(negocio({ id: '00000000-0000-4000-8000-000000000002', categoria: 'tienda' }), API)];
const orden = G.ordenarPorDistancia(lista, { lat: 4.8106, lng: -74.3541 });
ok(orden[0].km < orden[2].km && orden[2].id === '00000000-0000-4000-8000-000000000001', 'ordena por distancia y pone los km');
ok(G.ordenarPorDistancia(lista, null).every((x) => x.km === null), 'sin posición: el orden del servidor, sin km');
ok(JSON.stringify(G.categoriasDe(lista)) === JSON.stringify([{ id: 'comida', nombre: 'Comida', n: 1 }, { id: 'tienda', nombre: 'Tiendas', n: 2 }]), 'chips: solo las categorías con negocios, en orden y con su cuenta');
ok(G.deCategoria(lista, 'tienda').length === 2 && G.deCategoria(lista, 'todos').length === 3, 'filtro por categoría');

// Municipio
const MUNS = [
  { id: 'taxicun-facatativa', nombre: 'Facatativá', centro: { lat: 4.8097, lng: -74.3542 }, negocios: 3 },
  { id: 'taxicun-el-rosal', nombre: 'El Rosal', centro: { lat: 4.8526, lng: -74.2606 }, negocios: 0 },
  { id: 'taxicun-madrid', nombre: 'Madrid', centro: { lat: 4.7346, lng: -74.2641 }, negocios: 1 },
];
ok(JSON.stringify(G.escogerMunicipio({ empresa: { id: 'taxicun-el-rosal', abierta: true, pueblo: 'El Rosal' }, municipios: MUNS, posicion: { lat: 4.81, lng: -74.35 } })) === '{"id":"taxicun-el-rosal","nombre":"El Rosal"}', 'empresa de TaxiCun abierto: su municipio (aunque el GPS esté en otro)');
ok(G.escogerMunicipio({ empresa: { id: 'taxicun-tabio', abierta: true, pueblo: 'Tabio' }, municipios: [] })?.nombre === 'Tabio', 'abierta sin la lista: su id y su pueblo');
ok(G.escogerMunicipio({ empresa: { id: 'facatativa-autofaca', abierta: false, pueblo: 'Facatativa' }, municipios: MUNS, posicion: { lat: 4.73, lng: -74.26 } })?.id === 'taxicun-facatativa', 'cooperativa: el municipio con el mismo nombre de pueblo (sin importar tildes)');
ok(G.escogerMunicipio({ empresa: { id: 'cootransrural', abierta: false, pueblo: 'Subachoque' }, municipios: MUNS, posicion: { lat: 4.74, lng: -74.27 } })?.id === 'taxicun-madrid', 'sin el mismo nombre: el centro más cercano al pasajero');
ok(G.escogerMunicipio({ empresa: { id: 'x', pueblo: 'Otro', centro: { lat: 4.85, lng: -74.26 } }, municipios: MUNS })?.id === 'taxicun-el-rosal' && G.escogerMunicipio({ empresa: { id: 'x', pueblo: 'Otro' }, municipios: MUNS }) === null, 'sin posición: el más cercano al centro de la cooperativa; sin nada, null');
ok(G.normalizarMunicipio({ id: '../x', nombre: 'X' }) === null && G.normalizarMunicipio({ id: 'taxicun-x', nombre: '' }) === null && G.normalizarMunicipio({ id: 'taxicun-x', nombre: 'X', centro: { lat: 'a' } }).centro === null, 'municipios raros fuera; centro raro → null');

// Formulario
const datos = { municipio: 'taxicun-facatativa', nombre: '  Panadería   La Espiga ', categoria: 'comida', descripcion: 'Pan caliente.  \r\n\r\n\r\n\r\nAlmojábanas.', direccion: 'Calle 6 # 3-21', lat: 4.81051234567, lng: -74.354, whatsapp: '310 123 4567', telefono: '', horario: '', domicilio: true };
const v = G.validarNegocio(datos, { terminos: 'negocios-0.1-borrador' });
ok(JSON.stringify(v.cuerpo) === JSON.stringify({ terminos: 'negocios-0.1-borrador', municipio: 'taxicun-facatativa', nombre: 'Panadería La Espiga', categoria: 'comida', descripcion: 'Pan caliente.\n\nAlmojábanas.', direccion: 'Calle 6 # 3-21', lat: 4.810512, lng: -74.354, whatsapp: '3101234567', telefono: null, horario: null, domicilio: true }), `registro: el cuerpo exacto del POST (${JSON.stringify(v.cuerpo)})`);
const e = G.validarNegocio({ ...datos, nombre: 'La Espiga' }, { version: 4 });
ok(e.cuerpo && !('terminos' in e.cuerpo) && e.cuerpo.version === 4 && Object.keys(e.cuerpo).at(-1) === 'version', 'edición: sin términos y con la versión');
const campo = (cambio) => G.validarNegocio({ ...datos, ...cambio }).error?.campo;
ok(campo({ nombre: 'A' }) === 'nombre' && campo({ nombre: 'x'.repeat(81) }) === 'nombre' && campo({ nombre: 'Tienda <b>' }) === 'nombre', 'nombre: de 2 a 80 y sin < >');
ok(G.validarNegocio({ ...datos, nombre: 'Tienda `x`' }).error.texto === 'El nombre no puede llevar los signos < > ni `.', 'el aviso dice cuáles signos no van');
ok(campo({ municipio: '' }) === 'municipio' && campo({ categoria: 'casino' }) === 'categoria' && campo({ direccion: 'ab' }) === 'direccion', 'municipio, categoría y dirección');
ok(campo({ descripcion: 'x'.repeat(401) }) === 'descripcion' && !campo({ descripcion: 'Uno\nDos' }) && campo({ horario: 'L\nV' }) === undefined && campo({ horario: 'x'.repeat(161) }) === 'horario', 'descripción ≤ 400 (con saltos), horario ≤ 160');
ok(campo({ lat: null }) === 'punto' && campo({ lat: 40.7, lng: -74 }) === 'punto' && campo({ lng: 'x' }) === 'punto', 'el punto: dentro de Cundinamarca y alrededores');
ok(campo({ whatsapp: '6018421234' }) === 'whatsapp' && campo({ whatsapp: '', telefono: '12345' }) === 'telefono' && campo({ whatsapp: '', telefono: '' }) === 'contacto', 'WhatsApp de celular, teléfono válido y al menos uno');
ok(G.validarNegocio({ ...datos, whatsapp: '', telefono: '601 842 1234' }).cuerpo?.telefono === '6018421234', 'solo el fijo también sirve');
ok(G.validarNegocio({ ...datos, nombre: 'La\u200b Espiga\u202e' }).cuerpo?.nombre === 'La Espiga', 'los invisibles pegados se quitan');
// Revisión (9-dic): como el servidor (src/negocios.js datosNegocio), el largo en caracteres y los invisibles que rechaza.
ok(G.letras('Pan 🍞🥐') === 6 && G.letras('') === 0 && G.letras(null) === 0, 'letras: un emoji cuenta uno');
ok(G.validarNegocio({ ...datos, nombre: '🍞'.repeat(41) }).cuerpo?.nombre === '🍞'.repeat(41) && campo({ nombre: '🍞'.repeat(81) }) === 'nombre', 'nombre de 41 emojis pasa (el servidor lo acepta); de 81, no');
ok(G.validarNegocio({ ...datos, descripcion: `${'a'.repeat(398)}🍞🥐` }).cuerpo?.descripcion.length === 402 && campo({ descripcion: `${'a'.repeat(399)}🍞🥐` }) === 'descripcion', 'descripción: 398 letras y 2 emojis pasan (400); 401, no');
ok(G.validarNegocio({ ...datos, nombre: 'Tienda\u206aSol\u2065 \u206f' }).cuerpo?.nombre === 'TiendaSol', 'nombre: los invisibles \\u2065 y \\u206a-\\u206f también se quitan (el servidor los rechaza)');
ok(G.validarNegocio({ ...datos, direccion: 'Calle\u0001 6\u0085 # 3-21\u007f' }).cuerpo?.direccion === 'Calle 6 # 3-21', 'los caracteres de control pegados se quitan sin culpar a los signos < >');
ok(G.validarNegocio({ ...datos, descripcion: 'Pan\u2028de yuca\u00a0 y\tqueso\nAlmojábanas' }).cuerpo?.descripcion === 'Pan de yuca y queso\nAlmojábanas', 'descripción: los espacios raros quedan como un espacio, como en el servidor');
ok(G.soloDigitos('0057 310 555 1234') === '3105551234' && G.soloDigitos('+57 (310) 555-1234') === '3105551234' && G.soloDigitos('57 601 842 1234') === '6018421234', 'teléfonos: quita +57, 57 y 0057 como el servidor');
ok(G.validarNegocio({ ...datos, whatsapp: '0057 (310) 555-1234', telefono: '+57 601 842 1234' }).cuerpo?.whatsapp === '3105551234', 'WhatsApp pegado con 0057 sirve');
// El pin y el municipio
const FACA = { lat: 4.8133, lng: -74.3544 };
ok(G.municipioCercano(FACA, MUNS)?.id === 'taxicun-facatativa' && G.municipioCercano({ lat: 5.9, lng: -73.0 }, MUNS, { maxKm: 15 }) === null && G.municipioCercano(null, MUNS) === null, 'municipioCercano: el centro más cercano (con tope opcional)');
const fuera = G.puntoFueraDeMunicipio(FACA, 'taxicun-el-rosal', MUNS);
ok(fuera?.municipio.id === 'taxicun-el-rosal' && fuera.cerca.id === 'taxicun-facatativa' && fuera.km > 10, `pin en Facatativá con «El Rosal» escogido: lejos (${fuera?.km.toFixed(1)} km) y más cerca de Facatativá`);
ok(G.puntoFueraDeMunicipio(FACA, 'taxicun-facatativa', MUNS) === null && G.puntoFueraDeMunicipio({ lat: 4.75, lng: -74.354 }, 'taxicun-facatativa', [MUNS.find((m) => m.id === 'taxicun-facatativa')]) === null && G.puntoFueraDeMunicipio(FACA, 'taxicun-nada', MUNS) === null, 'en su municipio, lejos pero sin otro más cerca, o sin datos: null');
// La llave del registro (idempotencia: el mismo POST con la misma llave no registra otro)
const llave = G.nuevaSolicitud();
ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(llave) && llave !== G.nuevaSolicitud(), 'nuevaSolicitud: un uuid v4 en minúsculas, distinto cada vez');
const conLlave = G.validarNegocio(datos, { terminos: 'negocios-0.1-borrador', solicitud: llave.toUpperCase() }).cuerpo;
ok(conLlave.solicitud === llave && Object.keys(conLlave).at(-1) === 'solicitud' && !('solicitud' in G.validarNegocio(datos, { terminos: 'x', solicitud: 'no-es-uuid' }).cuerpo), 'el POST lleva la llave en minúsculas; una llave rara no va');
ok(!('solicitud' in G.validarNegocio(datos, { version: 3, solicitud: llave }).cuerpo), 'el PUT no lleva llave');
// Texto por clases de Unicode, como el servidor: lo raro se quita, los emojis armados se quedan.
const nom = (t) => G.validarNegocio({ ...datos, nombre: t }).cuerpo?.nombre;
ok(nom('Cocina 👨‍🍳 Sol') === 'Cocina 👨‍🍳 Sol' && G.letras(nom('Cocina 👨‍🍳 Sol')) === 14 && nom('Amor ❤️') === 'Amor ❤️' && nom('1️⃣ uno') === '1️⃣ uno', 'los emojis armados (unión U+200D, selector FE0F, tecla) se quedan; el cocinero cuenta 3, como en el servidor');
ok(nom('Tienda\u061cSol') === 'TiendaSol' && nom('Tienda\u{E0041}Sol') === 'TiendaSol' && nom('Tienda\u3164Sol') === 'TiendaSol' && nom('Tienda\uE000Sol') === 'TiendaSol' && nom('Tienda\u2800Sol') === 'TiendaSol', 'se quitan U+061C, las etiquetas U+E00xx, el relleno hangul, el uso privado y el braille en blanco');
ok(nom('Hola\u200d Sol') === 'Hola Sol' && nom('Tienda\ufe0fSol') === 'TiendaSol' && nom('Pan\u2028de') === 'Pan de', 'la unión o el selector sueltos se quitan; U+2028 queda como un espacio (como en el servidor)');

// Cliente
const llamadas = [];
let modo = 'ok';
const pedir = async (url, op) => {
  llamadas.push({ url, op });
  if (modo === 'red') throw new TypeError('sin red');
  if (modo === '404') return { status: 404, ok: false, json: async () => ({ message: 'Route GET:/api/negocios not found', error: 'Not Found', statusCode: 404 }) };
  if (url.includes('municipio=taxicun-nada')) return { status: 404, ok: false, json: async () => ({ error: 'municipio_desconocido' }) };
  if (url.endsWith('/negocios/municipios')) return { status: 200, ok: true, json: async () => ({ version: 1, municipios: [...MUNS, { id: 'malo/x', nombre: 'Malo' }] }) };
  return { status: 200, ok: true, json: async () => ({ version: 1, municipio: 'taxicun-facatativa', total: 3, negocios: [negocio(), negocio(), negocio({ id: 'roto' })] }) };
};
const c = G.crearNegocios({ urlApi: API, pedir });
const d = await c.listar('taxicun-facatativa');
ok(d.negocios.length === 1 && d.total === 1 && d.municipio === 'taxicun-facatativa', 'lista sin repetidos ni dañados');
ok(llamadas[0].url === 'https://taxicun.com/api/negocios?municipio=taxicun-facatativa' && llamadas[0].op.credentials === 'omit' && !llamadas[0].op.headers.Authorization && llamadas[0].op.cache === 'no-cache', 'pública: GET /api/negocios?municipio=<id>, sin token ni cookies, revalida con el ETag');
await c.listar('taxicun-facatativa');
ok(llamadas.length === 1, 'caché corta en memoria');
ok((await c.municipios()).map((m) => m.id).join() === 'taxicun-facatativa,taxicun-el-rosal,taxicun-madrid', 'municipios normalizados (sin los raros)');
ok((await c.escoger({ empresa: { id: 'cootransrural', pueblo: 'El Rosal' } }))?.id === 'taxicun-el-rosal', 'escoger: con la lista del servidor');
let motivo = '';
try { await c.listar('taxicun-nada'); } catch (err) { motivo = err.motivo; }
ok(motivo === 'municipio_desconocido', '404 municipio_desconocido');
motivo = '';
try { await c.listar('../yo'); } catch (err) { motivo = err.motivo; }
ok(motivo === 'municipio_desconocido' && !llamadas.some((x) => x.url.includes('yo')), 'un id raro ni se pide');
modo = '404';
c.olvidar();
motivo = '';
try { await c.listar('taxicun-tabio'); } catch (err) { motivo = err.motivo; }
ok(motivo === 'no_disponible', 'servidor anterior (404 de otra forma): no_disponible');
ok((await c.escoger({ empresa: { id: 'taxicun-tabio', abierta: true, pueblo: 'Tabio' } }))?.id === 'taxicun-tabio', 'sin la lista, la empresa abierta igual tiene su municipio');
motivo = '';
try { await c.escoger({ empresa: { id: 'cootransrural', pueblo: 'El Rosal' } }); } catch (err) { motivo = err.motivo; }
ok(motivo === 'no_disponible', 'sin la lista y sin empresa abierta: no_disponible');
modo = 'red';
motivo = '';
try { await c.listar('taxicun-tabio'); } catch (err) { motivo = err.motivo; }
ok(motivo === 'sin_red', 'sin red: sin_red');

console.log(`\n${bien} bien, ${fallas} fallas`);
process.exit(fallas ? 1 : 0);
