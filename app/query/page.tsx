"use client"

import { History } from "lucide-react"
import * as React from "react"
import { useTheme } from "next-themes"

import { useConnection } from "@/components/connection-provider"
import { SqlEditor } from "@/components/sql-editor"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EditableTableCell, useCellPopup } from "@/components/cell-popup"

const HISTORY_MAP_KEY = "sqlui-query-history-v2"
const MAX_HISTORY = 40

type HistoryItem = { sql: string; at: number }

function readHistoryMap(): Record<string, HistoryItem[]> {
  if (typeof window === "undefined") return {}
  try {
    const raw = localStorage.getItem(HISTORY_MAP_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== "object" || parsed === null) return {}
    const out: Record<string, HistoryItem[]> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (!Array.isArray(v)) continue
      const items = v.filter(
        (x): x is HistoryItem =>
          typeof x === "object" &&
          x !== null &&
          typeof (x as HistoryItem).sql === "string" &&
          typeof (x as HistoryItem).at === "number"
      )
      out[k] = items.slice(0, MAX_HISTORY)
    }
    return out
  } catch {
    return {}
  }
}

function readHistoryFor(connectionId: string): HistoryItem[] {
  return readHistoryMap()[connectionId] ?? []
}

function pushHistory(connectionId: string, sql: string) {
  const trimmed = sql.trim()
  if (!trimmed) return
  const m = readHistoryMap()
  const prev = (m[connectionId] ?? []).filter((h) => h.sql.trim() !== trimmed)
  m[connectionId] = [{ sql: trimmed, at: Date.now() }, ...prev].slice(
    0,
    MAX_HISTORY
  )
  localStorage.setItem(HISTORY_MAP_KEY, JSON.stringify(m))
}

type QueryResult = {
  rows: Record<string, unknown>[]
  fields: { name: string }[]
  rowCount: number
  executionMs: number
  warnings: string[]
}

export default function QueryPage() {
  const { resolvedTheme } = useTheme()
  const { ready, databaseUrl, activeId } = useConnection()
  const [sql, setSql] = React.useState("SELECT 1 AS one;")
  const [allowUnsafe, setAllowUnsafe] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<QueryResult | null>(null)
  const [history, setHistory] = React.useState<HistoryItem[]>([])
  const [historyOpen, setHistoryOpen] = React.useState(false)
  const runningRef = React.useRef(false)

  React.useEffect(() => {
    if (!activeId) {
      setHistory([])
      return
    }
    setHistory(readHistoryFor(activeId))
  }, [activeId])

  const editorTheme = resolvedTheme === "dark" ? "vs-dark" : "light"

  async function run() {
    if (!databaseUrl || loading || runningRef.current) return
    runningRef.current = true
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql, allowUnsafe, databaseUrl }),
      })
      const data = (await res.json()) as QueryResult & { error?: string }
      if (!res.ok) {
        throw new Error(data.error ?? "Query failed")
      }
      setResult(data)
      if (activeId) {
        pushHistory(activeId, sql)
        setHistory(readHistoryFor(activeId))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Query failed")
    } finally {
      runningRef.current = false
      setLoading(false)
    }
  }

  async function copyJson() {
    if (!result?.rows?.length) return
    await navigator.clipboard.writeText(JSON.stringify(result.rows, null, 2))
  }

  const columns =
    result?.fields?.length && result.fields.some((f) => f.name)
      ? result.fields.map((f) => f.name)
      : result?.rows?.[0]
        ? Object.keys(result.rows[0])
        : []

  const { selectedCell, setSelectedCell, openCellPopup, CellPopupComponent } =
    useCellPopup({
      onSave: async (rowIndex, column, newValue) => {
        console.log("Update cell:", { rowIndex, column, newValue })
        return true
      },
    })

  const getCellKey = (rowIndex: number, column: string) =>
    `${rowIndex}-${column}`
  const selectedKey = selectedCell
    ? getCellKey(selectedCell.rowIndex, selectedCell.column)
    : null

  const showNoConnection = ready && !databaseUrl

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            SQL query
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Runs on the server using your selected connection. Destructive
            keywords are blocked unless you allow unsafe execution.
          </p>
        </div>
        {activeId ? (
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={history.length === 0}
                className="shrink-0 gap-2 self-start sm:self-auto"
              >
                <History className="size-4 opacity-70" />
                Recent history
                {history.length > 0 ? (
                  <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {history.length}
                  </span>
                ) : null}
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                  <History className="size-4 opacity-70" />
                  Recent history
                </SheetTitle>
                <SheetDescription>
                  Stored locally per connection in your browser. Click a query
                  to load it into the editor.
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
                <div className="space-y-2">
                  {history.map((h) => (
                    <div key={h.at} className="flex gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-auto max-w-full flex-1 justify-start font-mono text-xs break-all whitespace-normal"
                        onClick={() => {
                          setSql(h.sql)
                          setHistoryOpen(false)
                        }}
                      >
                        {h.sql.length > 120 ? `${h.sql.slice(0, 120)}…` : h.sql}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        ) : null}
      </div>

      {showNoConnection ? (
        <Alert>
          <AlertTitle>No connection selected</AlertTitle>
          <AlertDescription>
            Add and select a PostgreSQL connection in the header before running
            queries.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Editor</CardTitle>
          <CardDescription>
            SELECT is supported first-class; other statements run with warnings.
            Press{" "}
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
              ⌘/Ctrl
            </kbd>{" "}
            +{" "}
            <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
              Enter
            </kbd>{" "}
            in the editor to run.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SqlEditor
            value={sql}
            onChange={setSql}
            theme={editorTheme}
            onRun={() => void run()}
          />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Checkbox
                id="unsafe"
                checked={allowUnsafe}
                onCheckedChange={(v) => setAllowUnsafe(Boolean(v))}
              />
              <Label htmlFor="unsafe" className="cursor-pointer font-normal">
                Allow unsafe (DROP / DELETE / UPDATE / ALTER / TRUNCATE)
              </Label>
            </div>
            <Button
              type="button"
              onClick={() => void run()}
              disabled={loading || !databaseUrl}
            >
              {loading ? "Running…" : "Run query"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Query error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {result?.warnings?.length ? (
        <Alert>
          <AlertTitle>Warnings</AlertTitle>
          <AlertDescription>
            <ul className="list-inside list-disc space-y-1">
              {result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Result</CardTitle>
              <CardDescription>
                {result.rowCount} row(s) · {result.executionMs} ms
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyJson()}
              disabled={!result.rows?.length}
            >
              Copy rows as JSON
            </Button>
          </CardHeader>
          <Separator />
          <CardContent className="px-0 pt-4">
            {loading ? (
              <div className="space-y-2 px-4">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : !result.rows?.length ? (
              <p className="px-4 text-sm text-muted-foreground">
                No rows returned.
              </p>
            ) : (
              <div className="max-w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {columns.map((c) => (
                        <TableHead key={c}>{c}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.rows.map((row, i) => (
                      <TableRow key={i}>
                        {columns.map((c) => (
                          <EditableTableCell
                            key={c}
                            column={c}
                            rowIndex={i}
                            cellValue={row[c]}
                            isSelected={selectedKey === getCellKey(i, c)}
                            onCellClick={(col, rowIndex, value) => {
                              void setSelectedCell({
                                rowIndex,
                                column: col,
                                value,
                              })
                            }}
                            onCellDoubleClick={(col, rowIndex, value) => {
                              openCellPopup({ rowIndex, column: col, value })
                            }}
                            className="max-w-[12rem] cursor-default truncate font-mono text-xs"
                            title={String(row[c] ?? "")}
                          >
                            {formatCell(row[c])}
                          </EditableTableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
          <CardFooter className="text-xs text-muted-foreground">
            Large values may be truncated for display.
          </CardFooter>
        </Card>
      ) : null}
      <CellPopupComponent />
    </div>
  )
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
