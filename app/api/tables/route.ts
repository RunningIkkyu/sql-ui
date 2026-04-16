import { NextResponse } from "next/server"

import { normalizeDatabaseUrl } from "@/lib/db"
import { listTables } from "@/lib/query"

export const runtime = "nodejs"

type Body = {
  databaseUrl?: string
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body
    const databaseUrl =
      typeof body.databaseUrl === "string" ? body.databaseUrl : ""
    normalizeDatabaseUrl(databaseUrl)
    const tables = await listTables(databaseUrl)
    return NextResponse.json({ tables })
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error"
    const status =
      message.includes("databaseUrl") || message.includes("postgres")
        ? 400
        : 500
    return NextResponse.json({ error: message }, { status })
  }
}
