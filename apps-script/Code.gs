/*************************************************************
 * FK FORMS — Backend en Google Apps Script
 *
 * Qué hace:
 *   · Recibe las respuestas de los formularios del repo fk-forms
 *   · Escribe una fila por respuesta en la pestaña del formulario
 *   · Evita duplicados y respuestas repetidas por doble clic
 *   · Guarda abandonos (leads que escribieron y no enviaron)
 *   · Avisa por email y/o WhatsApp al equipo de ventas
 *   · Cierra formularios por fecha o por cupo
 *
 * INSTALACIÓN (una sola vez, 5 minutos):
 *   1. Crea un Google Sheet nuevo. Ponle "FK Leads".
 *   2. Extensiones → Apps Script. Borra todo y pega este archivo.
 *   3. Arriba, elige la función  instalar  y dale ▶ Ejecutar.
 *      Autoriza cuando lo pida (es tu propia cuenta).
 *      Esto crea las pestañas Ajustes, Config y Resumen.
 *   4. Implementar → Nueva implementación → tipo "Aplicación web"
 *        · Ejecutar como:  Yo
 *        · Quién tiene acceso:  Cualquier usuario
 *      Copia la URL que termina en /exec
 *   5. Pega esa URL en  config.js  del repo, en appsScriptUrl.
 *   6. Llena la pestaña Ajustes (email de aviso, WhatsApp, etc.)
 *
 * IMPORTANTE: cada vez que cambies este código, haz
 *   Implementar → Gestionar implementaciones → editar → Versión: Nueva
 * o la URL seguirá sirviendo la versión vieja.
 *************************************************************/

var FK = {
  TAB_AJUSTES: 'Ajustes',
  TAB_CONFIG: 'Config',
  TAB_RESUMEN: 'Resumen',
  COLS_BASE: ['Fecha', 'Hora', 'Estado', 'Campaña', 'Fuente', 'Medio', 'Anuncio', 'Dispositivo'],
  COLS_FIN: ['Duplicado', 'Segundos', 'Página', 'Referrer', 'ID'],
  CACHE_MIN: 60 * 6
};

/* ============================================================
   1) ENTRADA HTTP
   ============================================================ */

function doPost(e) {
  try {
    var payload = leerPayload(e);
    if (!payload) return json({ ok: false, error: 'payload_vacio' });

    var accion = payload.action || 'submit';
    var meta = payload.meta || {};
    var rid = String(meta.rid || '');

    // Idempotencia: si el mismo envío llega dos veces (reintento del navegador),
    // se guarda una sola fila.
    if (rid) {
      var cache = CacheService.getScriptCache();
      var key = 'rid_' + accion + '_' + rid;
      if (cache.get(key)) return json({ ok: true, duplicado_envio: true });
      cache.put(key, '1', FK.CACHE_MIN * 60);
    }

    if (accion === 'partial') return json(guardar(payload, true));
    return json(guardar(payload, false));

  } catch (err) {
    registrarError(err, 'doPost');
    return json({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = p.callback;

  var data;
  if (p.action === 'status') {
    data = estadoFormulario(p.slug || '');
  } else {
    data = { ok: true, servicio: 'FK Forms', version: 1, hora: new Date().toISOString() };
  }

  // JSONP: Apps Script no envía cabeceras CORS en GET, así que el navegador
  // consulta el estado con un <script>.
  if (cb && /^[\w$]+$/.test(cb)) {
    return ContentService
      .createTextOutput(cb + '(' + JSON.stringify(data) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json(data);
}

/** Acepta JSON crudo (text/plain), JSON en el campo "payload" (form+iframe) o form normal. */
function leerPayload(e) {
  if (!e) return null;
  // a) cuerpo crudo
  if (e.postData && e.postData.contents) {
    var raw = e.postData.contents;
    try { return JSON.parse(raw); } catch (err) { }
    // puede venir urlencoded: payload=%7B...%7D
    var m = /(^|&)payload=([^&]*)/.exec(raw);
    if (m) { try { return JSON.parse(decodeURIComponent(m[2].replace(/\+/g, ' '))); } catch (e2) { } }
  }
  // b) parámetro payload
  if (e.parameter && e.parameter.payload) {
    try { return JSON.parse(e.parameter.payload); } catch (e3) { }
  }
  // c) formulario plano (último recurso)
  if (e.parameter && Object.keys(e.parameter).length) {
    var campos = [];
    Object.keys(e.parameter).forEach(function (k) {
      if (k === 'payload') return;
      campos.push({ id: k, label: k, type: 'text', value: e.parameter[k] });
    });
    return { action: 'submit', meta: { slug: e.parameter.slug || 'sin-slug', tab: e.parameter.tab || 'Respuestas' }, fields: campos };
  }
  return null;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
   2) GUARDADO
   ============================================================ */

function guardar(payload, esParcial) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var meta = payload.meta || {};
  var campos = payload.fields || [];
  var slug = String(meta.slug || 'sin-slug');
  var nombreTab = String(meta.tab || slug || 'Respuestas').substring(0, 95);

  var ajustes = leerAjustes(ss);
  if (esParcial && String(ajustes.guardar_incompletos || 'si').toLowerCase() !== 'si') {
    return { ok: true, ignorado: 'incompletos_desactivados' };
  }

  // ¿el formulario está cerrado?
  var cfg = leerConfigFormulario(ss, slug);
  if (!esParcial) {
    var cerrado = evaluarCierre(ss, slug, cfg, nombreTab);
    if (cerrado) return { ok: false, closed: true, message: cerrado };
  }

  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return { ok: false, error: 'ocupado' }; }

  try {
    var hoja = asegurarHoja(ss, nombreTab, campos);
    var cabeceras = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];

    // columnas nuevas si el formulario cambió
    var faltantes = [];
    campos.forEach(function (c) {
      var et = etiqueta(c);
      if (cabeceras.indexOf(et) < 0) faltantes.push(et);
    });
    if (faltantes.length) {
      var insertarEn = cabeceras.length - FK.COLS_FIN.length + 1;
      hoja.insertColumnsBefore(insertarEn, faltantes.length);
      hoja.getRange(1, insertarEn, hoja.getMaxRows(), faltantes.length).setNumberFormat('@');
      hoja.getRange(1, insertarEn, 1, faltantes.length).setValues([faltantes]).setFontWeight('bold');
      cabeceras = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
    }

    // duplicado por teléfono/email
    var dupInfo = detectarDuplicado(hoja, cabeceras, campos, meta);

    var ahora = new Date();
    var tz = ss.getSpreadsheetTimeZone();
    var valores = {};
    valores['Fecha'] = Utilities.formatDate(ahora, tz, 'yyyy-MM-dd');
    valores['Hora'] = Utilities.formatDate(ahora, tz, 'HH:mm:ss');
    valores['Estado'] = esParcial ? 'Incompleto' : (meta.estado || 'Nuevo');
    valores['Campaña'] = meta.campania || '';
    valores['Fuente'] = meta.fuente || '';
    valores['Medio'] = meta.medio || '';
    valores['Anuncio'] = meta.anuncio || '';
    valores['Dispositivo'] = meta.dispositivo || '';
    valores['Duplicado'] = dupInfo.esDup ? 'Sí (fila ' + dupInfo.fila + ')' : '';
    valores['Segundos'] = meta.segundos || '';
    valores['Página'] = meta.pagina || '';
    valores['Referrer'] = meta.referrer || '';
    valores['ID'] = meta.rid || '';
    campos.forEach(function (c) { valores[etiqueta(c)] = c.value || ''; });

    var fila = cabeceras.map(function (h) { return sanear(valores[h] !== undefined ? valores[h] : ''); });

    // Si ya existe una fila incompleta del mismo lead, se completa en vez de duplicar.
    // Siempre se fija el formato a texto ANTES de escribir, para que nada se evalúe
    // como fórmula (teléfonos con "+", o un "=" escrito por el lead).
    var destino = (!esParcial && dupInfo.filaParcial) ? dupInfo.filaParcial : hoja.getLastRow() + 1;
    var rango = hoja.getRange(destino, 1, 1, fila.length);
    rango.setNumberFormat('@');
    rango.setValues([fila]);
    if (!dupInfo.filaParcial || esParcial) {
      if (dupInfo.esDup) rango.setBackground('#fff4e5');
      if (esParcial) rango.setFontColor('#8a8f99');
    } else {
      rango.setFontColor(null).setBackground(null);
    }

    if (!esParcial && !dupInfo.esDup) notificar(ss, ajustes, cfg, slug, meta, campos);

    return { ok: true, duplicado: dupInfo.esDup, fila: destino };

  } finally {
    try { lock.releaseLock(); } catch (e) { }
  }
}

/**
 * Neutraliza la inyección de fórmulas.
 * setValues() trata cualquier texto que empiece con "=" como fórmula, sin importar
 * el formato de la celda. Un lead podría escribir =IMPORTXML(...) y, al abrir tú
 * la hoja, esa fórmula se ejecutaría con tus permisos y podría filtrar datos.
 * El apóstrofo inicial es la marca de "esto es texto": no se ve en la celda y
 * getValues() lo devuelve sin él, así que el dato llega intacto.
 */
function sanear(v) {
  if (typeof v !== 'string' || !v) return v;
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function etiqueta(c) {
  return String(c.label || c.id || 'Campo').substring(0, 90);
}

function asegurarHoja(ss, nombre, campos) {
  var hoja = ss.getSheetByName(nombre);
  if (hoja) return hoja;

  hoja = ss.insertSheet(nombre);
  var cab = FK.COLS_BASE
    .concat(campos.map(etiqueta))
    .concat(FK.COLS_FIN);
  hoja.getRange(1, 1, 1, cab.length).setValues([cab])
    .setFontWeight('bold').setBackground('#0b5fff').setFontColor('#ffffff');
  hoja.setFrozenRows(1);
  hoja.getRange(1, 1, 1, cab.length).setVerticalAlignment('middle');
  for (var i = 1; i <= cab.length; i++) hoja.setColumnWidth(i, 130);
  // Todo como texto: si no, un teléfono "+51 9..." se lee como fórmula y sale #ERROR!,
  // y un valor que empiece con "=" se ejecutaría como fórmula al abrir la hoja.
  hoja.getRange(1, 1, hoja.getMaxRows(), hoja.getMaxColumns()).setNumberFormat('@');
  return hoja;
}

/** Busca si ese teléfono/email ya respondió. Devuelve también una fila incompleta a completar. */
function detectarDuplicado(hoja, cabeceras, campos, meta) {
  var out = { esDup: false, fila: 0, filaParcial: 0 };
  var claveId = meta.dedupe || '';
  var clave = null;

  campos.forEach(function (c) {
    if (clave) return;
    if (claveId ? c.id === claveId : (c.type === 'phone' || c.type === 'email')) clave = c;
  });
  if (!clave || !clave.value) return out;

  var col = cabeceras.indexOf(etiqueta(clave)) + 1;
  var colEstado = cabeceras.indexOf('Estado') + 1;
  if (col < 1) return out;

  var n = hoja.getLastRow() - 1;
  if (n < 1) return out;

  var vals = hoja.getRange(2, col, n, 1).getValues();
  var estados = colEstado > 0 ? hoja.getRange(2, colEstado, n, 1).getValues() : null;
  var buscado = normalizar(clave.value, clave.type);

  for (var i = n - 1; i >= 0; i--) {
    if (normalizar(vals[i][0], clave.type) === buscado) {
      var fila = i + 2;
      var est = estados ? String(estados[i][0]) : '';
      if (est === 'Incompleto' && !out.filaParcial) { out.filaParcial = fila; continue; }
      out.esDup = true; out.fila = fila;
      break;
    }
  }
  return out;
}

function normalizar(v, tipo) {
  var s = String(v || '').trim().toLowerCase();
  if (tipo === 'phone') { s = s.replace(/\D+/g, ''); return s.slice(-9); } // últimos 9 dígitos
  return s;
}

/* ============================================================
   3) CIERRE POR FECHA O CUPO
   ============================================================ */

function evaluarCierre(ss, slug, cfg, nombreTab) {
  if (cfg.activo && String(cfg.activo).toLowerCase() === 'no') {
    return cfg.mensaje_cierre || 'Este formulario está cerrado por ahora.';
  }
  if (cfg.cierra_el) {
    var d = cfg.cierra_el instanceof Date ? cfg.cierra_el : new Date(cfg.cierra_el);
    if (!isNaN(d) && d.getTime() < Date.now()) {
      return cfg.mensaje_cierre || 'La fecha límite para responder ya pasó.';
    }
  }
  if (cfg.max_respuestas) {
    var max = Number(cfg.max_respuestas);
    if (max > 0 && contarRespuestas(ss, nombreTab) >= max) {
      return cfg.mensaje_cierre || 'Se agotaron los cupos disponibles.';
    }
  }
  return null;
}

function contarRespuestas(ss, nombreTab) {
  var hoja = ss.getSheetByName(nombreTab);
  if (!hoja) return 0;
  var n = hoja.getLastRow() - 1;
  if (n < 1) return 0;
  var cab = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  var cEst = cab.indexOf('Estado') + 1;
  if (cEst < 1) return n;
  var est = hoja.getRange(2, cEst, n, 1).getValues();
  var c = 0;
  for (var i = 0; i < est.length; i++) if (String(est[i][0]) !== 'Incompleto') c++;
  return c;
}

function estadoFormulario(slug) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var cfg = leerConfigFormulario(ss, slug);
    var tab = cfg.pestana || slug;
    var msg = evaluarCierre(ss, slug, cfg, tab);
    return {
      ok: true, slug: slug, closed: !!msg, message: msg || '',
      respuestas: contarRespuestas(ss, tab),
      max: cfg.max_respuestas ? Number(cfg.max_respuestas) : null
    };
  } catch (e) {
    return { ok: false, closed: false, error: String(e) };
  }
}

/* ============================================================
   4) AVISOS (email / WhatsApp)
   ============================================================ */

function notificar(ss, ajustes, cfg, slug, meta, campos) {
  if (cfg.notificar && String(cfg.notificar).toLowerCase() === 'no') return;

  var titulo = meta.form || slug;
  var lineas = campos
    .filter(function (c) { return c.value; })
    .map(function (c) { return '• ' + etiqueta(c) + ': ' + c.value; });

  var cuerpo = 'Nuevo lead en: ' + titulo + '\n'
    + (meta.campania ? 'Campaña: ' + meta.campania + '\n' : '')
    + (meta.dispositivo ? 'Dispositivo: ' + meta.dispositivo + '\n' : '')
    + '\n' + lineas.join('\n')
    + '\n\nSheet: ' + ss.getUrl();

  // --- email ---
  var mails = String(ajustes.notificar_email || '').trim();
  if (mails) {
    try {
      MailApp.sendEmail({
        to: mails,
        subject: '🔔 Nuevo lead — ' + titulo,
        body: cuerpo
      });
    } catch (e) { registrarError(e, 'email'); }
  }

  // --- WhatsApp ---
  var modo = String(ajustes.whatsapp_modo || 'off').toLowerCase();
  if (modo === 'off' || !modo) return;

  try {
    if (modo === 'callmebot') {
      // Grupo o número personal vía CallMeBot (servicio externo, no oficial de WhatsApp).
      var tel = String(ajustes.callmebot_phone || '').replace(/\D+/g, '');
      var api = String(ajustes.callmebot_apikey || '');
      if (!tel || !api) return;
      UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + tel
        + '&apikey=' + encodeURIComponent(api)
        + '&text=' + encodeURIComponent(cuerpo), { muteHttpExceptions: true });

    } else if (modo === 'cloudapi') {
      // WhatsApp Business Cloud API (Meta). OJO: la API oficial NO puede
      // escribir en grupos; solo a números individuales, y fuera de la
      // ventana de 24 h hace falta una plantilla aprobada.
      var token = String(ajustes.cloudapi_token || '');
      var phoneId = String(ajustes.cloudapi_phone_id || '');
      var destinos = String(ajustes.cloudapi_destinos || '').split(/[,;\s]+/).filter(String);
      var plantilla = String(ajustes.cloudapi_plantilla || '').trim();
      if (!token || !phoneId || !destinos.length) return;

      destinos.forEach(function (to) {
        var body = plantilla
          ? { messaging_product: 'whatsapp', to: to, type: 'template', template: { name: plantilla, language: { code: String(ajustes.cloudapi_idioma || 'es') }, components: [{ type: 'body', parameters: [{ type: 'text', text: titulo }, { type: 'text', text: (lineas[0] || '').replace(/^•\s*/, '') }] }] } }
          : { messaging_product: 'whatsapp', to: to, type: 'text', text: { body: cuerpo } };
        UrlFetchApp.fetch('https://graph.facebook.com/v21.0/' + phoneId + '/messages', {
          method: 'post', contentType: 'application/json',
          headers: { Authorization: 'Bearer ' + token },
          payload: JSON.stringify(body), muteHttpExceptions: true
        });
      });

    } else if (modo === 'webhook') {
      // Make / Zapier / n8n / Whapi: ellos se encargan de publicar en el grupo.
      var hook = String(ajustes.webhook_url || '');
      if (!hook) return;
      var datos = { formulario: titulo, slug: slug, campania: meta.campania || '', texto: cuerpo, campos: {} };
      campos.forEach(function (c) { datos.campos[etiqueta(c)] = c.value || ''; });
      UrlFetchApp.fetch(hook, {
        method: 'post', contentType: 'application/json',
        payload: JSON.stringify(datos), muteHttpExceptions: true
      });
    }
  } catch (e) { registrarError(e, 'whatsapp:' + modo); }
}

/* ============================================================
   5) AJUSTES Y CONFIG (se editan desde el propio Sheet)
   ============================================================ */

function leerAjustes(ss) {
  var hoja = ss.getSheetByName(FK.TAB_AJUSTES);
  var o = {};
  if (!hoja || hoja.getLastRow() < 2) return o;
  hoja.getRange(2, 1, hoja.getLastRow() - 1, 2).getValues().forEach(function (r) {
    var k = String(r[0] || '').trim();
    if (k) o[k] = r[1];
  });
  return o;
}

function leerConfigFormulario(ss, slug) {
  var hoja = ss.getSheetByName(FK.TAB_CONFIG);
  if (!hoja || hoja.getLastRow() < 2) return {};
  var datos = hoja.getRange(1, 1, hoja.getLastRow(), hoja.getLastColumn()).getValues();
  var cab = datos[0].map(function (c) { return String(c).trim().toLowerCase(); });
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).trim() === slug) {
      var o = {};
      cab.forEach(function (k, j) { if (k) o[k] = datos[i][j]; });
      return o;
    }
  }
  return {};
}

function registrarError(err, donde) {
  try {
    console.error('[FK Forms] ' + donde + ': ' + err);
  } catch (e) { }
}

/* ============================================================
   6) INSTALADOR — ejecuta esta función una vez
   ============================================================ */

function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // --- Ajustes ---
  var a = ss.getSheetByName(FK.TAB_AJUSTES) || ss.insertSheet(FK.TAB_AJUSTES);
  if (a.getLastRow() < 2) {
    var filas = [
      ['Clave', 'Valor', 'Para qué sirve'],
      ['notificar_email', '', 'Correos que reciben cada lead, separados por coma. Vacío = sin email.'],
      ['guardar_incompletos', 'si', '"si" guarda también a quien escribió y no envió.'],
      ['whatsapp_modo', 'off', 'off | callmebot | cloudapi | webhook'],
      ['callmebot_phone', '', 'CallMeBot: número (o número del grupo) en formato internacional.'],
      ['callmebot_apikey', '', 'CallMeBot: API key que te da el bot.'],
      ['cloudapi_token', '', 'Meta Cloud API: token permanente.'],
      ['cloudapi_phone_id', '', 'Meta Cloud API: Phone Number ID.'],
      ['cloudapi_destinos', '', 'Meta Cloud API: números de los vendedores, separados por coma.'],
      ['cloudapi_plantilla', '', 'Meta Cloud API: nombre de la plantilla aprobada (recomendado).'],
      ['cloudapi_idioma', 'es', 'Idioma de la plantilla.'],
      ['webhook_url', '', 'Webhook de Make/Zapier/n8n/Whapi para publicar en el grupo.']
    ];
    a.clear();
    a.getRange(1, 1, filas.length, 3).setValues(filas);
    a.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#0b5fff').setFontColor('#fff');
    a.setColumnWidth(1, 190); a.setColumnWidth(2, 260); a.setColumnWidth(3, 460);
    a.setFrozenRows(1);
  }

  // --- Config por formulario ---
  var c = ss.getSheetByName(FK.TAB_CONFIG) || ss.insertSheet(FK.TAB_CONFIG);
  if (c.getLastRow() < 1) {
    var cab = ['slug', 'pestana', 'activo', 'cierra_el', 'max_respuestas', 'notificar', 'mensaje_cierre'];
    c.getRange(1, 1, 1, cab.length).setValues([cab])
      .setFontWeight('bold').setBackground('#0b5fff').setFontColor('#fff');
    c.getRange(2, 1, 1, cab.length).setValues([['promo-diciembre', 'promo-diciembre', 'si', '', '', 'si', '']]);
    c.setFrozenRows(1);
    for (var i = 1; i <= cab.length; i++) c.setColumnWidth(i, 150);
    c.setColumnWidth(7, 320);
  }

  // --- Resumen ---
  // Las fórmulas buscan cada columna por su nombre (MATCH), así siguen
  // funcionando aunque el formulario tenga más o menos campos.
  var r = ss.getSheetByName(FK.TAB_RESUMEN) || ss.insertSheet(FK.TAB_RESUMEN);
  r.clear();
  var COL = function (nombre) {
    return 'INDEX(INDIRECT("\'"&$B$3&"\'!A2:Z"),0,MATCH("' + nombre + '",INDIRECT("\'"&$B$3&"\'!A1:Z1"),0))';
  };
  var EST = COL('Estado'), DUP = COL('Duplicado'), FEC = COL('Fecha');
  // TEXT() usa códigos traducidos ("aaaa" en español), así que la fecha de hoy
  // se arma a mano para que funcione en cualquier idioma.
  var ymd = function (dia) {
    return '(YEAR(' + dia + ')&"-"&RIGHT("0"&MONTH(' + dia + '),2)&"-"&RIGHT("0"&DAY(' + dia + '),2))';
  };
  var HOY = ymd('TODAY()'), HACE7 = ymd('TODAY()-6');

  r.getRange('A1').setValue('RESUMEN FK FORMS').setFontSize(15).setFontWeight('bold');
  r.getRange('A3').setValue('Pestaña a analizar:').setFontWeight('bold');
  r.getRange('B3').setValue('promo-diciembre');
  r.getRange('B3').setBackground('#fff4e5').setBorder(true, true, true, true, false, false);
  r.getRange('A5:B5').setValues([['Métrica', 'Valor']])
    .setFontWeight('bold').setBackground('#0b5fff').setFontColor('#fff');

  var filas = [
    ['Respuestas completas', '=IFERROR(COUNTIFS(' + EST + ',"<>Incompleto",' + EST + ',"<>"),0)'],
    ['Abandonos (incompletos)', '=IFERROR(COUNTIF(' + EST + ',"Incompleto"),0)'],
    ['Duplicados', '=IFERROR(COUNTIF(' + DUP + ',"Sí*"),0)'],
    ['Respuestas de hoy', '=IFERROR(SUMPRODUCT(--(' + FEC + '=' + HOY + ')),0)'],
    ['Respuestas últimos 7 días', '=IFERROR(SUMPRODUCT(--(' + FEC + '<>""),--(' + FEC + '>=' + HACE7 + ')),0)'],
    ['Tasa de finalización', '=IFERROR(B6/(B6+B7),0)']
  ];
  r.getRange(6, 1, filas.length, 2).setValues(filas);
  r.getRange('B11').setNumberFormat('0.0%');

  r.getRange('A13').setValue('Respuestas por campaña').setFontWeight('bold');
  r.getRange('A14').setFormula(
    '=IFERROR(QUERY(INDIRECT("\'"&$B$3&"\'!A:Z"),' +
    '"select D, count(D) where D is not null and D <> \'\' group by D order by count(D) desc ' +
    'label D \'Campaña\', count(D) \'Respuestas\'",1),"Aún no hay datos")'
  );
  r.setColumnWidth(1, 250); r.setColumnWidth(2, 150);

  // La hoja vacía que crea Google por defecto solo estorba
  ['Hoja 1', 'Hoja1', 'Sheet1', 'Hoja de cálculo'].forEach(function (n) {
    var h = ss.getSheetByName(n);
    if (h && h.getLastRow() === 0 && ss.getSheets().length > 1) {
      try { ss.deleteSheet(h); } catch (e) { }
    }
  });

  ss.setActiveSheet(a);
  var aviso = 'FK Forms instalado ✅\n\n' +
    'Siguiente paso:\n' +
    '1) Implementar → Nueva implementación → Aplicación web\n' +
    '   · Ejecutar como: Yo\n' +
    '   · Acceso: Cualquier usuario\n' +
    '2) Copia la URL /exec y pégala en config.js del repo (appsScriptUrl).\n' +
    '3) Llena la pestaña Ajustes.';
  Logger.log(aviso);
  try { SpreadsheetApp.getUi().alert(aviso); } catch (e) { /* sin interfaz: queda en el registro */ }
}

/** Prueba rápida: inserta un lead de ejemplo sin tocar el navegador. */
function probar() {
  var res = guardar({
    meta: {
      rid: 'test' + Date.now(), slug: 'promo-diciembre', form: 'Promo Diciembre (prueba)',
      tab: 'promo-diciembre', campania: 'grupo-prueba', fuente: 'whatsapp',
      dispositivo: 'movil', estado: 'Nuevo', dedupe: 'telefono', segundos: 12
    },
    fields: [
      { id: 'nombre', label: 'Nombre completo', type: 'text', value: 'Lead de Prueba' },
      { id: 'telefono', label: 'WhatsApp', type: 'phone', value: '+51 987654321' },
      { id: 'interes', label: '¿Qué te interesa?', type: 'radio', value: 'Precios al por mayor' }
    ]
  }, false);
  Logger.log(JSON.stringify(res));
}
