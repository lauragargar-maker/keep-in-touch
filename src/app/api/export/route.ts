import { NextResponse } from "next/server";
import { currentOwner } from "@/lib/auth/require-owner";
import { getDb } from "@/lib/db/client";
import { exportAll } from "@/lib/db/repo";

export async function GET() {
  if (!(await currentOwner())) return new NextResponse("Unauthorized", { status: 401 });
  const data = await exportAll(await getDb());
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="en-contacto-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
