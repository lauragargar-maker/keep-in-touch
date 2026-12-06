/** Datos de ejemplo para probar la app en local (PGlite en .data/ o DATABASE_URL). Uso: npm run db:seed */
import { getDb } from "../src/lib/db/client";
import { addInteraction, addSnapshot, addUpdate, createPerson } from "../src/lib/db/repo";
import { people } from "../src/lib/db/schema";

const db = await getDb();
if ((await db.select().from(people)).length > 0) {
  console.log("La BD ya tiene datos; no siembro nada.");
  process.exit(0);
}
const ago = (d: number) => new Date(Date.now() - d * 86_400_000);

const ana = await createPerson(db, { name: "Ana García", relevance: 5, company: "Google", position: "Product Lead", city: "Madrid", emails: ["ana.garcia@example.com"], linkedinUrl: "linkedin.com/in/ana-garcia-ejemplo", tags: ["Ex-Acme", "mentora"], notes: "Dos hijos (Leo y Vera). Le encanta correr maratones.", birthdayMonth: new Date().getMonth() + 1, birthdayDay: Math.min(28, new Date().getDate() + 5) });
await addInteraction(db, { personId: ana.id, date: ago(52), channel: "llamada", direction: "mutuo", summary: "Hablamos de su posible cambio de trabajo", source: "manual" });
await addUpdate(db, { personId: ana.id, date: ago(3), type: "cambio_trabajo", title: "Nuevo trabajo en Google", detail: "Antes: PM en Acme.", importance: 3, source: "linkedin_csv" });
await addSnapshot(db, ana.id, "Google", "Product Lead");

const luis = await createPerson(db, { name: "Luis Pérez", relevance: 4, company: "Acme", position: "Engineering Manager", emails: ["luis.perez@example.com"], tags: ["Ex-Acme"] });
await addInteraction(db, { personId: luis.id, date: ago(75), channel: "email", direction: "enviado", summary: "Re: café en enero", source: "manual" });

const marta = await createPerson(db, { name: "Marta Ruiz", relevance: 3, company: "Startup S.L.", position: "Head of Design", tags: ["Ex-Acme"] });
await addInteraction(db, { personId: marta.id, date: ago(20), channel: "en_persona", direction: "mutuo", summary: "Comida en Lavapiés", source: "manual" });
await addUpdate(db, { personId: marta.id, date: ago(6), type: "hijo", title: "Ha tenido un bebé", detail: "Nació Lucía 👶", importance: 3, source: "manual" });

const pedro = await createPerson(db, { name: "Pedro Sánchez Gil", relevance: 2, company: "Telefónica", position: "Data Scientist", approxLastContact: ago(400), tags: ["Ex-Telefónica"] });
await addUpdate(db, { personId: pedro.id, date: ago(2), type: "logro", title: "Ha publicado un libro", detail: "Detectado en email: «Mi libro ya está a la venta»", importance: 1, source: "gmail", status: "sugerida" });

const carmen = await createPerson(db, { name: "Carmen López", relevance: 5, company: "BBVA", position: "CTO", approxLastContact: ago(10), tags: ["Ex-BBVA"] });
await addInteraction(db, { personId: carmen.id, date: ago(10), channel: "videollamada", direction: "mutuo", source: "manual" });

await createPerson(db, { name: "Javier Moreno", relevance: 1, company: "Freelance", position: "Consultor", approxLastContact: ago(200) });
console.log("Datos de ejemplo creados ✓");
process.exit(0);
