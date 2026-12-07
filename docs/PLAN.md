# Plan v1 — "En contacto" (CRM personal para ex-compañeros de trabajo; nombre provisional durante el diseño: "Amigos CRM")

> Estado: **APROBADO** en la ronda 3 de validación con el revisor crítico (ver `PLAN_REVIEW_LOG.md`).

## 1. Objetivo

Ayudar a una única persona (la propietaria) a no perder el contacto con sus ex-compañeros de trabajo.

1. **Ficha por persona** (datos, relevancia 1–5, historial de interacciones y novedades).
2. **Novedades** desde tres fuentes: LinkedIn (export CSV oficial + texto pegado), Gmail (API, solo lectura) y entrada manual.
3. **Dashboard** que recomienda a quién contactar y por qué (hace tiempo que no habláis / novedad importante).

### Criterios de éxito de la v1
- Al abrir el dashboard sé en < 10 s a quién escribir y por qué.
- Toda persona de relevancia 4–5 con el contacto vencido aparece **siempre** en el dashboard (salvo que la haya pospuesto a propósito).
- Importar el CSV de LinkedIn y sincronizar Gmail no requiere tocar código.
- La app funciona completa **sin** configurar Gmail ni IA (ambos son opcionales).

### Fuera de alcance (v2+)
Scraping de LinkedIn (viola ToS), calendario, WhatsApp, multiusuario, app nativa, notificaciones push/email, fusión automática de duplicados.

## 2. Decisiones de arquitectura

| Tema | Decisión | Motivo |
|---|---|---|
| Plataforma | Web app en la nube, responsive | Petición de la usuaria |
| Framework | **Next.js 16 (App Router) + TypeScript** | UI + API + cron en un proyecto; despliegue trivial en Vercel |
| Estilos | Tailwind CSS v4 | Rápido y consistente |
| BD | **PostgreSQL en Neon** (gratuito, driver serverless) vía **Drizzle ORM** | Relacional; Neon escala a cero con arranque en frío de segundos, sin pausa manual ni pooler especial |
| Tests | **Vitest** (unit + integración con **PGlite**, Postgres en proceso) + **Playwright** (e2e humo) | SQL real sin servidor externo |
| Auth | Google OAuth propio (`googleapis` + `jose`), flujo con `state` + PKCE, cookie de sesión firmada (`httpOnly`, `Secure`, `SameSite=Lax`, 30 días), **allowlist** `OWNER_EMAIL` y `email_verified` | Un solo usuario; el mismo OAuth sirve para Gmail |
| Protección | `proxy.ts` (nuevo nombre de middleware en Next 16) para redirigir **más** `requireOwner()` en cada route handler / server action / página | Defensa en profundidad (precedente CVE-2025-29927) |
| Gmail | Scope `gmail.readonly`, `access_type=offline`, `prompt=consent`. App de Google publicada "In production" sin verificar (uso personal; se acepta el aviso "app no verificada") para que el refresh token no caduque a los 7 días | Sincronización diaria fiable |
| IA | **Opcional y doble llave**: requiere `ANTHROPIC_API_KEY` **y** activar el interruptor en Ajustes. Modelo configurable `AI_MODEL` (por defecto `claude-opus-5-5`). Sin IA → clasificador por reglas | Privacidad + coste bajo control |
| Despliegue | Vercel (app + Vercel Cron diario) + Neon | HTTPS, sin servidores |
| Tiempo | El dominio recibe `now` inyectado; días calculados en la zona `APP_TIMEZONE` (por defecto `Europe/Madrid`) | Tests deterministas; Vercel Cron funciona en UTC |

### Estructura
```
keep-in-touch/
  src/app/              # páginas y rutas API
  src/lib/domain/       # lógica pura: scoring, estados, motivos, matching, parser CSV, clasificador
  src/lib/db/           # esquema Drizzle, cliente, repositorios
  src/lib/integrations/ # gmail/, linkedin/, ai/
  src/lib/auth/         # OAuth + sesión + requireOwner
  tests/                # unit, integration (PGlite), e2e (Playwright)
  docs/                 # PLAN.md, PLAN_REVIEW_LOG.md, UI_DESIGN.md
```

## 3. Modelo de datos

- **person**: id, nombre, emails (tabla `person_email`, email normalizado en minúsculas y **único global**), linkedin_url (único),
  empresa, puesto, ciudad, relevancia (1–5, **por defecto 2**), etiquetas (text[]), notas, cumpleaños (día/mes, año opcional),
  cadencia_dias (nullable = usar la de su relevancia), ultimo_contacto_aprox (fecha opcional), snoozed_until, archivada, created_at, updated_at.
- **interaction**: id, person_id, fecha, canal (`email|linkedin|llamada|videollamada|en_persona|mensaje|otro`),
  direccion (`enviado|recibido|mutuo`; `mutuo` solo en registros manuales: llamada, en persona…), resumen, fuente (`manual|gmail`),
  external_id (id de mensaje Gmail; **único por `(person_id, external_id)`** → un email a 3 ex-compañeros crea 3 interacciones, idempotente),
  num_destinatarios (para emails), cuenta_como_contacto (bool calculado en ingesta).
- **update** (novedad): id, person_id, fecha, tipo (`cambio_trabajo|cambio_puesto|hijo|boda|mudanza|logro|otro`),
  titulo, detalle, importancia (1–3), fuente (`linkedin_csv|linkedin_paste|gmail|manual`), dedupe_key (único),
  **estado** (`sugerida|activa|atendida|descartada`), created_at.
  - Manual y import CSV → `activa`. Detectada en email o texto pegado → `sugerida` (requiere confirmar).
  - No hay tipo `salud` (dato sensible; si la usuaria quiere apuntarlo, va en notas/`otro` y no se envía a la IA).
- **linkedin_snapshot**: person_id, empresa, puesto, importado_en.
- **gmail_sync_state** (fila única): tokens cifrados AES-256-GCM (`ENCRYPTION_KEY`), cuenta conectada, `last_synced_at`,
  cursor de trabajo en curso (lote de personas + pageToken), último error.
- **settings** (fila única): cadencias por relevancia, ia_activada, umbral de destinatarios (por defecto 5).

### Reglas sobre interacciones
- **Último contacto** = max(interacciones con `cuenta_como_contacto = true`, `ultimo_contacto_aprox`); si no hay ninguna de las dos, `created_at`
  (así una persona recién creada tiene margen de una cadencia completa y no inunda el dashboard).
- `cuenta_como_contacto`: manual → siempre; gmail `enviado` → sí si num_destinatarios ≤ umbral; gmail `recibido` → sí solo si
  es directo (la persona remitente y ≤ umbral destinatarios). Los CC masivos no cuentan.
- **Atender novedades**: una interacción manual o `enviado` posterior a una novedad `activa` la marca `atendida`.
  Un `recibido` no la marca. "Felicitar" en el dashboard = registrar interacción `enviado` (canal elegido) → atiende.

## 4. Lógica de recomendación (núcleo, 100 % testeado)

### 4.1 Cadencia objetivo (editable en Ajustes y por persona)
| Relevancia | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|
| Contactar cada | 30 d | 60 d | 90 d | 180 d | 365 d |

### 4.2 Puntuación
```
dias  = dias_entre(ultimo_contacto, hoy)              # en APP_TIMEZONE
ratio = min(dias / cadencia, 3)                       # tope: alguien olvidado años no domina a todos
peso  = {1:1, 2:1.5, 3:2, 4:3, 5:4}[relevancia]
score_tiempo  = ratio >= 0.8 ? peso * ratio : 0
score_novedad = Σ_{novedades activas, edad ≤ 45 d} importancia * 2 * peso * (1 − edad/45)
score = score_tiempo + score_novedad
```
- Excluidas: archivadas y `snoozed_until > hoy` (posponer suspende también la regla dura, a propósito).
- Estado: `al_dia` (ratio < 0.8), `pronto` (0.8–1), `vencido` (1–2), `muy_vencido` (≥ 2).
- Motivos legibles por persona: "Hace 74 días que no habláis (objetivo: cada 30)", "Novedad: nuevo trabajo en Google (hace 3 días)",
  "Nunca has registrado contacto".

### 4.3 Selección del dashboard
1. **"Contacta esta semana"** = (todas las personas de relevancia ≥ 4 con estado vencido/muy_vencido o con novedad activa importancia 3)
   ∪ (top N=7 por score del resto con score > 0), ordenado por score. Si la lista es larga se muestra con "ver más".
2. **"Novedades"**: novedades `sugerida` (confirmar/descartar; se ocultan pasados 45 días) y `activa` (felicitar/descartar).
3. **Salud de la red**: % al día por relevancia.
4. **Cumpleaños** en los próximos 14 días (recurrencia anual calculada desde el campo de la persona).

## 5. Ingesta

### 5.1 Manual
Crear/editar persona (con "último contacto aproximado" opcional), registrar interacción en 1 clic, añadir novedad, posponer 7/30/90 días,
archivar, borrar. Listado con **búsqueda**, filtros (relevancia, estado, etiqueta) y **edición en bloque** de relevancia/etiquetas.

### 5.2 LinkedIn
- **CSV "Connections"**: parser por nombre de columna, tolera BOM, líneas de "Notes" iniciales, comillas y comas; `Email Address` suele venir vacío;
  `Connected On` formato `05 Dec 2026` → se guarda como dato informativo.
- **Matching**: linkedin_url → email → nombre normalizado (sin tildes, minúsculas, espacios colapsados). Ambiguo → "revisar".
- **Pantalla de revisión** antes de confirmar: (a) coincidencias con cambios detectados, (b) contactos nuevos **desmarcados por defecto**,
  con selección múltiple y relevancia/etiqueta en bloque al importar.
- **Detección**: solo si existe snapshot previo. Empresa distinta → `cambio_trabajo` (importancia 3); misma empresa y puesto distinto → `cambio_puesto` (2).
  Primer import → no genera novedades (solo snapshot y rellena empresa/puesto vacíos).
- **Texto pegado** en la ficha → clasificador (reglas o IA) propone tipo/título/importancia → se guarda como `activa` tras confirmar en el mismo formulario.

### 5.3 Gmail (opcional)
- Botón "Conectar Gmail" en Ajustes (OAuth incremental, `gmail.readonly`).
- **Sincronización por lotes reanudable**: personas con email agrupadas en lotes de ~20 direcciones →
  query `{from:a to:a cc:a from:b …} after:<last_synced_at − 1 día>` (inicial: últimos 12 meses), paginada.
  Cada invocación procesa hasta un presupuesto de tiempo (~40 s) y guarda cursor; Cron diario + botón "Sincronizar ahora" (que repite
  llamadas hasta terminar mostrando progreso).
- Por mensaje: `messages.get format=metadata` (From, To, Cc, Date, Subject) + snippet → interacción idempotente por message id,
  dirección según si la remitente es la propietaria. Nunca se guarda el cuerpo.
- Novedades: clasificador sobre asunto+snippet de mensajes recibidos directos → `update` `sugerida`.
- Cron: `/api/cron/sync` excluido de la sesión, exige `Authorization: Bearer ${CRON_SECRET}`.
- Si el token falla → estado de error visible en el dashboard con botón "Reconectar".

### 5.4 IA (opcional)
- Interfaz `AiProvider { classify(text), draftMessage(ctx) }` con `RuleBasedProvider` (siempre disponible) y `ClaudeProvider` (SDK oficial,
  salida estructurada). Si la llamada falla → fallback a reglas.
- Se envía el mínimo: texto a clasificar; para borradores, nombre, empresa/puesto, motivos y fecha del último contacto.
  Las notas privadas solo se añaden si la usuaria activa el ajuste opcional `ai_use_notes` (añadido tras la v1, desactivado por defecto).
- Borradores: nunca se envían solos; se muestran para copiar.

## 6. Seguridad y privacidad
- `requireOwner()` en todo handler; proxy como primera capa; `email_verified` + allowlist.
- Auth de test para e2e **solo** si `NODE_ENV !== 'production'` y `E2E_TEST_AUTH=1`; test que verifica 404 en producción.
- Tokens cifrados; secretos solo en variables de entorno; sin cuerpos de email.
- Exportar todos los datos a JSON; borrar persona elimina en cascada `person_email`, `interaction`, `update` y `linkedin_snapshot`.

## 7. Fases y definición de "hecho"
| # | Fase | Hecho cuando |
|---|---|---|
| 1 | Esqueleto Next + Drizzle + PGlite + Vitest | `npm test` y `npm run build` verdes |
| 2 | Dominio (scoring, estados, motivos, selección) TDD | Tests unitarios de todos los casos del §4 |
| 3 | CRUD personas/interacciones/novedades, listado, ficha | Tests de repositorio + páginas funcionan en dev |
| 4 | Dashboard | Muestra secciones 1–2 con datos reales |
| 5 | LinkedIn CSV + revisión + texto pegado + clasificador reglas | Tests con fixtures CSV |
| 6 | Auth Google + requireOwner + auth e2e | Tests de sesión/allowlist |
| 7 | Gmail sync con cliente falso en tests | Idempotencia y reanudación probadas |
| 8 | IA (Claude) con mock | Fallback probado |
| 9 | Export, salud de red, cumpleaños, e2e Playwright, README de despliegue | e2e humo verde |

**Orden de recorte** si falta tiempo: IA → export → salud de la red → cumpleaños. Gmail y LinkedIn no se recortan.

## 8. Plan de tests
- **Unit**: scoring (cada relevancia, tope de ratio, nunca contactado con/sin aprox, snooze, decaimiento, regla dura), estados, motivos,
  selección del dashboard (incl. sugeridas ocultas > 45 días), parser CSV (BOM, notas, comillas, fecha), matching, detección de cambios (primer import sin novedades),
  clasificador de reglas ES/EN, cifrado, `cuenta_como_contacto`.
- **Integración (PGlite)**: repositorios, import LinkedIn completo, sync Gmail con cliente falso (paginación, cursor, idempotencia,
  CC masivos, un email a dos personas conocidas → dos interacciones), atención de novedades, unicidad de emails.
- **E2E (Playwright)**: crear persona → aparece en dashboard → registrar contacto → desaparece; import CSV de ejemplo.

## 9. Riesgos
| Riesgo | Mitigación |
|---|---|
| Google muestra "app no verificada" / revoca token | Documentado en README; estado de error + reconectar |
| Formato CSV de LinkedIn cambia | Parser por nombre de columna + fixtures |
| Falsos positivos en novedades automáticas | Quedan `sugerida` hasta confirmar |
| Timeout serverless en sync inicial | Lotes con presupuesto de tiempo + cursor |
| Coste IA | Doble llave + modelo configurable + fallback a reglas |
