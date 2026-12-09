# FK Forms

Formularios rápidos para compartir por WhatsApp. Las respuestas caen directo en un Google Sheet.

Sin servidor, sin base de datos, sin suscripción: GitHub Pages sirve las páginas y Google Apps Script guarda los datos. Costo total: **$0**.

---

## Por qué existe

Google Forms funciona, pero en campañas por WhatsApp pierde donde más duele:

| | Google Forms | FK Forms |
|---|---|---|
| Vista previa al pegar el link en el grupo | genérica | tu imagen y tu texto |
| Saber de qué grupo vino cada lead | no | sí, un link por grupo |
| Botón para que el lead te escriba al WhatsApp | no | sí, con mensaje pre-escrito |
| Capturar al que empezó y no terminó | no | sí |
| Avisar al vendedor al instante | solo email | email + WhatsApp |
| Cerrar por fecha o cupo | parcial | sí |
| Detectar repetidos | no | sí |
| Tu marca | limitada | total |

---

## Cómo funciona

```
builder.html  →  forms/<slug>/index.html  →  link a WhatsApp  →  Apps Script  →  Google Sheet
  (armas)            (se publica)              (compartes)         (guarda)       (consultas)
```

1. Abres el **builder**, armas el formulario y lo publicas con un clic.
2. Copias el link, uno distinto por cada grupo de WhatsApp.
3. El lead responde desde su celular.
4. La fila aparece en tu Sheet con **campaña, fuente, dispositivo y hora**.
5. Te llega el aviso y el lead ve un botón para escribirte por WhatsApp.

---

## Puesta en marcha (15 minutos, una sola vez)

### Paso 1 — Publicar el repositorio

1. Sube esta carpeta a un repositorio de GitHub.
2. En el repo: **Settings → Pages**.
3. En *Source* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`. Guarda.
4. Al minuto tendrás `https://TU-USUARIO.github.io/TU-REPO/`.

### Paso 2 — Conectar el Google Sheet

Sigue [`apps-script/README.md`](apps-script/README.md). Resumen:

1. Crea un Google Sheet nuevo.
2. **Extensiones → Apps Script**, pega [`apps-script/Code.gs`](apps-script/Code.gs).
3. Ejecuta la función `instalar`.
4. **Implementar → Nueva implementación → Aplicación web**, ejecutar como *Yo*, acceso *Cualquier usuario*.
5. Copia la URL que termina en `/exec`.

### Paso 3 — Enlazar las dos cosas

Edita [`config.js`](config.js):

```js
appsScriptUrl: "https://script.google.com/macros/s/AKfy.../exec",
whatsappNumber: "51999888777",
brand: { name: "FK", logo: "assets/logo.svg", primary: "#0b5fff" }
```

Reemplaza también `assets/logo.svg` por el logo real de FK.

Listo. Entra a `https://TU-USUARIO.github.io/TU-REPO/builder.html` y crea el primero.

---

## Crear un formulario

1. Abre `builder.html`.
2. Elige una plantilla: captura de lead, cotización, registro a evento, encuesta post-venta o lista de espera.
3. Ajusta campos, textos y el mensaje de WhatsApp. El panel derecho muestra en vivo lo que verá el lead.
4. Pestaña **Compartir**: escribe los grupos y te genera un link por grupo.
5. Pestaña **Publicar**: toca *Publicar en GitHub* → *Commit changes*. En ~1 minuto está vivo.
6. Agrega una línea en la lista `FORMULARIOS` de `index.html` si quieres que aparezca en el índice.

Para **editar** uno publicado: abre su `index.html` en GitHub, copia todo, pégalo en el builder en *"O edita uno existente"* y vuelve a publicar sobre el mismo archivo.

---

## Formularios con agenda

Un formulario puede pedirle al lead que elija día y hora. El formulario muestra
los horarios que tienes libres en tu Google Calendar, y al enviar crea el evento
y guarda la fila en el Sheet, todo de una vez.

Se enciende por formulario, desde el builder (pestaña *2. Cierre y gracias* →
**Agendar una reunión**) o agregando el bloque `"agenda"` al JSON. **Los
formularios que no lo tienen no cambian en nada**: ni consultan horarios, ni
tocan el calendario, ni ganan columnas nuevas en el Sheet.

Los días y las horas en que atiendes se configuran una sola vez en la pestaña
`Config` del Sheet, no en el código. Está todo en
[`apps-script/README.md`](apps-script/README.md#formularios-con-agenda-reunión-con-un-asesor).

Un detalle que importa: si no hay horarios libres, o el servidor no responde, el
formulario **no se bloquea**. Le avisa al lead que lo contactarán para coordinar
y lo deja enviar igual. Un lead que no puede enviar es un lead perdido.

---

## Medir campañas

El parámetro `?c=` es lo que convierte esto en una herramienta de marketing:

```
https://tu-usuario.github.io/fk-forms/forms/promo-diciembre/?c=lima-norte
https://tu-usuario.github.io/fk-forms/forms/promo-diciembre/?c=arequipa
```

Mismo formulario, dos links. En el Sheet, la columna **Campaña** te dice cuál grupo convirtió mejor. También se guardan `utm_source`, `utm_medium` y `utm_content` si los usas.

**Prellenar campos:** cualquier parámetro que coincida con el id de un campo lo llena solo.
`...?c=lima&nombre=Juan` abre el formulario con el nombre puesto.

---

## Lo que ves en el Sheet

Una pestaña por formulario, con estas columnas:

| Columna | Qué guarda |
|---|---|
| Fecha, Hora | cuándo respondió |
| **Estado** | `Nuevo`, `Incompleto` (abandonó) o `Revisar` (sospechoso de spam) |
| **Campaña** | el `?c=` del link: de qué grupo vino |
| Fuente, Medio, Anuncio | `utm_*` si los usaste |
| Dispositivo | móvil, tablet o escritorio |
| *(tus campos)* | una columna por pregunta |
| **Duplicado** | marca si ese teléfono ya había respondido |
| Segundos | cuánto tardó en llenarlo |
| Página, Referrer, ID | trazabilidad |

Además:
- **`Resumen`**: respuestas totales, abandonos, duplicados, tasa de finalización y un desglose por campaña.
- **`Config`**: abres o cierras cada formulario a mano, pones fecha límite o cupo.
- **`Ajustes`**: a quién avisar por email y cómo avisar por WhatsApp.

---

## Avisos al equipo de ventas

En la pestaña `Ajustes` del Sheet, campo `whatsapp_modo`:

| Modo | Qué hace | Qué necesitas |
|---|---|---|
| `off` | solo email | nada |
| `webhook` | **recomendado para grupos**: manda el lead a Make / Zapier / n8n / Whapi, y ese servicio publica en el grupo | cuenta en ese servicio |
| `callmebot` | mensaje directo a un número o grupo | API key de CallMeBot (servicio externo, no oficial) |
| `cloudapi` | API oficial de WhatsApp Business (Meta) | token, Phone Number ID y números de los vendedores |

> **Importante sobre grupos:** la API oficial de Meta **no puede escribir en grupos de WhatsApp**, solo a números individuales (y fuera de la ventana de 24 h, con plantilla aprobada). Para que el lead caiga en un grupo del equipo necesitas `webhook` o `callmebot`, que son servicios de terceros. Si no quieres depender de ninguno, la opción sólida es `cloudapi` enviando a cada vendedor por separado, o simplemente el aviso por email.

El email usa `MailApp`, con un tope de **100 correos al día** en cuentas gratuitas de Google.

---

## Archivos

```
config.js                  ← lo único que editas para conectar todo
index.html                 ← índice de formularios publicados
builder.html               ← constructor visual
assets/
  fkforms.css              ← estilos
  fkforms.js               ← motor de render y envío
  builder.js               ← lógica del builder
  logo.svg                 ← reemplázalo por el de FK
  og-default.png           ← imagen de la tarjeta de WhatsApp (1200×630)
forms/
  promo-diciembre/index.html
  cotizacion-rapida/index.html
apps-script/
  Code.gs                  ← backend: pégalo en el Sheet
  README.md                ← instalación paso a paso
```

Cada formulario es **un solo archivo HTML**: lleva sus metadatos de WhatsApp arriba y su configuración en JSON abajo. Para duplicar uno, copias la carpeta y cambias el `slug`.

---

## Detalles técnicos que conviene saber

**Por qué el envío va como `text/plain`.** Apps Script no implementa `doOptions`, así que no responde el preflight de CORS y devuelve 405 ante un `Content-Type: application/json`. Mandar el JSON como `text/plain` evita el preflight. Como ese truco falla en algunos navegadores móviles, el motor tiene **tres niveles**: `fetch` normal → `fetch` en modo `no-cors` → `<form>` + iframe oculto. Si los tres fallaran, el lead igual ve el agradecimiento, con un aviso de que escriba por WhatsApp.

**Envíos repetidos.** Cuando el primer intento llega al servidor pero el navegador bloquea la respuesta, el segundo intento envía lo mismo otra vez. Por eso cada envío lleva un `ID` único y Apps Script ignora el repetido: **una fila por respuesta**, siempre.

**Abandonos.** Si el lead escribió su teléfono y cierra la página, se manda un `sendBeacon` y la fila queda como `Incompleto`. Si después vuelve y completa, esa misma fila se actualiza en vez de duplicarse. Lo desactivas con `capturePartials: false` en `config.js` o `guardar_incompletos: no` en el Sheet.

**Anti-spam.** Campo trampa invisible (*honeypot*) y tiempo mínimo de llenado. Lo que no pasa el filtro se guarda igual, pero marcado como `Revisar`: nunca se descarta un lead en silencio.

**Límites de Apps Script.** 6 minutos por ejecución y 100 emails diarios en cuenta gratuita. Para el volumen típico de campañas por WhatsApp sobra; si llegas a miles de respuestas por día, toca mover el backend.

**Privacidad.** Los formularios llevan `noindex`, pero el link es público: cualquiera que lo tenga puede responder. No pidas datos sensibles (DNI, datos bancarios) por esta vía.

---

## Referencia del JSON

```jsonc
{
  "slug": "promo-diciembre",          // carpeta y nombre de la pestaña en el Sheet
  "title": "Promo Diciembre",
  "subtitle": "Déjanos tus datos…",
  "submitLabel": "Quiero la lista de precios",
  "dedupeBy": "telefono",             // campo con el que detecta repetidos
  "closesAt": "2026-12-20T23:59",     // opcional: cierre automático
  "maxResponses": 100,                // opcional: cupo (lo valida el Sheet)
  "closedMessage": "Ya cerramos…",
  "showLogo": true,

  // opcional: pedir día y hora y crear el evento en Google Calendar.
  // Si no está, el formulario se comporta exactamente como siempre.
  "agenda": {
    "label": "Elige el día y la hora",
    "help": "Son 30 minutos con un asesor.",
    "duration": 30,
    "required": true
  },

  "fields": [
    { "id": "nombre",   "type": "text",     "label": "Nombre", "required": true, "placeholder": "…", "help": "…" },
    { "id": "telefono", "type": "phone",    "label": "WhatsApp", "required": true, "countryCode": "+51" },
    { "id": "email",    "type": "email",    "label": "Correo" },
    { "id": "prod",     "type": "select",   "label": "Producto", "options": ["A", "B"] },
    { "id": "interes",  "type": "radio",    "label": "¿Qué buscas?", "options": ["X", "Y"] },
    { "id": "usos",     "type": "checkbox", "label": "¿Cuáles usas?", "options": ["X", "Y"] },
    { "id": "cant",     "type": "number",   "label": "Cantidad", "min": 1, "max": 500 },
    { "id": "fecha",    "type": "date",     "label": "¿Para cuándo?" },
    { "id": "nota",     "type": "textarea", "label": "Comentario", "maxlength": 500 },
    { "id": "acepto",   "type": "consent",  "label": "Acepto que me contacten", "required": true }
  ],

  "thankYou": {
    "title": "¡Listo!",
    "message": "Te contactamos en breve.",
    "redirectUrl": null,              // si lo pones, redirige en vez de mostrar la pantalla
    "whatsapp": {
      "enabled": true,
      "number": "51999888777",        // si falta, usa el de config.js
      "buttonLabel": "Conversemos ahora",
      "message": "Hola, soy {{nombre}}, llené \"{{form}}\"."
    }
  }
}
```

En `thankYou.whatsapp.message` puedes usar `{{form}}`, `{{campania}}` y el id de cualquier campo.
