# Conectar el Google Sheet (backend)

Esto se hace **una sola vez**. Después, todos los formularios del repo usan el mismo Sheet.

---

## 1. Crear el Sheet

Crea un Google Sheet nuevo y ponle un nombre, por ejemplo **FK Leads**.

## 2. Pegar el código

1. En el Sheet: **Extensiones → Apps Script**.
2. Borra todo lo que haya en `Código.gs`.
3. Copia el contenido completo de [`Code.gs`](Code.gs) y pégalo ahí.
4. Guarda (Ctrl/Cmd + S).

## 3. Ejecutar el instalador

1. Arriba, en el selector de funciones, elige **`instalar`**.
2. Dale a **▶ Ejecutar**.
3. Google pedirá permisos. Es tu propia cuenta accediendo a tu propio Sheet:
   **Revisar permisos → tu cuenta → Configuración avanzada → Ir a (nombre del proyecto) → Permitir**.

Se crean tres pestañas:

| Pestaña | Para qué |
|---|---|
| `Ajustes` | a quién avisar por email, cómo avisar por WhatsApp |
| `Config` | abrir/cerrar cada formulario, fecha límite, cupo |
| `Resumen` | métricas: respuestas, abandonos, duplicados, por campaña |

## 4. Publicar como aplicación web

1. Arriba a la derecha: **Implementar → Nueva implementación**.
2. En el engranaje ⚙ elige **Aplicación web**.
3. Configura:
   - **Ejecutar como:** `Yo`
   - **Quién tiene acceso:** `Cualquier usuario`
4. **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

> **Quién tiene acceso: Cualquier usuario** es obligatorio. Los leads no tienen cuenta de Google; si pones otra opción, nadie podrá enviar el formulario.

## 5. Pegarla en el repo

En `config.js` del repositorio:

```js
appsScriptUrl: "https://script.google.com/macros/s/AKfy..../exec",
```

## 6. Probar

En el editor de Apps Script, elige la función **`probar`** y ejecútala. Debe aparecer una fila de ejemplo en la pestaña `promo-diciembre`. Si aparece, está todo conectado.

Luego abre tu formulario en el navegador, envíalo y revisa que llegue.

---

## Cada vez que cambies `Code.gs`

**Implementar → Gestionar implementaciones → ✏️ editar → Versión: Nueva versión → Implementar.**

Si te saltas este paso, la URL seguirá ejecutando el código viejo. Es el error más común.

---

## Pestaña `Ajustes`

| Clave | Valor de ejemplo | Qué hace |
|---|---|---|
| `notificar_email` | `ventas@fk.com, juan@fk.com` | correos que reciben cada lead. Vacío = sin email |
| `guardar_incompletos` | `si` | guarda también a quien escribió y no envió |
| `whatsapp_modo` | `off` | `off`, `webhook`, `callmebot` o `cloudapi` |
| `webhook_url` | `https://hook.make.com/...` | para `webhook` |
| `callmebot_phone` | `51999888777` | para `callmebot` |
| `callmebot_apikey` | `123456` | para `callmebot` |
| `cloudapi_token` | `EAAG...` | para `cloudapi` |
| `cloudapi_phone_id` | `1234567890` | para `cloudapi` |
| `cloudapi_destinos` | `51999888777, 51987654321` | para `cloudapi` |
| `cloudapi_plantilla` | `nuevo_lead` | plantilla aprobada por Meta |

> La API oficial de Meta **no envía a grupos de WhatsApp**, solo a números individuales. Para publicar en un grupo del equipo usa `webhook` (Make, Zapier, n8n) o `callmebot`, que son servicios de terceros con sus propios términos y su propia confiabilidad. Evalúa si te conviene antes de depender de ellos para leads reales.

Los cambios en `Ajustes` toman efecto de inmediato: no hace falta volver a implementar.

## Pestaña `Config`

Una fila por formulario:

| slug | pestana | activo | cierra_el | max_respuestas | notificar | mensaje_cierre |
|---|---|---|---|---|---|---|
| `promo-diciembre` | `promo-diciembre` | `si` | `2026-12-20 23:59` | `100` | `si` | `Ya cerramos la promo.` |

- **`activo` = `no`** cierra el formulario al instante, sin tocar código.
- **`cierra_el`** y **`max_respuestas`** son opcionales; déjalos vacíos para sin límite.
- **`notificar` = `no`** apaga los avisos solo para ese formulario.

---

## Formularios con agenda (reunión con un asesor)

Solo aplica a los formularios que piden día y hora. Los demás ni se enteran.

### Lo que hay que hacer una sola vez

1. **Zona horaria.** En el editor de Apps Script: Configuración del proyecto →
   Zona horaria → *(GMT-05:00) Lima*. Si está en otra, las horas salen corridas.
2. **Volver a autorizar.** La primera vez que ejecutes `instalar` con este código,
   Google va a pedirte permiso para el calendario además del Sheet. Es tu propia
   cuenta; acepta.
3. **Publicar la versión nueva.** Implementar → Gestionar implementaciones →
   editar (el lápiz) → Versión: *Nueva* → Implementar. La URL **no cambia**, así
   que no hay que tocar `config.js`.

### Columnas de `Config`

`instalar` las agrega solo, sin borrar nada de lo que ya tengas. Todas son
opcionales: vacías, se usan los valores por defecto.

| columna | por defecto | qué hace |
|---|---|---|
| `agenda` | `si` | `no` apaga la agenda de ese formulario |
| `agenda_dias` | `1-5` | días que atiendes. 1 = lunes, 7 = domingo. Admite `1,3,5` |
| `agenda_horas` | `09:00-13:00, 15:00-18:00` | franjas en que atiendes |
| `agenda_duracion` | `30` | minutos que dura cada reunión |
| `agenda_anticipacion` | `3` | horas mínimas de aviso: nadie reserva para dentro de 10 minutos |
| `agenda_ventana` | `10` | hasta cuántos días adelante se puede reservar |
| `agenda_calendario` | *(vacío)* | ID de otro calendario. Vacío = el tuyo |
| `agenda_titulo` | `Reunión · {{nombre}}` | título del evento. Admite `{{campo}}` |

> La celda `agenda_horas` tiene que quedar como **texto**. Si Google la convierte
> a hora al escribirla, selecciona la columna y ponle Formato → Número → Texto sin formato.

### Cómo se comporta

- Los horarios que ve el lead salen de tu calendario real: lo que ya tienes
  ocupado no se ofrece. Los eventos de todo el día no bloquean nada, y los que
  rechazaste tampoco.
- La reserva se hace dentro del mismo candado que guarda la fila, así que dos
  leads no pueden quedarse con la misma hora.
- Si alguien gana el horario por segundos, **el lead no se pierde**: la fila se
  guarda igual con `Estado = Revisar cita` para que alguien lo llame.
- El servidor solo acepta horarios de la rejilla que él mismo ofrece. Un horario
  inventado a mano se rechaza.
- Si el lead da su correo, le llega la invitación de Google. Si no, el evento se
  crea igual con su nombre y su WhatsApp, y él se lleva el botón
  *Agregar a mi calendario*.

---

## Si algo falla

| Síntoma | Causa casi siempre |
|---|---|
| El formulario dice "no pudimos confirmar el guardado" | falta implementar la versión nueva, o el acceso no es *Cualquier usuario* |
| No llega ninguna fila | la URL de `config.js` no termina en `/exec`, o se copió la de desarrollo |
| Llegan filas duplicadas | no debería: cada envío lleva un `ID` único. Si pasa, revisa que no haya dos implementaciones activas apuntando al mismo Sheet |
| No llegan los emails | pasaste las 100 diarias de la cuenta gratuita, o el correo cayó en spam |
| Las columnas salen desordenadas | cambiaste los campos de un formulario ya publicado: las nuevas se agregan al final, las viejas se quedan. Si quieres limpiar, cambia el `slug` para empezar una pestaña nueva |

Para ver qué pasó: en Apps Script, **Ejecuciones** (ícono de reloj en la barra izquierda) muestra cada llamada y sus errores.
