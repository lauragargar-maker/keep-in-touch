# 🤝 En contacto (Keep in touch)

CRM personal para **no perder el contacto con tus ex-compañeros de trabajo**.
Cada persona tiene una ficha con su relevancia (1–5), historial de contactos y novedades (de LinkedIn, Gmail o añadidas a mano),
y la pantalla **Hoy** te dice a quién escribir y por qué.

- 📄 Plan validado: [`docs/PLAN.md`](docs/PLAN.md) · registro de validación: [`docs/PLAN_REVIEW_LOG.md`](docs/PLAN_REVIEW_LOG.md)
- 🎨 Diseño de UI y razones: [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md)

![Pantalla Hoy](docs/screenshots/hoy.png)

## Cómo funciona la recomendación

| Relevancia | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|
| Hablar cada (editable) | 30 d | 60 d | 90 d | 180 d | 365 d |

- Puntuación = tiempo sin hablar (relativo a su cadencia, con tope) × peso de la relevancia + novedades recientes sin atender.
- Las personas de relevancia **4–5 vencidas aparecen siempre**; del resto, las 7 con más puntuación.
- Cada recomendación explica el motivo («Hace 74 días que no habláis (objetivo: cada 30)», «Novedad: nuevo trabajo en Google»).
- Registrar un contacto («Ya hablé») reinicia el contador y marca como atendidas sus novedades. «Posponer» la oculta 1 semana/1 mes/3 meses.

## Desarrollo local (sin configurar nada externo)

Requisitos: Node 22+.

```bash
git clone https://github.com/lauragargar-maker/keep-in-touch.git
cd keep-in-touch
npm install
cp .env.example .env.local      # y rellena OWNER_EMAIL, SESSION_SECRET, ENCRYPTION_KEY (openssl rand -base64 32)
echo "DEV_LOGIN=1" >> .env.local # botón "Entrar (modo desarrollo)" sin Google
npm run db:seed                  # datos de ejemplo (opcional)
npm run dev                      # http://localhost:3000
```

Sin `DATABASE_URL` se usa **PGlite** (Postgres embebido) guardado en `.data/`.

## Tests

```bash
npm test           # unitarios + integración (Vitest + PGlite, ~20 s)
npm run test:e2e   # extremo a extremo (Playwright; arranca su propio servidor)
npm run lint       # comprobación de tipos
```

## Despliegue en la nube (Vercel + Neon)

1. **Base de datos**: crea un proyecto gratuito en [Neon](https://neon.tech) y copia la cadena de conexión *pooled* → `DATABASE_URL`.
2. **Google OAuth** (login + Gmail), en [Google Cloud Console](https://console.cloud.google.com/):
   1. Crea un proyecto → *APIs y servicios* → habilita **Gmail API**.
   2. *Pantalla de consentimiento OAuth*: tipo **Externo**, añade tu email como usuario de prueba y los scopes `openid`, `email`, `profile`, `gmail.readonly`.
   3. **Publica la app** («Publicar aplicación» → *En producción*). No hace falta verificarla para uso personal: Google mostrará el aviso
      «Google no ha verificado esta aplicación» → *Configuración avanzada* → *Ir a …*. Si la dejas en modo *Testing*, el permiso de Gmail
      caduca cada 7 días y tendrías que reconectar.
   4. *Credenciales* → **ID de cliente OAuth** (Aplicación web). URI de redirección: `https://TU-APP.vercel.app/api/auth/callback`
      (y `http://localhost:3000/api/auth/callback` para local). Copia `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
3. **Vercel**: importa el repositorio `keep-in-touch` (la app está en la raíz) y define las variables de `.env.example`
   (`OWNER_EMAIL`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `APP_URL`, `DATABASE_URL`, `GOOGLE_*`, `CRON_SECRET`; opcionales `ANTHROPIC_API_KEY`, `AI_MODEL`).
   **No** definas `DEV_LOGIN` en producción (de todas formas se ignora).
   El build aplica las migraciones (`vercel.json`) y programa la sincronización diaria de Gmail (Vercel Cron envía `Authorization: Bearer $CRON_SECRET`).
4. Entra con tu cuenta de Google → *Importar* → *Conectar Gmail* → *Sincronizar ahora* (la primera vez trae 12 meses).

## Fuentes de datos

- **LinkedIn**: LinkedIn no tiene API para esto y el scraping viola sus condiciones, así que se usa el **export oficial**
  (*Configuración → Privacidad de datos → Obtener una copia de tus datos → Contactos*). Impórtalo cada 1–2 meses: los cambios de
  empresa/puesto respecto al import anterior se convierten en novedades. Los contactos nuevos vienen **desmarcados** para que elijas solo a tus ex-compañeros.
  También puedes **pegar el texto de un post** en la ficha de una persona y se clasifica automáticamente.
- **Gmail** (solo lectura): registra cuándo os escribisteis. Los correos con más de N destinatarios (por defecto 5) no cuentan.
  Los emails recibidos se analizan en busca de novedades («me incorporo a…», «ha nacido…») que quedan como *sugeridas* hasta que las confirmes.
  Solo se guardan remitente, destinatarios, fecha, asunto y un fragmento.
- **Manual**: «Ya hablé», novedades y notas.

## IA (opcional)

Con `ANTHROPIC_API_KEY` **y** el interruptor activado en *Ajustes*, Claude (`AI_MODEL`, por defecto `claude-opus-5-5`) clasifica novedades
y redacta borradores de mensaje. Sin ello se usan reglas (ES/EN) y plantillas.
Tus notas privadas de cada persona solo se envían a Claude si activas, además, «Permitir que use mis notas…» en *Ajustes*
(solo al pedir una idea de mensaje, máx. 2.000 caracteres; se le indica que no mencione temas delicados).

## Privacidad y seguridad

- Solo `OWNER_EMAIL` (con email verificado en Google) puede entrar. Cada página, acción y API comprueba la sesión (no solo el proxy).
- Tokens de Gmail cifrados (AES-256-GCM). Cookie de sesión `httpOnly` + `Secure` + `SameSite=Lax`, 30 días.
- *Ajustes → Exportar todo (JSON)* para copia de seguridad. Borrar una persona elimina todo su historial.

## Estructura

```
src/lib/domain/        lógica pura (puntuación, fechas, clasificador, matching)
src/lib/db/            esquema Drizzle, cliente (Postgres/PGlite), repositorio
src/lib/integrations/  linkedin/, gmail/, ai/
src/lib/services/      dashboard, import de LinkedIn
src/lib/auth/          OAuth Google, sesión
src/app/               páginas, server actions, rutas API
tests/                 unit/, integration/, e2e/, fixtures/
```
