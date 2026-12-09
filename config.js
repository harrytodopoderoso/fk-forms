/* ============================================================
   FK Forms — Configuración global
   Edita SOLO este archivo para conectar el repo con tu Sheet.
   ============================================================ */

window.FK_CONFIG = {

  /* 1) URL del Web App de Apps Script (termina en /exec).
        La obtienes al desplegar apps-script/Code.gs.
        Mientras esté vacía, los formularios funcionan en "modo prueba":
        validan y muestran el agradecimiento, pero no guardan nada. */
  appsScriptUrl: "https://script.google.com/macros/s/AKfycbzITXoS_1uCMQwhtVk5eOCzA1PQX6kz0yRvSGorc5TwopZrf3yoZaWQDmfmrwemQnR4/exec",

  /* 2) WhatsApp al que llega el lead cuando toca "Conversemos".
        Formato internacional sin + ni espacios. Perú = 51. */
  whatsappNumber: "51922355608",

  /* 3) Marca */
  brand: {
    name: "FK",
    logo: "assets/logo.svg",
    primary: "#0b5fff",      // color de botones y acentos
    primaryDark: "#0a4bcc",
    radius: "14px"
  },

  /* 4) Textos legales del pie (aparece en todos los formularios) */
  legal: "Tus datos se usan únicamente para contactarte sobre esta solicitud.",

  /* 5) Anti-spam: segundos mínimos que debe tardar un humano en llenar.
        Si se envía más rápido, se marca como sospechoso. */
  minSeconds: 3,

  /* 6) Capturar abandonos (lead que escribió nombre/teléfono y no envió). */
  capturePartials: true
};
