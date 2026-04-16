import { NextResponse } from "next/server"

import { normalizeDatabaseUrl } from "@/lib/db"
import { executeSql } from "@/lib/query"

export const runtime = "nodejs"

type Body = {
  sql?: string
  allowUnsafe?: boolean
  databaseUrl?: string
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Body
    const databaseUrl =
      typeof body.databaseUrl === "string" ? body.databaseUrl : ""
    const sql = typeof body.sql === "string" ? body.sql : ""
    const allowUnsafe = Boolean(body.allowUnsafe)
    normalizeDatabaseUrl(databaseUrl)
    if (!sql.trim()) {
      return NextResponse.json(
        { error: "Request body must include a non-empty sql string." },
        { status: 400 }
      )
    }

    const result = await executeSql(databaseUrl, sql, { allowUnsafe })
    return NextResponse.json(result)
  } catch (e) {
    const err = e as Error & { code?: string }
    if (err.code === "SQL_GUARD") {
      return NextResponse.json(
        { error: err.message, code: "SQL_GUARD" },
        { status: 403 }
      )
    }
    const message = err instanceof Error ? err.message : "Unknown error"
    if (message.includes("databaseUrl") || message.includes("postgres")) {
      return NextResponse.json({ error: message }, { status: 400 })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
