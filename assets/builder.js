/* ============================================================
   FK Forms — Builder visual
   Arma el formulario, lo previsualiza y genera el archivo listo
   para publicar en GitHub Pages.
   ============================================================ */
(function (global) {
  "use strict";

  var CFG = global.FK_CONFIG || {};
  var LS_DRAFT = "fkforms:draft";
  var LS_REPO = "fkforms:repo";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(t, a, k) {
    var n = document.createElement(t);
    for (var p in (a || {})) {
      if (p === "class") n.className = a[p];
      else if (p === "text") n.textContent = a[p];
      else if (p === "html") n.innerHTML = a[p];
      else if (a[p] !== null && a[p] !== undefined && a[p] !== false) n.setAttribute(p, a[p]);
    }
    (k || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function slugify(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ============================================================
     PLANTILLAS
     ============================================================ */
  var TEMPLATES = {
    lead: {
      nombre: "Captura de lead (3 campos)",
      data: {
        title: "Déjanos tus datos",
        subtitle: "Un asesor te escribe hoy mismo por WhatsApp.",
        submitLabel: "Quiero que me contacten",
        dedupeBy: "telefono",
        fields: [
          { id: "nombre", type: "text", label: "Nombre y apellido", required: true, placeholder: "Ej. María Gonzales" },
          { id: "telefono", type: "phone", label: "WhatsApp", required: true, countryCode: "+51", help: "Ahí te enviamos la información." },
          { id: "interes", type: "radio", label: "¿Qué te interesa?", required: true, options: ["Precios al por mayor", "Catálogo completo", "Ser distribuidor"] }
        ]
      }
    },
    cotizacion: {
      nombre: "Cotización rápida",
      data: {
        title: "Pide tu cotización",
        subtitle: "Responde 4 datos y te enviamos el precio.",
        submitLabel: "Pedir cotización",
        dedupeBy: "telefono",
        fields: [
          { id: "nombre", type: "text", label: "Nombre o razón social", required: true },
          { id: "telefono", type: "phone", label: "WhatsApp", required: true, countryCode: "+51" },
          { id: "producto", type: "select", label: "Producto", required: true, options: ["Producto A", "Producto B", "Producto C"] },
          { id: "cantidad", type: "number", label: "Cantidad aproximada", required: true, min: 1 },
          { id: "comentario", type: "textarea", label: "¿Algo más que debamos saber?", placeholder: "Opcional" }
        ]
      }
    },
    evento: {
      nombre: "Registro a evento / webinar",
      data: {
        title: "Regístrate al evento",
        subtitle: "Cupos limitados. Te enviamos el link por WhatsApp.",
        submitLabel: "Reservar mi cupo",
        dedupeBy: "telefono",
        maxResponses: 100,
        fields: [
          { id: "nombre", type: "text", label: "Nombre completo", required: true },
          { id: "telefono", type: "phone", label: "WhatsApp", required: true, countryCode: "+51" },
          { id: "email", type: "email", label: "Correo", required: false, placeholder: "nombre@empresa.com" },
          { id: "empresa", type: "text", label: "Empresa", required: false }
        ]
      }
    },
    encuesta: {
      nombre: "Encuesta post-venta",
      data: {
        title: "¿Cómo nos fue?",
        subtitle: "30 segundos. Nos ayuda a mejorar.",
        submitLabel: "Enviar respuesta",
        fields: [
          { id: "telefono", type: "phone", label: "Tu WhatsApp", required: true, countryCode: "+51" },
          { id: "nota", type: "radio", label: "¿Qué tan satisfecho quedaste?", required: true, options: ["Muy satisfecho", "Satisfecho", "Regular", "Insatisfecho"] },
          { id: "recomendaria", type: "radio", label: "¿Nos recomendarías?", required: true, options: ["Sí", "No"] },
          { id: "comentario", type: "textarea", label: "¿Qué podríamos mejorar?" }
        ]
      }
    },
    espera: {
      nombre: "Lista de espera",
      data: {
        title: "Únete a la lista de espera",
        subtitle: "Te avisamos primero cuando esté disponible.",
        submitLabel: "Anotarme",
        dedupeBy: "telefono",
        fields: [
          { id: "nombre", type: "text", label: "Nombre", required: true },
          { id: "telefono", type: "phone", label: "WhatsApp", required: true, countryCode: "+51" }
        ]
      }
    },
    vacio: { nombre: "Empezar de cero", data: { title: "Nuevo formulario", subtitle: "", fields: [] } }
  };

  function nuevoForm(tplKey) {
    var base = JSON.parse(JSON.stringify((TEMPLATES[tplKey] || TEMPLATES.lead).data));
    var f = Object.assign({
      slug: "", title: "", subtitle: "", submitLabel: "Enviar mis datos",
      ogTitle: "", ogDescription: "", ogImage: "",
      closesAt: "", maxResponses: "", closedMessage: "", dedupeBy: "",
      showLogo: true,
      agenda: {
        enabled: false,
        label: "Elige el día y la hora",
        help: "",
        duration: 30,
        required: true
      },
      thankYou: {
        title: "¡Listo, recibimos tus datos!",
        message: "Un asesor de " + ((CFG.brand || {}).name || "nuestro equipo") + " te contacta en breve.",
        whatsapp: {
          enabled: true,
          number: CFG.whatsappNumber || "",
          buttonLabel: "Conversemos ahora",
          message: "Hola, soy {{nombre}} y acabo de llenar el formulario \"{{form}}\"."
        }
      },
      fields: []
    }, base);
    if (!f.slug) f.slug = slugify(f.title) || "formulario";
    return f;
  }

  /* ============================================================
     ESTADO
     ============================================================ */
  var F = null;

  function guardarDraft() { try { localStorage.setItem(LS_DRAFT, JSON.stringify(F)); } catch (e) { } }
  function cargarDraft() {
    try { var d = localStorage.getItem(LS_DRAFT); return d ? JSON.parse(d) : null; } catch (e) { return null; }
  }

  /* ============================================================
     EDITOR DE CAMPOS
     ============================================================ */
  var TIPOS = [
    ["text", "Texto corto"], ["phone", "WhatsApp"], ["email", "Email"],
    ["select", "Lista"], ["radio", "Opción única"], ["checkbox", "Opción múltiple"],
    ["number", "Número"], ["date", "Fecha"], ["textarea", "Texto largo"], ["consent", "Consentimiento"]
  ];

  function idUnico(base) {
    var s = slugify(base).replace(/-/g, "_") || "campo";
    var usados = F.fields.map(function (f) { return f.id; });
    if (usados.indexOf(s) < 0) return s;
    var i = 2; while (usados.indexOf(s + i) >= 0) i++;
    return s + i;
  }

  function agregarCampo(tipo) {
    var etiquetas = {
      text: "Nombre completo", phone: "WhatsApp", email: "Correo electrónico",
      select: "Elige una opción", radio: "¿Qué te interesa?", checkbox: "¿Qué productos usas?",
      number: "Cantidad", date: "Fecha preferida", textarea: "Comentario",
      consent: "Acepto que me contacten por WhatsApp"
    };
    var f = { id: "", type: tipo, label: etiquetas[tipo] || "Campo", required: tipo === "phone" || tipo === "text" };
    f.id = idUnico(f.label);
    if (tipo === "phone") f.countryCode = "+51";
    if (tipo === "select" || tipo === "radio" || tipo === "checkbox") f.options = ["Opción 1", "Opción 2"];
    F.fields.push(f);
    pintarCampos(F.fields.length - 1);
    refrescar();
  }

  function pintarCampos(abrirIdx) {
    var cont = $("#bl-fields");
    cont.innerHTML = "";

    F.fields.forEach(function (f, idx) {
      var box = el("div", { class: "bl-fld" + (idx === abrirIdx ? " is-open" : ""), draggable: "true", "data-idx": idx });

      var bar = el("div", { class: "bl-fld__bar" }, [
        el("span", { class: "bl-fld__grip", text: "⋮⋮", title: "Arrastra para reordenar" }),
        el("span", { class: "bl-fld__name", text: (f.label || f.id) + (f.required ? " *" : "") }),
        el("span", { class: "bl-fld__tag", text: (TIPOS.filter(function (t) { return t[0] === f.type; })[0] || ["", f.type])[1] })
      ]);
      var x = el("button", { class: "bl-fld__x", type: "button", title: "Eliminar campo", text: "×" });
      x.addEventListener("click", function (ev) {
        ev.stopPropagation();
        F.fields.splice(idx, 1); pintarCampos(); refrescar();
      });
      bar.appendChild(x);
      bar.addEventListener("click", function () { box.classList.toggle("is-open"); });
      box.appendChild(bar);

      var body = el("div", { class: "bl-fld__body" });

      body.appendChild(campoTexto("Etiqueta (lo que ve el lead)", f.label, function (v) {
        f.label = v;
        $(".bl-fld__name", box).textContent = (f.label || f.id) + (f.required ? " *" : "");
        refrescar();
      }));

      var fila = el("div", { class: "bl-row bl-row--2" });
      var selTipo = el("select", { class: "bl-sel" });
      TIPOS.forEach(function (t) {
        var o = el("option", { value: t[0], text: t[1] }); if (t[0] === f.type) o.selected = true; selTipo.appendChild(o);
      });
      selTipo.addEventListener("change", function () {
        f.type = selTipo.value;
        if ((f.type === "select" || f.type === "radio" || f.type === "checkbox") && !f.options) f.options = ["Opción 1", "Opción 2"];
        if (f.type === "phone" && !f.countryCode) f.countryCode = "+51";
        pintarCampos(idx); refrescar();
      });
      fila.appendChild(el("div", {}, [el("label", { class: "bl-lab", text: "Tipo de campo" }), selTipo]));
      fila.appendChild(el("div", {}, [el("label", { class: "bl-lab", text: "Columna en el Sheet (id)" }),
        (function () {
          var i = el("input", { class: "bl-in", value: f.id, placeholder: "nombre" });
          i.addEventListener("input", function () { f.id = slugify(i.value).replace(/-/g, "_"); refrescar(); });
          return i;
        })()]));
      body.appendChild(fila);

      if (f.type !== "consent") {
        body.appendChild(campoTexto("Texto de ayuda (opcional)", f.help || "", function (v) { f.help = v; refrescar(); }));
      }
      if (["text", "email", "phone", "number", "textarea", "select"].indexOf(f.type) >= 0) {
        body.appendChild(campoTexto("Placeholder (opcional)", f.placeholder || "", function (v) { f.placeholder = v; refrescar(); }));
      }
      if (f.type === "phone") {
        body.appendChild(campoTexto("Prefijo de país", f.countryCode || "+51", function (v) { f.countryCode = v; refrescar(); }));
      }
      if (f.type === "number") {
        var fn = el("div", { class: "bl-row bl-row--2" });
        fn.appendChild(campoTexto("Mínimo", f.min === undefined ? "" : f.min, function (v) { f.min = v; refrescar(); }));
        fn.appendChild(campoTexto("Máximo", f.max === undefined ? "" : f.max, function (v) { f.max = v; refrescar(); }));
        body.appendChild(fn);
      }
      if (f.type === "select" || f.type === "radio" || f.type === "checkbox") {
        var ta = el("textarea", { class: "bl-ta", placeholder: "Una opción por línea" });
        ta.value = (f.options || []).join("\n");
        ta.addEventListener("input", function () {
          f.options = ta.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
          refrescar();
        });
        body.appendChild(el("div", {}, [el("label", { class: "bl-lab", text: "Opciones (una por línea)" }), ta]));
      }

      var chk = el("input", { type: "checkbox" }); chk.checked = !!f.required;
      chk.addEventListener("change", function () {
        f.required = chk.checked;
        $(".bl-fld__name", box).textContent = (f.label || f.id) + (f.required ? " *" : "");
        refrescar();
      });
      body.appendChild(el("label", { class: "bl-chk" }, [chk, el("span", { text: "Obligatorio" })]));

      box.appendChild(body);
      cont.appendChild(box);
    });

    habilitarDrag(cont);
  }

  function campoTexto(label, valor, onChange) {
    var i = el("input", { class: "bl-in", value: valor === undefined || valor === null ? "" : valor });
    i.addEventListener("input", function () { onChange(i.value); });
    return el("div", {}, [el("label", { class: "bl-lab", text: label }), i]);
  }

  function habilitarDrag(cont) {
    var dragged = null;
    $$(".bl-fld", cont).forEach(function (n) {
      n.addEventListener("dragstart", function () { dragged = n; n.classList.add("is-drag"); });
      n.addEventListener("dragend", function () {
        n.classList.remove("is-drag");
        var orden = $$(".bl-fld", cont).map(function (m) { return Number(m.getAttribute("data-idx")); });
        F.fields = orden.map(function (i) { return F.fields[i]; });
        pintarCampos(); refrescar(); dragged = null;
      });
      n.addEventListener("dragover", function (ev) {
        ev.preventDefault();
        if (!dragged || dragged === n) return;
        var r = n.getBoundingClientRect();
        var despues = (ev.clientY - r.top) > r.height / 2;
        cont.insertBefore(dragged, despues ? n.nextSibling : n);
      });
    });
  }

  /* ============================================================
     PREVIEW
     ============================================================ */
  function pintarPreview() {
    var m = $("#bl-preview");
    m.innerHTML = '<div id="fk-root-prev"></div>';
    try {
      var copia = JSON.parse(JSON.stringify(F));
      copia.preview = true;
      global.FKForms.render(copia, $("#fk-root-prev", m));
      $$("form", m).forEach(function (fo) {
        fo.addEventListener("submit", function (ev) { ev.preventDefault(); ev.stopImmediatePropagation(); }, true);
      });
    } catch (e) {
      m.innerHTML = '<div class="bl-warn">No se pudo previsualizar: ' + esc(e.message) + "</div>";
    }
  }

  /* ============================================================
     SALIDA: el archivo HTML del formulario
     ============================================================ */
  function baseUrl() {
    var u = location.href.replace(/\/builder\.html.*$/, "/").replace(/\/[^\/]*$/, "/");
    if (!/\/$/.test(u)) u += "/";
    return u;
  }
  function urlFormulario() {
    return baseUrl() + "forms/" + (F.slug || "formulario") + "/";
  }

  function limpiar(o) {
    var out = JSON.parse(JSON.stringify(o));
    function strip(x) {
      if (Array.isArray(x)) { x.forEach(strip); return; }
      if (x && typeof x === "object") {
        Object.keys(x).forEach(function (k) {
          if (x[k] === "" || x[k] === null || x[k] === undefined) delete x[k];
          else strip(x[k]);
        });
      }
    }
    strip(out);
    // Si la reunión está apagada, el bloque no se escribe: el formulario queda
    // idéntico a los que no tienen agenda.
    if (!F.agenda || !F.agenda.enabled) delete out.agenda;
    else {
      out.agenda = { enabled: true, label: F.agenda.label || "Elige el día y la hora", duration: Number(F.agenda.duration) || 30 };
      if (F.agenda.help) out.agenda.help = F.agenda.help;
      if (F.agenda.required === false) out.agenda.required = false;
    }
    out.slug = F.slug || "formulario";
    out.title = F.title || "Formulario";
    out.fields = F.fields;
    return out;
  }

  function generarHTML() {
    var cfg = limpiar(F);
    var og = {
      title: F.ogTitle || F.title || "Formulario",
      desc: F.ogDescription || F.subtitle || "Responde en 30 segundos.",
      img: F.ogImage || (baseUrl() + "assets/og-default.png"),
      url: urlFormulario()
    };
    return '<!DOCTYPE html>\n' +
      '<html lang="es">\n<head>\n' +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + esc(og.title) + '</title>\n' +
      '<meta name="description" content="' + esc(og.desc) + '">\n' +
      '<meta name="robots" content="noindex">\n' +
      '\n<!-- Vista previa al pegar el link en WhatsApp -->\n' +
      '<meta property="og:type" content="website">\n' +
      '<meta property="og:title" content="' + esc(og.title) + '">\n' +
      '<meta property="og:description" content="' + esc(og.desc) + '">\n' +
      '<meta property="og:image" content="' + esc(og.img) + '">\n' +
      '<meta property="og:url" content="' + esc(og.url) + '">\n' +
      '<meta name="twitter:card" content="summary_large_image">\n' +
      '\n<link rel="stylesheet" href="../../assets/fkforms.css">\n' +
      '</head>\n<body>\n' +
      '<main class="fk-wrap"><div id="fk-root"></div></main>\n\n' +
      '<script type="application/json" id="fk-form">\n' +
      JSON.stringify(cfg, null, 2) + '\n' +
      '<' + '/script>\n\n' +
      '<script src="../../config.js"><' + '/script>\n' +
      '<script src="../../assets/fkforms.js"><' + '/script>\n' +
      '</body>\n</html>\n';
  }

  function repoInfo() {
    var guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(LS_REPO) || "null"); } catch (e) { }
    if (guardado && guardado.owner) return guardado;
    // autodetección en GitHub Pages: owner.github.io/repo/
    var m = /^([\w-]+)\.github\.io$/.exec(location.hostname);
    if (m) {
      var seg = location.pathname.split("/").filter(Boolean);
      return { owner: m[1], repo: seg[0] || (m[1] + ".github.io"), branch: "main" };
    }
    return { owner: "", repo: "", branch: "main" };
  }

  function linkGitHub() {
    var r = repoInfo();
    if (!r.owner || !r.repo) return null;
    var ruta = "forms/" + (F.slug || "formulario") + "/index.html";
    var v = encodeURIComponent(generarHTML());
    var url = "https://github.com/" + r.owner + "/" + r.repo + "/new/" + (r.branch || "main") +
      "?filename=" + encodeURIComponent(ruta) + "&value=" + v;
    return { url: url, ruta: ruta, largo: url.length };
  }

  function descargar() {
    var blob = new Blob([generarHTML()], { type: "text/html;charset=utf-8" });
    var a = el("a", { href: URL.createObjectURL(blob), download: "index.html" });
    document.body.appendChild(a); a.click(); a.remove();
  }

  function copiar(texto, boton) {
    var ok = function () {
      var t = boton.textContent; boton.textContent = "¡Copiado!";
      setTimeout(function () { boton.textContent = t; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(ok, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = el("textarea", { style: "position:fixed;opacity:0" }); ta.value = texto;
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { }
      ta.remove();
    }
  }

  /* ============================================================
     PANEL DE COMPARTIR
     ============================================================ */
  function pintarCompartir() {
    var cont = $("#bl-share");
    cont.innerHTML = "";

    var grupos = ($("#bl-groups").value || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    var base = urlFormulario();

    if (!grupos.length) {
      cont.appendChild(el("p", { class: "bl-muted", text: "Escribe arriba el nombre de cada grupo de WhatsApp (uno por línea) y te genero un link distinto para cada uno, para medir cuál convierte mejor." }));
      cont.appendChild(el("div", { class: "bl-link", text: base }));
      return;
    }

    grupos.forEach(function (g) {
      var c = slugify(g);
      var link = base + "?c=" + encodeURIComponent(c);
      var msg = ($("#bl-msg").value || "").replace(/\{\{link\}\}/g, link).replace(/\{\{grupo\}\}/g, g);
      var fila = el("div", { style: "margin-bottom:14px" });
      fila.appendChild(el("div", { class: "bl-lab", text: g }));
      fila.appendChild(el("div", { class: "bl-link", text: link }));
      var btns = el("div", { style: "display:flex;gap:7px;margin-top:7px;flex-wrap:wrap" });
      var b1 = el("button", { class: "fk-btn fk-btn--ghost fk-btn--sm", type: "button", text: "Copiar link" });
      b1.addEventListener("click", function () { copiar(link, b1); });
      var b2 = el("button", { class: "fk-btn fk-btn--ghost fk-btn--sm", type: "button", text: "Copiar mensaje" });
      b2.addEventListener("click", function () { copiar(msg, b2); });
      var b3 = el("a", { class: "fk-btn fk-btn--wa fk-btn--sm", target: "_blank", rel: "noopener", href: "https://wa.me/?text=" + encodeURIComponent(msg), text: "Abrir WhatsApp" });
      btns.appendChild(b1); btns.appendChild(b2); btns.appendChild(b3);
      fila.appendChild(btns);
      cont.appendChild(fila);
    });
  }

  function pintarPublicar() {
    var cont = $("#bl-publish");
    cont.innerHTML = "";
    var r = repoInfo();

    var fila = el("div", { class: "bl-row bl-row--2", style: "margin-bottom:14px" });
    fila.appendChild(campoTexto("Usuario / organización de GitHub", r.owner, function (v) { r.owner = v.trim(); localStorage.setItem(LS_REPO, JSON.stringify(r)); pintarPublicar(); }));
    fila.appendChild(campoTexto("Nombre del repositorio", r.repo, function (v) { r.repo = v.trim(); localStorage.setItem(LS_REPO, JSON.stringify(r)); pintarPublicar(); }));
    cont.appendChild(fila);

    var lg = linkGitHub();
    cont.appendChild(el("ol", { class: "bl-steps" }, [
      el("li", { html: lg
        ? 'Toca <strong>Publicar en GitHub</strong>. Se abre GitHub con el archivo <code>' + esc(lg.ruta) + '</code> ya escrito.'
        : 'Escribe arriba tu usuario y repositorio de GitHub para activar la publicación con un clic.' }),
      el("li", { html: 'Abajo de la página de GitHub, toca el botón verde <strong>Commit changes</strong>.' }),
      el("li", { html: 'Espera ~1 minuto (GitHub Pages publica solo) y tu formulario queda vivo en <code>' + esc(urlFormulario()) + '</code>' })
    ]));

    var btns = el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:16px" });
    if (lg) {
      btns.appendChild(el("a", { class: "fk-btn fk-btn--sm", href: lg.url, target: "_blank", rel: "noopener", text: "Publicar en GitHub →" }));
    }
    var bd = el("button", { class: "fk-btn fk-btn--ghost fk-btn--sm", type: "button", text: "Descargar index.html" });
    bd.addEventListener("click", descargar);
    var bc = el("button", { class: "fk-btn fk-btn--ghost fk-btn--sm", type: "button", text: "Copiar código" });
    bc.addEventListener("click", function () { copiar(generarHTML(), bc); });
    btns.appendChild(bd); btns.appendChild(bc);
    cont.appendChild(btns);

    if (lg && lg.largo > 7500) {
      cont.appendChild(el("div", { class: "bl-warn", text: "Este formulario es largo y el link de publicación directa puede fallar. Usa “Descargar index.html” y súbelo a la carpeta forms/" + (F.slug || "") + "/ del repo." }));
    }
    if (!CFG.appsScriptUrl) {
      cont.appendChild(el("div", { class: "bl-warn", html: 'Falta conectar el Sheet: pega la URL del Apps Script en <code>config.js</code> (<code>appsScriptUrl</code>). Mientras esté vacía, los formularios no guardan respuestas.' }));
    }
  }

  /* ============================================================
     REFRESCO GENERAL
     ============================================================ */
  function refrescar() {
    if (!F.slug) F.slug = slugify(F.title) || "formulario";
    $("#bl-slug").value = F.slug;
    $("#bl-url").textContent = urlFormulario();

    var av = $("#bl-advice");
    av.innerHTML = "";
    var n = F.fields.length;
    if (n === 0) av.appendChild(el("div", { class: "bl-warn", text: "Agrega al menos un campo." }));
    else if (n > 5) av.appendChild(el("div", { class: "bl-warn", text: "Tienes " + n + " campos. En WhatsApp los formularios de más de 5 campos pierden mucha gente: deja solo lo que de verdad necesitas para la primera llamada." }));
    else av.appendChild(el("div", { class: "bl-ok", text: n + (n === 1 ? " campo" : " campos") + ". Buen largo para WhatsApp." }));

    var tieneTel = F.fields.some(function (f) { return f.type === "phone"; });
    if (!tieneTel) av.appendChild(el("div", { class: "bl-warn", text: "No hay campo de WhatsApp. Sin teléfono no puedes recontactar al lead." }));

    var ids = F.fields.map(function (f) { return f.id; });
    var dup = ids.filter(function (v, i) { return v && ids.indexOf(v) !== i; });
    if (dup.length) av.appendChild(el("div", { class: "bl-warn", text: "Hay ids repetidos (" + dup.join(", ") + "). Cada campo necesita un id distinto o se mezclarán las columnas del Sheet." }));

    pintarPreview();
    pintarCompartir();
    pintarPublicar();
    guardarDraft();
  }

  /* ============================================================
     ARRANQUE
     ============================================================ */
  function bindAjustes() {
    function bind(sel, get, set) {
      var n = $(sel); if (!n) return;
      n.value = get() || "";
      n.addEventListener("input", function () { set(n.value); refrescar(); });
    }
    bind("#bl-title", function () { return F.title; }, function (v) {
      var antes = slugify(F.title);
      F.title = v;
      if (!F.slug || F.slug === antes) F.slug = slugify(v);
    });
    bind("#bl-subtitle", function () { return F.subtitle; }, function (v) { F.subtitle = v; });
    bind("#bl-submit", function () { return F.submitLabel; }, function (v) { F.submitLabel = v; });
    bind("#bl-slug", function () { return F.slug; }, function (v) { F.slug = slugify(v); });

    bind("#bl-ogtitle", function () { return F.ogTitle; }, function (v) { F.ogTitle = v; });
    bind("#bl-ogdesc", function () { return F.ogDescription; }, function (v) { F.ogDescription = v; });
    bind("#bl-ogimg", function () { return F.ogImage; }, function (v) { F.ogImage = v; });

    bind("#bl-closes", function () { return F.closesAt; }, function (v) { F.closesAt = v; });
    bind("#bl-max", function () { return F.maxResponses; }, function (v) { F.maxResponses = v ? Number(v) : ""; });
    bind("#bl-closedmsg", function () { return F.closedMessage; }, function (v) { F.closedMessage = v; });

    bind("#bl-aglabel", function () { return F.agenda.label; }, function (v) { F.agenda.label = v; });
    bind("#bl-aghelp", function () { return F.agenda.help; }, function (v) { F.agenda.help = v; });
    bind("#bl-agdur", function () { return F.agenda.duration; }, function (v) { F.agenda.duration = Number(v) || 30; });

    var agOn = $("#bl-agon");
    var agBox = $("#bl-agbox");
    function pintarAgenda() {
      agOn.checked = !!F.agenda.enabled;
      agBox.style.display = F.agenda.enabled ? "" : "none";
    }
    agOn.addEventListener("change", function () { F.agenda.enabled = agOn.checked; pintarAgenda(); refrescar(); });
    pintarAgenda();

    bind("#bl-tytitle", function () { return F.thankYou.title; }, function (v) { F.thankYou.title = v; });
    bind("#bl-tymsg", function () { return F.thankYou.message; }, function (v) { F.thankYou.message = v; });
    bind("#bl-wanum", function () { return F.thankYou.whatsapp.number; }, function (v) { F.thankYou.whatsapp.number = v; });
    bind("#bl-walabel", function () { return F.thankYou.whatsapp.buttonLabel; }, function (v) { F.thankYou.whatsapp.buttonLabel = v; });
    bind("#bl-wamsg", function () { return F.thankYou.whatsapp.message; }, function (v) { F.thankYou.whatsapp.message = v; });

    var wen = $("#bl-waon");
    wen.checked = F.thankYou.whatsapp.enabled !== false;
    wen.addEventListener("change", function () { F.thankYou.whatsapp.enabled = wen.checked; refrescar(); });

    var dd = $("#bl-dedupe");
    function llenarDedupe() {
      dd.innerHTML = "";
      dd.appendChild(el("option", { value: "", text: "Automático (teléfono o email)" }));
      F.fields.forEach(function (f) {
        var o = el("option", { value: f.id, text: (f.label || f.id) }); if (f.id === F.dedupeBy) o.selected = true;
        dd.appendChild(o);
      });
    }
    llenarDedupe();
    dd.addEventListener("change", function () { F.dedupeBy = dd.value; refrescar(); });
    dd.addEventListener("focus", llenarDedupe);

    $("#bl-groups").addEventListener("input", pintarCompartir);
    $("#bl-msg").addEventListener("input", pintarCompartir);
  }

  function bindTabs() {
    $$(".bl-tab").forEach(function (t) {
      t.addEventListener("click", function () {
        $$(".bl-tab").forEach(function (x) { x.classList.remove("is-on"); });
        $$("[data-pane]").forEach(function (p) { p.style.display = "none"; });
        t.classList.add("is-on");
        var pane = $('[data-pane="' + t.getAttribute("data-tab") + '"]');
        if (pane) pane.style.display = "";
      });
    });
    if ($$(".bl-tab")[0]) $$(".bl-tab")[0].click();
  }

  function cargarEnFormulario(obj) {
    F = Object.assign(nuevoForm("vacio"), obj);
    F.agenda = Object.assign(nuevoForm("vacio").agenda, obj.agenda === true ? { enabled: true } : (obj.agenda || {}));
    if (obj.agenda) F.agenda.enabled = obj.agenda === true || obj.agenda.enabled !== false;
    F.thankYou = Object.assign(nuevoForm("vacio").thankYou, obj.thankYou || {});
    F.thankYou.whatsapp = Object.assign(nuevoForm("vacio").thankYou.whatsapp, (obj.thankYou || {}).whatsapp || {});
    $("#bl-title").value = F.title || "";
    $("#bl-subtitle").value = F.subtitle || "";
    $("#bl-submit").value = F.submitLabel || "";
    $("#bl-closes").value = F.closesAt || "";
    $("#bl-max").value = F.maxResponses || "";
    $("#bl-closedmsg").value = F.closedMessage || "";
    $("#bl-ogtitle").value = F.ogTitle || "";
    $("#bl-ogdesc").value = F.ogDescription || "";
    $("#bl-ogimg").value = F.ogImage || "";
    $("#bl-agon").checked = !!F.agenda.enabled;
    $("#bl-agbox").style.display = F.agenda.enabled ? "" : "none";
    $("#bl-aglabel").value = F.agenda.label || "";
    $("#bl-aghelp").value = F.agenda.help || "";
    $("#bl-agdur").value = F.agenda.duration || 30;
    $("#bl-tytitle").value = F.thankYou.title || "";
    $("#bl-tymsg").value = F.thankYou.message || "";
    $("#bl-wanum").value = F.thankYou.whatsapp.number || "";
    $("#bl-walabel").value = F.thankYou.whatsapp.buttonLabel || "";
    $("#bl-wamsg").value = F.thankYou.whatsapp.message || "";
    $("#bl-waon").checked = F.thankYou.whatsapp.enabled !== false;
    pintarCampos(); refrescar();
  }

  function init() {
    // selector de plantillas
    var sel = $("#bl-tpl");
    Object.keys(TEMPLATES).forEach(function (k) {
      sel.appendChild(el("option", { value: k, text: TEMPLATES[k].nombre }));
    });
    $("#bl-tpl-go").addEventListener("click", function () {
      if (F && F.fields.length && !confirm("Esto reemplaza el formulario actual. ¿Continuar?")) return;
      cargarEnFormulario(nuevoForm(sel.value));
    });

    // importar JSON de un formulario existente
    $("#bl-import-go").addEventListener("click", function () {
      var txt = $("#bl-import").value.trim();
      if (!txt) return;
      try {
        var m = /<script type="application\/json" id="fk-form">([\s\S]*?)<\/script>/.exec(txt);
        var obj = JSON.parse(m ? m[1] : txt);
        cargarEnFormulario(obj);
        $("#bl-import").value = "";
      } catch (e) { alert("No pude leer eso. Pega el JSON del formulario o el contenido completo de su index.html."); }
    });

    $$("[data-add]").forEach(function (b) {
      b.addEventListener("click", function () { agregarCampo(b.getAttribute("data-add")); });
    });

    bindTabs();

    var draft = cargarDraft();
    F = draft && draft.fields ? draft : nuevoForm("lead");
    bindAjustes();
    cargarEnFormulario(F);

    $("#bl-reset").addEventListener("click", function () {
      if (!confirm("¿Empezar un formulario nuevo y descartar este?")) return;
      localStorage.removeItem(LS_DRAFT);
      cargarEnFormulario(nuevoForm("lead"));
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  global.FKBuilder = { get: function () { return F; }, html: generarHTML };

})(window);
