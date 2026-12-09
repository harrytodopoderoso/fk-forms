/* ============================================================
   FK Forms — motor de render y envío
   Carga: config.js  →  assets/fkforms.js
   Usa:   <script type="application/json" id="fk-form"> {...} </script>
   ============================================================ */
(function (global) {
  "use strict";

  var CFG = global.FK_CONFIG || {};

  /* ---------- utilidades ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function uid() {
    return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  function qs() {
    var o = {}, s = global.location.search.replace(/^\?/, "");
    if (!s) return o;
    s.split("&").forEach(function (p) {
      var i = p.indexOf("="); if (i < 0) { o[decodeURIComponent(p)] = ""; return; }
      o[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1).replace(/\+/g, " "));
    });
    return o;
  }
  function device() {
    var ua = navigator.userAgent;
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "tablet";
    if (/Mobi|Android|iPhone|iPod/i.test(ua)) return "movil";
    return "escritorio";
  }
  function tpl(str, vals) {
    return String(str || "").replace(/\{\{\s*([\w.-]+)\s*\}\}/g, function (_, k) {
      return vals[k] !== undefined && vals[k] !== null ? vals[k] : "";
    });
  }
  function digits(s) { return String(s || "").replace(/\D+/g, ""); }

  /* ---------- iconos ---------- */
  var ICO = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor" width="19" height="19"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.46 1.32 4.96L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.41a8.2 8.2 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.12.82.83-3.04-.19-.31a8.2 8.2 0 0 1-1.26-4.37c0-4.54 3.7-8.24 8.25-8.24M8.53 7.33c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.43 1.03 2.6c.12.16 1.75 2.8 4.23 3.81 2.06.84 2.48.67 2.93.63.44-.04 1.43-.59 1.63-1.15.2-.57.2-1.05.14-1.15-.06-.1-.22-.16-.46-.28-.25-.12-1.43-.7-1.65-.78-.22-.08-.38-.12-.54.12-.16.25-.62.79-.76.95-.14.17-.28.19-.52.07-.25-.13-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.24-.02-.38.11-.5.11-.11.28-.3.42-.45.14-.16.19-.27.28-.44.1-.17.05-.32-.02-.44-.07-.12-.52-1.3-.72-1.77-.19-.46-.38-.4-.53-.4z"/></svg>'
  };

  /* ---------- rutas: los formularios viven en /forms/<slug>/, los assets en /assets/ ---------- */
  function baseDir() {
    var s = document.querySelector('script[src*="fkforms.js"]');
    var src = s ? s.getAttribute("src") : "assets/fkforms.js";
    return src.replace(/assets\/fkforms\.js.*$/, "");
  }
  function asset(p) {
    if (!p) return p;
    if (/^(https?:)?\/\//.test(p) || p.charAt(0) === "/" || /^\.\.?\//.test(p)) return p;
    return baseDir() + p;
  }

  /* ---------- aplicar marca ---------- */
  function applyBrand() {
    var b = CFG.brand || {}, r = document.documentElement.style;
    if (b.primary) r.setProperty("--fk-primary", b.primary);
    if (b.primaryDark) r.setProperty("--fk-primary-dark", b.primaryDark);
    if (b.gold) r.setProperty("--fk-gold", b.gold);
    if (b.bar) r.setProperty("--fk-bar", b.bar);
    if (b.radius) r.setProperty("--fk-radius", b.radius);
  }

  /* ============================================================
     CAMPOS
     ============================================================ */
  var TYPES = {
    text: { label: "Texto corto", input: "text" },
    textarea: { label: "Texto largo" },
    email: { label: "Email", input: "email", mode: "email" },
    phone: { label: "WhatsApp / Teléfono", input: "tel", mode: "tel" },
    number: { label: "Número", input: "number", mode: "numeric" },
    select: { label: "Lista desplegable", opts: true },
    radio: { label: "Opción única", opts: true },
    checkbox: { label: "Opción múltiple", opts: true },
    date: { label: "Fecha", input: "date" },
    consent: { label: "Casilla de consentimiento" }
  };

  function buildField(f, prefill) {
    var wrap = el("div", { class: "fk-field", "data-fid": f.id });
    var name = "f_" + f.id;
    var pv = prefill[f.id] !== undefined ? prefill[f.id] : (f.value || "");

    if (f.type === "consent") {
      var cid = name + "_c";
      var box = el("input", { type: "checkbox", id: cid, name: name });
      if (pv === "1" || pv === "true") box.checked = true;
      wrap.appendChild(el("div", { class: "fk-consent" }, [
        box, el("label", { for: cid, html: f.label || "Acepto" })
      ]));
      wrap.appendChild(el("div", { class: "fk-error", text: "Debes marcar esta casilla." }));
      wrap._get = function () { return box.checked ? "Sí" : ""; };
      wrap._focus = function () { box.focus(); };
      return wrap;
    }

    wrap.appendChild(el("label", { class: "fk-label", for: name, html: (f.label || f.id) + (f.required ? '<span class="fk-req">*</span>' : "") }));
    if (f.help) wrap.appendChild(el("span", { class: "fk-help", text: f.help }));

    var t = TYPES[f.type] ? f.type : "text";

    if (t === "textarea") {
      var ta = el("textarea", { class: "fk-textarea", id: name, name: name, placeholder: f.placeholder || "", maxlength: f.maxlength || 1000 });
      ta.value = pv;
      wrap.appendChild(ta);
      wrap._get = function () { return ta.value.trim(); };
      wrap._focus = function () { ta.focus(); };

    } else if (t === "select") {
      var sel = el("select", { class: "fk-select", id: name, name: name });
      sel.appendChild(el("option", { value: "", text: f.placeholder || "Selecciona…" }));
      (f.options || []).forEach(function (o) {
        var op = el("option", { value: o, text: o });
        if (o === pv) op.selected = true;
        sel.appendChild(op);
      });
      wrap.appendChild(sel);
      wrap._get = function () { return sel.value; };
      wrap._focus = function () { sel.focus(); };

    } else if (t === "radio" || t === "checkbox") {
      var multi = t === "checkbox";
      var box2 = el("div", { class: "fk-options" });
      var inputs = [];
      (f.options || []).forEach(function (o, i) {
        var iid = name + "_" + i;
        var inp = el("input", { type: multi ? "checkbox" : "radio", name: name, id: iid, value: o });
        if (multi ? String(pv).split("|").indexOf(o) >= 0 : pv === o) inp.checked = true;
        var lab = el("label", { class: "fk-opt" + (inp.checked ? " is-on" : "") }, [inp, el("span", { text: o })]);
        inp.addEventListener("change", function () {
          if (!multi) Array.prototype.forEach.call(box2.children, function (c) { c.classList.remove("is-on"); });
          lab.classList.toggle("is-on", inp.checked);
        });
        inputs.push(inp); box2.appendChild(lab);
      });
      wrap.appendChild(box2);
      wrap._get = function () {
        var v = inputs.filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
        return multi ? v.join(", ") : (v[0] || "");
      };
      wrap._focus = function () { if (inputs[0]) inputs[0].focus(); };

    } else if (t === "phone") {
      var cc = f.countryCode || "+51";
      var inp2 = el("input", { class: "fk-input", id: name, name: name, type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: f.placeholder || "987 654 321" });
      inp2.value = pv;
      wrap.appendChild(el("div", { class: "fk-phone" }, [el("div", { class: "fk-cc", text: cc }), inp2]));
      wrap._get = function () { var d = digits(inp2.value); return d ? cc + " " + d : ""; };
      wrap._raw = function () { return digits(inp2.value); };
      wrap._focus = function () { inp2.focus(); };

    } else {
      var spec = TYPES[t];
      var inp3 = el("input", {
        class: "fk-input", id: name, name: name, type: spec.input || "text",
        inputmode: spec.mode || null, placeholder: f.placeholder || "",
        autocomplete: t === "email" ? "email" : (f.autocomplete || null),
        min: f.min !== undefined && f.min !== "" ? f.min : null,
        max: f.max !== undefined && f.max !== "" ? f.max : null,
        maxlength: f.maxlength || null
      });
      inp3.value = pv;
      wrap.appendChild(inp3);
      wrap._get = function () { return inp3.value.trim(); };
      wrap._focus = function () { inp3.focus(); };
    }

    wrap.appendChild(el("div", { class: "fk-error", text: "" }));
    return wrap;
  }

  function validate(wrap, f) {
    var v = wrap._get(), msg = "";
    if (f.required && !v) {
      msg = f.type === "consent" ? "Debes marcar esta casilla." :
        (f.type === "select" || f.type === "radio" || f.type === "checkbox") ? "Elige una opción." : "Este dato es obligatorio.";
    } else if (v && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      msg = "Revisa el correo (ejemplo: nombre@empresa.com).";
    } else if (v && f.type === "phone") {
      var d = wrap._raw ? wrap._raw() : digits(v);
      if (d.length < (f.minDigits || 8)) msg = "Escribe tu número completo.";
    } else if (v && f.type === "number") {
      var n = Number(v);
      if (isNaN(n)) msg = "Escribe solo números.";
      else if (f.min !== undefined && f.min !== "" && n < Number(f.min)) msg = "El mínimo es " + f.min + ".";
      else if (f.max !== undefined && f.max !== "" && n > Number(f.max)) msg = "El máximo es " + f.max + ".";
    }
    wrap.classList.toggle("is-error", !!msg);
    if (msg) $(".fk-error", wrap).textContent = msg;
    return !msg;
  }

  /* ============================================================
     ENVÍO — 3 niveles de respaldo para que ningún lead se pierda
     ============================================================ */
  function post(url, payload) {
    var body = JSON.stringify(payload);
    // 1) fetch normal: Content-Type text/plain evita el preflight que Apps Script no sabe responder
    return fetch(url, {
      method: "POST", redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: body
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text().then(function (t) { try { return JSON.parse(t); } catch (e) { return { ok: true, raw: t }; } });
    }).catch(function () {
      // 2) no-cors: no se puede leer la respuesta, pero el POST sí llega
      return fetch(url, {
        method: "POST", mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: body
      }).then(function () { return { ok: true, blind: true }; });
    }).catch(function () {
      // 3) form + iframe oculto: inmune a CORS, funciona en cualquier navegador
      return new Promise(function (res) {
        var nm = "fkif" + Date.now();
        var ifr = el("iframe", { name: nm, style: "display:none" });
        var frm = el("form", { action: url, method: "POST", target: nm, style: "display:none", enctype: "application/x-www-form-urlencoded" });
        var inp = el("input", { type: "hidden", name: "payload" }); inp.value = body;
        frm.appendChild(inp);
        document.body.appendChild(ifr); document.body.appendChild(frm);
        var done = false, fin = function () { if (done) return; done = true; res({ ok: true, blind: true, via: "iframe" }); };
        ifr.addEventListener("load", fin);
        setTimeout(fin, 4500);
        frm.submit();
      });
    });
  }

  function beacon(url, payload) {
    try {
      if (navigator.sendBeacon) {
        var b = new Blob([JSON.stringify(payload)], { type: "text/plain;charset=utf-8" });
        return navigator.sendBeacon(url, b);
      }
    } catch (e) { }
    return false;
  }

  /* ---------- consultas al backend (JSONP: Apps Script no manda cabeceras CORS en GET) ---------- */
  function jsonp(url, params, cb, ms) {
    if (!url) return cb(null);
    var fn = "fkcb" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
    var q = [];
    for (var k in params) q.push(encodeURIComponent(k) + "=" + encodeURIComponent(params[k]));
    q.push("callback=" + fn);
    var s = el("script", { src: url + (url.indexOf("?") < 0 ? "?" : "&") + q.join("&") });
    var t = setTimeout(function () { clean(); cb(null); }, ms || 6000);
    function clean() { clearTimeout(t); try { delete global[fn]; } catch (e) { global[fn] = undefined; } if (s.parentNode) s.parentNode.removeChild(s); }
    global[fn] = function (d) { clean(); cb(d); };
    s.onerror = function () { clean(); cb(null); };
    document.head.appendChild(s);
  }
  function status(url, slug, cb) { jsonp(url, { action: "status", slug: slug }, cb); }
  function slotsLibres(url, slug, cb) { jsonp(url, { action: "slots", slug: slug }, cb, 12000); }

  /* ---------- link "Agregar a mi calendario" ---------- */
  function googleCalUrl(iso, minutos, titulo, detalle, tz) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
    if (!m) return "";
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var ini = m[1] + m[2] + m[3] + "T" + m[4] + m[5] + "00";
    var tot = Number(m[4]) * 60 + Number(m[5]) + (minutos || 30);
    var fin = m[1] + m[2] + m[3] + "T" + pad(Math.floor(tot / 60) % 24) + pad(tot % 60) + "00";
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent(titulo || "Reunión") +
      "&dates=" + ini + "/" + fin +
      (tz ? "&ctz=" + encodeURIComponent(tz) : "") +
      (detalle ? "&details=" + encodeURIComponent(detalle) : "");
  }

  /* ============================================================
     RENDER
     ============================================================ */
  function render(cfgForm, mount) {
    applyBrand();
    var P = qs();
    var brand = CFG.brand || {};
    var url = CFG.appsScriptUrl || "";
    var rid = uid();
    var t0 = Date.now();
    var sent = false, partialSent = false;
    var fields = (cfgForm.fields || []).filter(function (f) { return f && f.id; });

    // La agenda es opcional: si el formulario no la declara, nada de esto corre.
    var ag = cfgForm.agenda;
    if (ag === true) ag = {};
    if (ag && ag.enabled === false) ag = null;
    var agenda = ag || null;
    var cita = null;          // { iso, texto, dia, hora }
    var agWrap = null;        // nodo del selector
    var agDuracion = (agenda && agenda.duration) || 30;
    var agTz = "";

    var root = el("div", { class: "fk-card" });
    mount.innerHTML = "";
    mount.appendChild(root);

    function meta(extra) {
      var m = {
        v: 1, rid: rid,
        slug: cfgForm.slug || "", form: cfgForm.title || cfgForm.slug || "",
        tab: cfgForm.sheetTab || cfgForm.slug || "Respuestas",
        campania: P.c || P.campaign || P.utm_campaign || "",
        fuente: P.utm_source || P.s || (document.referrer ? "referido" : "directo"),
        medio: P.utm_medium || "",
        anuncio: P.utm_content || P.ad || "",
        referrer: document.referrer || "",
        pagina: location.href,
        dispositivo: device(), ua: navigator.userAgent, idioma: navigator.language || "",
        dedupe: cfgForm.dedupeBy || "",
        slot: cita ? cita.iso : "",
        segundos: Math.round((Date.now() - t0) / 1000)
      };
      for (var k in (extra || {})) m[k] = extra[k];
      return m;
    }
    function collect() {
      var out = fields.map(function (f) {
        var w = $('[data-fid="' + f.id + '"]', root);
        return { id: f.id, label: f.label || f.id, type: f.type, value: w && w._get ? w._get() : "" };
      });
      // Así la cita gana su propia columna en el Sheet sin tocar el resto del esquema.
      if (agenda) out.push({ id: "cita", label: agenda.sheetLabel || "Cita", type: "text", value: cita ? cita.texto : "" });
      return out;
    }
    function values() {
      var o = {}; collect().forEach(function (c) { o[c.id] = c.value; }); return o;
    }

    /* ---------- pantallas ---------- */
    function screenClosed(msg) {
      root.innerHTML = "";
      root.appendChild(el("div", { class: "fk-state" }, [
        el("div", { class: "fk-icon fk-icon--warn", html: ICO.clock }),
        el("h2", { text: "Esta convocatoria ya cerró" }),
        el("p", { text: msg || cfgForm.closedMessage || "Gracias por tu interés. Escríbenos por WhatsApp y te atendemos de todas formas." }),
        waButton({}, "Escribir por WhatsApp")
      ]));
    }

    function waButton(vals, labelOverride) {
      var ty = cfgForm.thankYou || {};
      var w = ty.whatsapp || {};
      if (w.enabled === false) return null;
      var num = digits(w.number || CFG.whatsappNumber || "");
      if (!num) return null;
      var msg = tpl(w.message || "Hola, acabo de llenar el formulario \"{{form}}\".", Object.assign({ form: cfgForm.title || "", campania: P.c || "" }, vals));
      return el("a", {
        class: "fk-btn fk-btn--wa", target: "_blank", rel: "noopener",
        href: "https://wa.me/" + num + "?text=" + encodeURIComponent(msg),
        html: ICO.wa + "<span>" + (labelOverride || w.buttonLabel || "Conversemos ahora") + "</span>"
      });
    }

    function screenThanks(vals, warn, sinCita) {
      var ty = cfgForm.thankYou || {};
      if (ty.redirectUrl) { location.href = ty.redirectUrl; return; }
      root.innerHTML = "";
      var kids = [
        el("div", { class: "fk-icon", html: ICO.check }),
        el("h2", { text: ty.title || "¡Listo, recibimos tus datos!" }),
        el("p", { text: ty.message || "Un asesor de " + (brand.name || "nuestro equipo") + " te contacta en breve." })
      ];

      if (cita && !sinCita) {
        kids.push(el("div", { class: "fk-cita" }, [
          el("span", { class: "fk-cita__ico", html: ICO.clock }),
          el("span", { class: "fk-cita__txt" }, [
            el("strong", { text: cita.texto }),
            el("span", { text: "Reunión de " + agDuracion + " minutos" })
          ])
        ]));
        var gc = googleCalUrl(
          cita.iso, agDuracion,
          (agenda && agenda.eventTitle) || ((cfgForm.title || "Reunión") + (vals.nombre ? " · " + vals.nombre : "")),
          (brand.name || "") + (cfgForm.title ? " — " + cfgForm.title : ""), agTz
        );
        if (gc) kids.push(el("a", {
          class: "fk-btn fk-btn--ghost", href: gc, target: "_blank", rel: "noopener",
          text: "Agregar a mi calendario"
        }));
      }

      var wa = waButton(vals);
      if (wa) kids.push(wa);
      if (warn) kids.push(el("div", { class: "fk-note", text: warn }));
      root.appendChild(el("div", { class: "fk-state" }, kids));
      try { if (global.dataLayer) global.dataLayer.push({ event: "fk_form_submit", form: cfgForm.slug, campania: P.c || "" }); } catch (e) { }
    }

    /* ---------- cierre por fecha ---------- */
    if (cfgForm.closesAt) {
      var dl = new Date(cfgForm.closesAt);
      if (!isNaN(dl) && dl.getTime() < Date.now()) { screenClosed(); return; }
    }

    /* ---------- encabezado ---------- */
    // El logo va en una franja oscura: la marca lleva texto blanco.
    if (brand.logo && cfgForm.showLogo !== false) {
      root.appendChild(el("div", { class: "fk-brandbar" }, [
        el("img", { class: "fk-logo", src: asset(brand.logo), alt: brand.name || "" })
      ]));
    }
    var head = el("div", { class: "fk-head" });
    head.appendChild(el("h1", { class: "fk-title", text: cfgForm.title || "Formulario" }));
    if (cfgForm.subtitle) head.appendChild(el("p", { class: "fk-sub", text: cfgForm.subtitle }));
    root.appendChild(head);

    if (cfgForm.closesAt) {
      var d2 = new Date(cfgForm.closesAt);
      if (!isNaN(d2)) {
        var days = Math.ceil((d2 - Date.now()) / 86400000);
        root.appendChild(el("div", {
          class: "fk-deadline", html: ICO.clock.replace("<svg", '<svg width="16" height="16"') +
            "<span>" + (days <= 1 ? "Último día para responder" : "Cierra en " + days + " días") + "</span>"
        }));
      }
    }

    /* ---------- formulario ---------- */
    var form = el("form", { novalidate: "novalidate", autocomplete: "on" });
    fields.forEach(function (f) {
      var w = buildField(f, P);
      form.appendChild(w);
      w.addEventListener("change", function () { if (w.classList.contains("is-error")) validate(w, f); });
      w.addEventListener("blur", function () { maybePartial(); }, true);
    });

    /* ---------- agenda: elegir día y hora ---------- */
    function pintarAgenda(data) {
      if (!agWrap) return;
      var cuerpo = $(".fk-agenda__body", agWrap);
      cuerpo.innerHTML = "";
      cita = null;

      // Sin horarios no se bloquea el formulario: el lead envía igual y el equipo coordina.
      if (!data || data.ok === false || !data.agenda || !data.dias || !data.dias.length) {
        agWrap.classList.add("is-empty");
        cuerpo.appendChild(el("div", {
          class: "fk-note", text: agenda.emptyMessage ||
            "Ahora mismo no hay horarios publicados. Envía tus datos igual y te escribimos para coordinar la hora."
        }));
        return;
      }

      agWrap.classList.remove("is-empty");
      agDuracion = data.duracion || agDuracion;
      agTz = data.tz || "";

      var filaDias = el("div", { class: "fk-agenda__days" });
      var filaHoras = el("div", { class: "fk-agenda__times" });
      var elegido = el("div", { class: "fk-agenda__pick" });
      var chips = [];

      function mostrarDia(i) {
        chips.forEach(function (c, j) { c.classList.toggle("is-on", j === i); });
        filaHoras.innerHTML = "";
        data.dias[i].horas.forEach(function (h) {
          var b = el("button", { type: "button", class: "fk-slot", text: h.label });
          b.addEventListener("click", function () {
            Array.prototype.forEach.call(filaHoras.children, function (x) { x.classList.remove("is-on"); });
            b.classList.add("is-on");
            cita = {
              iso: data.dias[i].fecha + "T" + h.t,
              texto: data.dias[i].etiqueta + " · " + h.label,
              dia: data.dias[i].etiqueta, hora: h.label
            };
            agWrap.classList.remove("is-error");
            elegido.textContent = "Tu reunión: " + cita.texto;
          });
          filaHoras.appendChild(b);
        });
      }

      data.dias.forEach(function (d, i) {
        var c = el("button", { type: "button", class: "fk-chip", text: d.etiqueta });
        c.addEventListener("click", function () { mostrarDia(i); });
        chips.push(c); filaDias.appendChild(c);
      });

      cuerpo.appendChild(filaDias);
      cuerpo.appendChild(filaHoras);
      cuerpo.appendChild(elegido);
      mostrarDia(0);
    }

    /** Horarios de mentira para la vista previa del builder. */
    function agendaDemo() {
      var dias = [], d = new Date();
      for (var i = 1; dias.length < 4 && i < 12; i++) {
        var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
        var dow = x.getDay();
        if (dow === 0 || dow === 6) continue;
        var nom = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][dow];
        var mes = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"][x.getMonth()];
        var pad = function (n) { return (n < 10 ? "0" : "") + n; };
        dias.push({
          fecha: x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()),
          etiqueta: nom + " " + x.getDate() + " " + mes,
          horas: [{ t: "09:00", label: "9:00 am" }, { t: "09:30", label: "9:30 am" },
                  { t: "10:00", label: "10:00 am" }, { t: "16:00", label: "4:00 pm" }]
        });
      }
      return { ok: true, agenda: true, duracion: agDuracion, dias: dias };
    }

    if (agenda) {
      agWrap = el("div", { class: "fk-field fk-agenda", "data-agenda": "1" });
      agWrap.appendChild(el("label", {
        class: "fk-label",
        html: (agenda.label || "Elige el día y la hora") + (agenda.required === false ? "" : '<span class="fk-req">*</span>')
      }));
      agWrap.appendChild(el("span", { class: "fk-help", text: agenda.help || "Son " + agDuracion + " minutos con un asesor." }));
      agWrap.appendChild(el("div", { class: "fk-agenda__body" }, [
        el("div", { class: "fk-note", text: "Buscando horarios disponibles…" })
      ]));
      agWrap.appendChild(el("div", { class: "fk-error", text: "Elige un horario." }));
      form.appendChild(agWrap);

      if (cfgForm.preview) pintarAgenda(agendaDemo());
      else if (url) slotsLibres(url, cfgForm.slug || "", pintarAgenda);
      else pintarAgenda(null);
    }

    // honeypot
    var hp = el("div", { class: "fk-hp" }, [el("input", { type: "text", name: "fk_extra", tabindex: "-1", autocomplete: "off" })]);
    form.appendChild(hp);

    var btn = el("button", { class: "fk-btn", type: "submit" }, [
      el("span", { class: "fk-spin" }), el("span", { text: cfgForm.submitLabel || "Enviar mis datos" })
    ]);
    form.appendChild(btn);
    root.appendChild(form);
    root.appendChild(el("div", { class: "fk-foot", text: cfgForm.legal || CFG.legal || "" }));

    /* ---------- captura de abandono ---------- */
    function maybePartial() {
      if (cfgForm.preview || !CFG.capturePartials || sent || partialSent || !url) return;
      var v = values(), has = false;
      fields.forEach(function (f) { if ((f.type === "phone" || f.type === "email") && v[f.id]) has = true; });
      if (!has) return;
      partialSent = true;
      beacon(url, { action: "partial", meta: meta({ estado: "Incompleto" }), fields: collect() });
    }
    global.addEventListener("pagehide", function () {
      if (cfgForm.preview || sent || partialSent || !CFG.capturePartials || !url) return;
      var v = values(), has = false;
      fields.forEach(function (f) { if (v[f.id]) has = true; });
      if (has) { partialSent = true; beacon(url, { action: "partial", meta: meta({ estado: "Incompleto" }), fields: collect() }); }
    });

    /* ---------- submit ---------- */
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (sent) return;

      var okAll = true, first = null;
      fields.forEach(function (f) {
        var w = $('[data-fid="' + f.id + '"]', root);
        if (!validate(w, f)) { okAll = false; if (!first) first = w; }
      });
      if (agenda && agenda.required !== false && !cita && agWrap && !agWrap.classList.contains("is-empty")) {
        agWrap.classList.add("is-error");
        okAll = false; if (!first) first = agWrap;
      }
      if (!okAll) {
        if (first) { first.scrollIntoView({ behavior: "smooth", block: "center" }); if (first._focus) first._focus(); }
        return;
      }

      var elapsed = (Date.now() - t0) / 1000;
      var suspect = !!$("input", hp).value || elapsed < (CFG.minSeconds || 3);
      var vals = values();

      sent = true;
      btn.disabled = true; btn.classList.add("is-busy");

      if (cfgForm.preview) { // vista previa del builder: no envía nada
        screenThanks(vals, "Vista previa: así ve el lead la pantalla de agradecimiento. Nada se guardó.");
        return;
      }

      if (!url) { // modo prueba
        console.warn("[FK Forms] appsScriptUrl vacío en config.js — nada se guardó.");
        screenThanks(vals, "Modo prueba: falta pegar la URL del Apps Script en config.js, así que esta respuesta no se guardó.");
        return;
      }

      post(url, { action: "submit", meta: meta({ estado: suspect ? "Revisar" : "Nuevo", sospechoso: suspect }), fields: collect() })
        .then(function (res) {
          if (res && res.ok === false) {
            if (res.closed) { screenClosed(res.message); return; }
            screenThanks(vals, "Recibimos tus datos, pero hubo un aviso al guardarlos. Si no te contactamos hoy, escríbenos por WhatsApp.");
            return;
          }
          if (res && res.cita && res.cita.ok === false) {
            screenThanks(vals, res.cita.motivo === "ocupado"
              ? "Alguien tomó ese horario segundos antes que tú. Guardamos tus datos y te escribimos para darte otra hora."
              : "Guardamos tus datos, pero no pudimos cerrar la hora en el calendario. Te escribimos para confirmarla.", true);
            return;
          }
          screenThanks(vals);
        })
        .catch(function () {
          screenThanks(vals, "Tus datos se enviaron, pero no pudimos confirmar el guardado. Si no te contactamos hoy, escríbenos por WhatsApp.");
        });
    });

    /* ---------- cierre por cupo (no bloquea el render) ---------- */
    if (cfgForm.maxResponses && url && !cfgForm.preview) {
      status(url, cfgForm.slug || "", function (d) {
        if (d && d.closed && !sent) screenClosed(d.message);
      });
    }
  }

  /* ---------- arranque automático ---------- */
  function boot() {
    var tag = document.getElementById("fk-form");
    var mount = document.getElementById("fk-root");
    if (!tag || !mount) return;
    var cfg;
    try { cfg = JSON.parse(tag.textContent); }
    catch (e) {
      mount.innerHTML = '<div class="fk-card"><div class="fk-state"><h2>Formulario mal configurado</h2><p>El JSON de este formulario tiene un error de sintaxis.</p></div></div>';
      console.error("[FK Forms] JSON inválido:", e);
      return;
    }
    if (cfg.title && !document.title) document.title = cfg.title;
    render(cfg, mount);
  }

  global.FKForms = { render: render, boot: boot, TYPES: TYPES, base: baseDir, asset: asset, _qs: qs, _tpl: tpl, _digits: digits };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})(window);
