# Diseño de UI — En contacto v1

Documento de diseño de la interfaz, con el **porqué** de cada decisión. Complementa `PLAN.md`.

## 1. Principios

| # | Principio | Por qué |
|---|---|---|
| P1 | **Acción primero**: la pantalla de inicio responde "¿a quién escribo hoy?" antes que nada | El objetivo de la herramienta no es almacenar contactos sino provocar follow-ups. Un CRM que abre con una tabla invita a "gestionar", no a actuar |
| P2 | **Siempre explicar el porqué** de cada recomendación ("Hace 74 días… objetivo cada 30") | Una recomendación sin motivo genera desconfianza y se ignora; el motivo además da el tema de conversación |
| P3 | **Registrar un contacto en 1 clic** ("Ya hablé") | Si registrar cuesta, se deja de hacer y el sistema recomienda mal. Es el bucle de datos más importante |
| P4 | **Tono cálido, sin culpa** | Es una herramienta de amistades: nada de "¡VENCIDO!" en rojo chillón. Usamos "Hace tiempo que no habláis" y colores suaves |
| P5 | **Mobile-friendly** | El momento natural de escribir a alguien suele ser con el móvil en la mano |
| P6 | **Mínimo JavaScript en cliente**: Server Components + Server Actions con formularios HTML | Más rápido, más simple de testear, funciona aunque falle JS, menos superficie de errores |
| P7 | **Accesible**: el estado nunca se comunica solo con color (siempre texto + color), contraste AA, foco visible, etiquetas en formularios | Requisito básico de calidad |

## 2. Arquitectura de información

```
Hoy (Dashboard)  ·  Personas  ·  Importar  ·  Ajustes
                      └─ Ficha de persona (/personas/[id])
                      └─ Nueva persona
```
- **4 secciones de primer nivel**, barra superior fija. En móvil la barra se convierte en una fila de 4 iconos+texto (alcanzables con el pulgar no es crítico en la v1, así que mantenemos barra superior por simplicidad).
- **Por qué "Hoy" y no "Dashboard"**: comunica que es una lista de tareas del día, no un panel de métricas (P1).
- **Por qué Importar es de primer nivel**: LinkedIn y Gmail son las fuentes que mantienen los datos frescos; esconderlos en Ajustes reduce su uso.

## 3. Sistema visual

- **Paleta**: fondo piedra muy claro (`stone-50`), tarjetas blancas, texto `stone-900/600`, **acento índigo** (`indigo-600`) solo para acciones primarias. Un único acento = el ojo sabe dónde hacer clic.
- **Estados de contacto** (chip con texto + color suave):
  | Estado | Texto | Color |
  |---|---|---|
  | al_dia | "Al día" | verde (`emerald-100/800`) |
  | pronto | "Pronto" | ámbar (`amber-100/800`) |
  | vencido | "Toca escribir" | naranja (`orange-100/800`) |
  | muy_vencido | "Hace mucho" | rosa (`rose-100/800`) |
  Por qué: lenguaje humano en lugar de "vencido" (P4) y nunca solo color (P7).
- **Relevancia**: 5 puntos (`●●●○○`) + `aria-label="Relevancia 3 de 5"`. Por qué: se lee de un vistazo, ocupa poco y no se confunde con valoraciones de "calidad" como las estrellas.
- **Avatar**: iniciales sobre color derivado del nombre (hash determinista). Por qué: no tenemos fotos (no hacemos scraping) y ayuda a reconocer a la persona en listas.
- **Tipografía**: fuente del sistema (sin descargas), tamaños 14/16/20/24. Por qué: rendimiento y legibilidad nativa.
- **Fechas relativas** ("hace 3 semanas") con la fecha exacta en `title`/tooltip. Por qué: lo relevante es la distancia temporal, no el día exacto.
- **Novedades** con icono por tipo: 💼 cambio de trabajo, 📈 cambio de puesto, 👶 hijo, 💍 boda, 🏠 mudanza, 🏆 logro, ✨ otro.

## 4. Pantallas

### 4.1 Hoy (Dashboard)
```
┌──────────────────────────────────────────────────────────────┐
│ Hola 👋  3 personas te esperan esta semana · 2 novedades      │
├───────────────────────────────────────┬──────────────────────┤
│ CONTACTA ESTA SEMANA                  │ NOVEDADES            │
│ ┌───────────────────────────────────┐ │ 💼 Ana → Google      │
│ │ (AG) Ana García  ●●●●●  [Toca esc.]│ │   [Felicitar][×]     │
│ │ Product Lead · Google              │ │ ✨ Sugerida: Luis…   │
│ │ • Novedad: nuevo trabajo en Google │ │   [Confirmar][×]     │
│ │ • Hace 74 días (objetivo: cada 30) │ ├──────────────────────┤
│ │ [Ya hablé ▸] [Posponer ▾] [✉ Idea]│ │ SALUD DE TU RED      │
│ └───────────────────────────────────┘ │ ●●●●● 80% al día ▓▓▓░ │
│ …                                     │ …                    │
│                                       ├──────────────────────┤
│                                       │ 🎂 CUMPLEAÑOS        │
└───────────────────────────────────────┴──────────────────────┘
```
- **Columna principal = recomendaciones** (P1); lateral = contexto. En móvil se apilan: recomendaciones → novedades → salud → cumpleaños.
- **Tarjeta de recomendación**: nombre, rol, relevancia, estado, **motivos en viñetas** (P2) y 3 acciones:
  - **"Ya hablé"** (primaria): despliega in situ (`<details>`, sin JS) un mini-formulario con canal (por defecto *mensaje*), fecha (hoy) y nota opcional. Al enviar, la tarjeta desaparece. Por qué `<details>`: 1 clic, sin modales, funciona sin JS (P3, P6).
  - **"Posponer"**: 1 semana / 1 mes / 3 meses. Por qué: a veces sabes que no es el momento; sin esto la lista se llena de ruido y se deja de mirar.
  - **"Idea de mensaje"**: genera un borrador para copiar (con Claude si la IA está activa; si no, con una plantilla). Nunca se envía solo.
- **Estado vacío**: "¡Todo al día! 🎉" + enlace a Personas. Por qué: refuerzo positivo (P4).
- **Avisos** (banda superior discreta): error de Gmail con botón "Reconectar".

### 4.2 Personas (listado)
- Buscador por nombre/empresa + filtros (relevancia, estado, etiqueta, archivadas) en una fila. Filtros como query params → URLs compartibles y botón atrás funcional.
- Tabla en escritorio (nombre, empresa·puesto, relevancia, último contacto, estado); en móvil, lista de tarjetas compactas.
- **Edición en bloque**: casillas + barra "Con seleccionadas: relevancia [▾] etiqueta [+] [Aplicar]". Por qué: tras importar decenas de contactos, asignar relevancia uno a uno es inviable (validación ronda 1).
- Orden por defecto: estado (más urgente primero), luego relevancia.

### 4.3 Ficha de persona
```
┌──────────────────────────────────────────────────────────────┐
│ (AG) Ana García   ●●●●●   [Toca escribir]        [Editar]    │
│ Product Lead · Google · Madrid · linkedin ↗ · ana@…          │
│ Último contacto: hace 74 días · objetivo cada 30 días         │
├──────────────────────────────────┬───────────────────────────┤
│ HISTORIAL (cronológico inverso)  │ ACCIONES RÁPIDAS          │
│ 💼 Nuevo trabajo en Google (nov) │ [Registrar contacto]      │
│ ✉️ Email enviado: "Re: café"     │ [Añadir novedad]          │
│ 📞 Llamada — "hablamos del bebé" │ [Pegar texto de LinkedIn] │
│ …                                │ [Posponer] [Archivar]     │
│                                  │ NOTAS                     │
│                                  │ Le gusta el running…      │
└──────────────────────────────────┴───────────────────────────┘
```
- **Historial único** que mezcla interacciones y novedades. Por qué: antes de escribir a alguien quieres "la historia" de un vistazo, no saltar entre pestañas.
- Las novedades *sugeridas* aparecen resaltadas con [Confirmar]/[Descartar].
- **Pegar texto de LinkedIn**: textarea → "Analizar" → formulario prellenado (tipo, título, importancia) que la usuaria confirma. Por qué: la detección automática se equivoca; la persona decide (plan §5.2).
- Las notas se editan en la propia ficha (son la memoria de la relación: hijos, aficiones…).

### 4.4 Importar
Pasos visibles **1 Subir → 2 Revisar → 3 Hecho**.
- **LinkedIn**: instrucciones breves de cómo descargar el CSV (con enlace) + subida del archivo.
- **Revisar**: tres grupos plegables: *Cambios detectados* (marcados), *Coincidencias sin cambios* (informativo), *Contactos nuevos* (**desmarcados por defecto**, con "seleccionar todos", relevancia y etiqueta en bloque). Por qué: un export de LinkedIn tiene cientos de contactos y la mayoría no son ex-compañeros cercanos; importar todo ensuciaría el dashboard.
- **Gmail**: estado de conexión, última sincronización y "Sincronizar ahora" con progreso.

### 4.5 Ajustes
Cadencias por relevancia (5 campos numéricos con valores por defecto), umbral de destinatarios de email, Gmail (conectar/desconectar), IA (interruptor + aviso de privacidad: qué datos se envían), **Exportar todo (JSON)**.

## 5. Microcopy (ES)
- Motivos: "Hace {n} días que no habláis (objetivo: cada {c})", "Nunca has registrado un contacto", "Novedad: {título} ({hace x})", "Cumpleaños en {n} días".
- Botones en infinitivo o primera persona coloquial: "Ya hablé", "Posponer", "Felicitar".
- Confirmaciones destructivas (borrar persona) con `confirm` nativo + texto explícito.

## 6. Decisiones descartadas
| Alternativa | Por qué se descartó |
|---|---|
| Kanban por estado | Visualmente atractivo, pero mover tarjetas no es la acción real (escribir a alguien sí) |
| Gamificación (rachas, puntos) | Choca con P4: convierte amistades en métricas y genera culpa |
| Modales para registrar contacto | Más clics, peor en móvil y requieren JS |
| Librería de componentes (shadcn/MUI) | Para ~6 pantallas, Tailwind directo es más ligero y sin dependencias que mantener |
| Gráficos en el dashboard | No ayudan a decidir a quién escribir; la "salud de la red" basta con barras simples |

## 7. Implementación: capturas

| Pantalla | Captura |
|---|---|
| Hoy | ![Hoy](screenshots/hoy.png) |
| Hoy — "Ya hablé" desplegado + idea de mensaje | ![Acciones](screenshots/hoy-acciones.png) |
| Hoy en móvil | ![Móvil](screenshots/hoy-movil.png) |
| Personas (filtros + edición en bloque) | ![Personas](screenshots/personas.png) |
| Ficha (historial unificado + texto de LinkedIn analizado) | ![Ficha](screenshots/ficha.png) |
| Importar — paso 2 Revisar | ![Importar](screenshots/importar-revision.png) |
| Ajustes | ![Ajustes](screenshots/ajustes.png) |

## 8. Desviaciones respecto al diseño inicial (y por qué)

| Diseño | Implementado | Motivo |
|---|---|---|
| "Idea de mensaje" solo con IA | Siempre visible; sin IA usa plantilla | Una plantilla con el nombre y la novedad ya rompe el bloqueo de "¿qué le digo?"; ocultarlo restaba valor sin IA |
| Barra de navegación igual en móvil | En móvil la navegación baja a una segunda fila a ancho completo | Evita que "Salir" quede descolgado y deja las 4 secciones a un toque |
| "Felicitar" | Botón "🎉 Ya le felicité" | Deja claro que registra algo que ya has hecho (la app nunca envía mensajes) |
| Pospuestas en el listado | Se muestran con "⏸ Pospuesta" en lugar del chip de estado | El estado de contacto confunde si la has silenciado a propósito |
| Flecha nativa de los desplegables | Flecha propia (SVG) con margen derecho en todos los `<select>` | La nativa quedaba pegada al borde (feedback de la usuaria al probar la v1) |
| Borradores sin notas | Casilla opcional en Ajustes «Permitir que use mis notas…» | Petición de la usuaria: mensajes más personales, solo con consentimiento explícito |
