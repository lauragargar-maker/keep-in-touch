# Registro de validación del plan

Validación iterativa con un subagente revisor crítico (máx. 10 rondas, hasta acuerdo).

## Ronda 1 — CAMBIOS NECESARIOS
Bloqueantes: (1) relevancia 5 podía quedar fuera del top N y el ratio sin tope; (2) "nunca contactado" inundaba el dashboard;
(3) faltaban estados de novedad (sugerida/activa…).
Importantes: Gmail en modo Testing caduca a 7 días; sync por persona no escalable y sin reanudación; emails recibidos/CC
masivos marcaban novedades atendidas; auth solo en middleware; auth de test como puerta trasera; privacidad con IA y dato `salud`;
falta edición en bloque y relevancia por defecto; alcance excesivo sin orden de recorte.
Menores: primer import sin novedades, `cambio_puesto` vs ascenso, formato fecha, zona horaria, Neon vs Supabase, cumpleaños duplicado,
"felicitar" sin definir, unicidad de emails.

**Cambios aplicados**: todos (ver PLAN.md revisión 1): tope ratio=3 + regla dura relevancia ≥ 4; último contacto por defecto = alta o
"aprox."; `estado` de novedad; app Google "In production"; sync por lotes con cursor y presupuesto de tiempo; `cuenta_como_contacto` y
solo enviado/mutuo/manual atienden; `requireOwner()` + `proxy.ts`; auth e2e protegida; IA doble llave sin `salud`; relevancia por
defecto 2 + edición en bloque + búsqueda; fases con "hecho" y orden de recorte; resto de menores.

## Ronda 2 — CAMBIOS NECESARIOS
Confirma resueltos los 17 puntos de la ronda 1 y acepta `claude-opus-5-5` configurable como modelo por defecto.
Nuevos: [IMPORTANTE] `external_id` único global rompía emails a varias personas; [MENOR] fecha aprox. más reciente ignorada;
`mutuo` nunca asignado por Gmail; novedades sugeridas no caducan; redacción del motivo Neon; cascada incompleta.

**Cambios aplicados**: unicidad `(person_id, external_id)` + test; último contacto = max(interacciones, aprox.); `mutuo` solo manual;
sugeridas ocultas a los 45 días; redacción Neon; cascada explícita de las 4 tablas hijas.

## Ronda 3 — APROBADO
Confirma resueltos los 6 puntos de la ronda 2; sin bloqueantes ni importantes. Sugerencia menor aplicada: test de ocultación
de novedades sugeridas > 45 días.

**Resultado**: acuerdo alcanzado en 3 de 10 rondas posibles.
