/**
 * Hielo Attilio – intermediario entre la app y las planillas.
 *
 * Corre con la cuenta del administrador (dueño de las planillas). Los usuarios de la app
 * nunca tienen acceso directo a Drive: la app manda el token de Google del usuario, este
 * script verifica quién es, busca su perfil en Maestros > Usuarios y solo ejecuta las
 * operaciones que ese perfil tiene permitidas.
 */

// ---- Configuración ---------------------------------------------------------------
var ROOT_FOLDER_ID = '1OxVobZo3eKYggLJIUXKkxt8IANZH2EsG'; // "Hielo Attilio - Gestión"
var MAESTROS_ID = '1qo8FA6TzC8gND-_QpkeDj2SjBmm2POsonlxXC65rPVQ';
// Client ID de OAuth de la app (web, Android, iOS). Solo se aceptan tokens emitidos para ellos.
var CLIENT_IDS = [
  '146856557979-8n2gjs7bsvb3fj7ina6gestbr7qm936a.apps.googleusercontent.com',
];

// ---- Permisos por perfil ---------------------------------------------------------
// Hojas de Maestros que puede leer cada perfil (Usuarios solo ADMIN).
var MAESTROS_LECTURA = ['Productos', 'Insumos', 'Clientes', 'Proveedores', 'Categorias gasto', 'Meses'];
// Hojas de Maestros que se escriben al cerrar el mes.
var HOJAS_CIERRE = ['Meses', 'Estadisticas', 'Estadisticas productos', 'Estadisticas compradores', 'Repartos'];
var PERMISOS = {
  ADMIN: { todo: true },
  OPERADOR: {
    leerMaestros: MAESTROS_LECTURA,
    leerMes: ['Stock inicial', 'Movimientos stock', 'Cierre'],
    agregarMes: ['Movimientos stock', 'Ventas', 'Gastos'], // Gastos: compra de bolsas plásticas
    agregarMaestros: [],
    cierre: false,
  },
  CONTABLE: {
    leerMaestros: MAESTROS_LECTURA.concat(['Estadisticas', 'Estadisticas productos', 'Estadisticas compradores', 'Reparto', 'Repartos']),
    leerMes: ['Stock inicial', 'Movimientos stock', 'Ventas', 'Gastos', 'Cobros', 'Cierre'],
    agregarMes: ['Gastos', 'Movimientos stock'], // Movimientos: compra de bolsas plásticas desde Gasto
    agregarMaestros: ['Proveedores'],
    editarMaestros: ['Proveedores'], // ABM de proveedores
    cierre: true, // copiar planilla, crear carpeta, limpiar/actualizar, escribir Meses, Estadisticas y Repartos
  },
};

// ---- Entrada ---------------------------------------------------------------------
function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var usuario = identificar_(req.token);
    var r = ejecutar_(usuario, req.op, req.args || {});
    return json_({ ok: true, data: r });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doGet() {
  return json_({ ok: true, data: 'Hielo Attilio API' });
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---- Identidad -------------------------------------------------------------------
function identificar_(token) {
  if (!token) throw new Error('Falta iniciar sesión');
  var cache = CacheService.getScriptCache();
  var clave = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var guardado = cache.get(clave);
  var email;
  if (guardado) {
    email = guardado;
  } else {
    // Web manda un access token; Android/iOS mandan un ID token (JWT, con aud = Client ID web).
    var esIdToken = String(token).split('.').length === 3;
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?' + (esIdToken ? 'id_token=' : 'access_token=') + encodeURIComponent(token), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Sesión vencida, volvé a ingresar');
    var info = JSON.parse(res.getContentText());
    var cliente = esIdToken ? info.aud : (info.azp || info.aud);
    if (CLIENT_IDS.indexOf(cliente) < 0) throw new Error('Token no emitido para esta app');
    if (esIdToken && ['accounts.google.com', 'https://accounts.google.com'].indexOf(info.iss) < 0) throw new Error('Token no emitido por Google');
    if (!info.email || String(info.email_verified) !== 'true') throw new Error('Mail no verificado');
    email = String(info.email).toLowerCase();
    var vida = esIdToken ? Number(info.exp) - Math.floor(Date.now() / 1000) : (Number(info.expires_in) || 300);
    if (!(vida > 0)) throw new Error('Sesión vencida, volvé a ingresar');
    cache.put(clave, email, Math.min(vida, 3000));
  }
  var filas = Sheets.Spreadsheets.Values.get(MAESTROS_ID, 'Usuarios!A2:D').values || [];
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (String(f[0]).trim().toLowerCase() === email && String(f[3] || '').toUpperCase() !== 'NO') {
      var perfil = String(f[2]).trim().toUpperCase();
      if (!PERMISOS[perfil]) break;
      return { email: email, nombre: String(f[1] || ''), perfil: perfil };
    }
  }
  throw new Error('La cuenta ' + email + ' no tiene un perfil asignado. Pedile al administrador que la agregue en Maestros > Usuarios.');
}

// ---- Validaciones ----------------------------------------------------------------
function hoja_(rango) {
  var m = String(rango).match(/^'?(.*?)'?!/);
  if (!m) throw new Error('Rango inválido: ' + rango);
  return m[1].replace(/''/g, "'");
}

/** Verifica que el archivo esté dentro de la carpeta de la empresa. */
function dentroDeCarpeta_(id) {
  if (id === MAESTROS_ID || id === ROOT_FOLDER_ID) return true;
  var cache = CacheService.getScriptCache();
  if (cache.get('ok_' + id)) return true;
  var actual = id;
  for (var nivel = 0; nivel < 4; nivel++) {
    var padres = padres_(actual);
    if (padres.indexOf(ROOT_FOLDER_ID) >= 0) { cache.put('ok_' + id, '1', 21600); return true; }
    if (!padres.length) break;
    actual = padres[0];
  }
  throw new Error('Archivo fuera de la carpeta de la empresa');
}

/** IDs de las carpetas que contienen un archivo o carpeta (con DriveApp: no depende de la versión del servicio Drive). */
function padres_(id) {
  var item;
  try { item = DriveApp.getFileById(id); } catch (e) { item = DriveApp.getFolderById(id); }
  var it = item.getParents();
  var ids = [];
  while (it.hasNext()) ids.push(it.next().getId());
  return ids;
}

function puedeLeer_(u, id, rango) {
  var p = PERMISOS[u.perfil];
  if (p.todo) return;
  var h = hoja_(rango);
  var lista = id === MAESTROS_ID ? p.leerMaestros : p.leerMes;
  if (lista.indexOf(h) < 0) throw new Error('Tu perfil no puede ver ' + h);
}

function puedeAgregar_(u, id, rango) {
  var p = PERMISOS[u.perfil];
  if (p.todo) return;
  var h = hoja_(rango);
  if (id === MAESTROS_ID) {
    if (p.cierre && HOJAS_CIERRE.indexOf(h) >= 0) return;
    if (p.agregarMaestros.indexOf(h) >= 0) return;
  } else {
    if (p.agregarMes.indexOf(h) >= 0) return;
    if (p.cierre) return;
  }
  throw new Error('Tu perfil no puede cargar en ' + h);
}

function puedeModificar_(u, id, rango) {
  var p = PERMISOS[u.perfil];
  if (p.todo) return;
  var h = hoja_(rango);
  if (id === MAESTROS_ID && (p.editarMaestros || []).indexOf(h) >= 0) return;
  if (!p.cierre) throw new Error('Tu perfil no puede modificar datos');
  if (id === MAESTROS_ID && HOJAS_CIERRE.indexOf(h) < 0) {
    throw new Error('Tu perfil no puede modificar ' + h);
  }
}

function soloCierre_(u) {
  var p = PERMISOS[u.perfil];
  if (!p.todo && !p.cierre) throw new Error('Tu perfil no puede cerrar el mes');
}

// ---- Operaciones (mismas que la API de Sheets/Drive que usaba la app) -------------
function ejecutar_(u, op, a) {
  if (op === 'yo') return u;
  if (a.id) dentroDeCarpeta_(a.id);
  switch (op) {
    case 'getValues':
      puedeLeer_(u, a.id, a.range);
      return Sheets.Spreadsheets.Values.get(a.id, a.range, { valueRenderOption: 'UNFORMATTED_VALUE' }).values || [];
    case 'batchGet':
      a.ranges.forEach(function (r) { puedeLeer_(u, a.id, r); });
      var vr = Sheets.Spreadsheets.Values.batchGet(a.id, { ranges: a.ranges, valueRenderOption: 'UNFORMATTED_VALUE' }).valueRanges || [];
      return vr.map(function (v) { return v.values || []; });
    case 'append':
      puedeAgregar_(u, a.id, a.range);
      Sheets.Spreadsheets.Values.append({ values: a.rows }, a.id, a.range, { valueInputOption: 'USER_ENTERED', insertDataOption: 'INSERT_ROWS' });
      return null;
    case 'update':
      puedeModificar_(u, a.id, a.range);
      Sheets.Spreadsheets.Values.update({ values: a.rows }, a.id, a.range, { valueInputOption: 'USER_ENTERED' });
      return null;
    case 'clear':
      a.ranges.forEach(function (r) { puedeModificar_(u, a.id, r); });
      Sheets.Spreadsheets.Values.batchClear({ ranges: a.ranges }, a.id);
      return null;
    case 'findFile':
      dentroDeCarpeta_(a.parentId);
      var carpeta = DriveApp.getFolderById(a.parentId);
      var it = a.folder ? carpeta.getFoldersByName(a.name) : carpeta.getFilesByName(a.name);
      while (it.hasNext()) {
        var x = it.next();
        if (x.isTrashed()) continue;
        if (!a.folder && x.getMimeType() !== MimeType.GOOGLE_SHEETS) continue;
        return { id: x.getId(), name: x.getName() };
      }
      return null;
    case 'createFolder':
      soloCierre_(u);
      if (a.parentId !== ROOT_FOLDER_ID) throw new Error('Carpeta no permitida');
      return { id: DriveApp.getFolderById(a.parentId).createFolder(a.name).getId() };
    case 'copyFile':
      soloCierre_(u);
      dentroDeCarpeta_(a.fileId);
      dentroDeCarpeta_(a.parentId);
      return { id: DriveApp.getFileById(a.fileId).makeCopy(a.name, DriveApp.getFolderById(a.parentId)).getId() };
    default:
      throw new Error('Operación desconocida: ' + op);
  }
}
