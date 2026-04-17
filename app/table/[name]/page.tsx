"use client"

import { Copy } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import * as React from "react"

import { useConnection } from "@/components/connection-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EditableTableCell } from "@/components/cell-popup"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Trash } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCellPopup } from "@/components/cell-popup"

type Column = {
  name: string
  dataType: string
  isNullable: boolean
  default: string | null
}

type TablePayload = {
  fullName: string
  columns: Column[]
  totalRows: number
  limit: number
  offset: number
  rows: Record<string, unknown>[]
  error?: string
}

const PAGE_SIZE = 50

export default function TableViewerPage() {
  const { ready, databaseUrl } = useConnection()
  const params = useParams<{ name: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawName = params.name
  const decoded = typeof rawName === "string" ? decodeURIComponent(rawName) : ""

  const offset = Math.max(
    0,
    Number.parseInt(searchParams.get("offset") ?? "0", 10) || 0
  )

  const [data, setData] = React.useState<TablePayload | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [filter, setFilter] = React.useState("")

  const columnNames = React.useMemo(() => {
    if (data?.columns?.length) return data.columns.map((c) => c.name)
    const first = data?.rows?.[0]
    if (!first) return []
    return Object.keys(first)
  }, [data])

  const [updateError, setUpdateError] = React.useState<{
    message: string
    sql: string
  } | null>(null)
  const loadRef = React.useRef<() => void>(() => {})
  const [deleteTarget, setDeleteTarget] = React.useState<null | {
    row: Record<string, unknown>
  }>(null)

  async function handleCellUpdate(
    rowIndex: number,
    column: string,
    newValue: unknown
  ): Promise<boolean> {
    if (!databaseUrl || !data) return false
    const rowData = data.rows[rowIndex]
    if (!rowData) return false

    try {
      setUpdateError(null)
      const res = await fetch("/api/cell", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          databaseUrl,
          table: decoded,
          column,
          value: newValue,
          rowData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setUpdateError({
          message: json.error ?? "Failed to update cell",
          sql: json.sql ?? "",
        })
        return false
      }
      loadRef.current()
      return true
    } catch (e) {
      setUpdateError({
        message: e instanceof Error ? e.message : "Failed to update cell",
        sql: "",
      })
      return false
    }
  }

  async function handleDeleteRow(row: Record<string, unknown>) {
    if (!databaseUrl) return
    // optimistic UI
    const prev = data
    if (data) {
      const nextRows = data.rows.filter((r) => r !== row)
      setData({
        ...data,
        rows: nextRows,
        totalRows: Math.max(0, data.totalRows - 1),
      })
    }
    try {
      const res = await fetch("/api/row", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ databaseUrl, table: decoded, rowData: row }),
      })
      const json = await res.json()
      if (!res.ok) {
        if (prev) setData(prev)
        setUpdateError({
          message: json.error ?? "Delete failed",
          sql: json.sql ?? "",
        })
        return
      }
      loadRef.current()
    } catch {
      if (prev) setData(prev)
      setUpdateError({ message: "Delete failed", sql: "" })
    }
  }

  const { selectedCell, setSelectedCell, openCellPopup, CellPopupComponent } =
    useCellPopup({
      onSave: handleCellUpdate,
    })

  const getCellKey = (rowIndex: number, column: string) =>
    `${rowIndex}-${column}`
  const selectedKey = selectedCell
    ? getCellKey(selectedCell.rowIndex, selectedCell.column)
    : null

  React.useEffect(() => {
    if (!decoded || !ready) return
    if (!databaseUrl) {
      setLoading(false)
      setData(null)
      setError(null)
      return
    }
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch("/api/table", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            databaseUrl,
            name: decoded,
            limit: PAGE_SIZE,
            offset,
          }),
        })
        const json = (await res.json()) as TablePayload & { error?: string }
        if (!res.ok) {
          throw new Error(json.error ?? "Failed to load table")
        }
        if (!cancelled) setData(json)
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load table")
          setData(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadRef.current = load
    void load()
    return () => {
      cancelled = true
    }
  }, [decoded, offset, databaseUrl, ready])

  const filteredRows = React.useMemo(() => {
    const rows = data?.rows ?? []
    const q = filter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) =>
      Object.values(row).some((cell) =>
        String(cell ?? "")
          .toLowerCase()
          .includes(q)
      )
    )
  }, [data?.rows, filter])

  function setPage(nextOffset: number) {
    const sp = new URLSearchParams(searchParams.toString())
    sp.set("offset", String(Math.max(0, nextOffset)))
    router.push(`/table/${encodeURIComponent(decoded)}?${sp.toString()}`)
  }

  async function copyRowsJson() {
    const text = JSON.stringify(filteredRows, null, 2)
    await navigator.clipboard.writeText(text)
  }

  const hasNext =
    data && data.offset + data.limit < data.totalRows ? true : false
  const hasPrev = offset > 0

  const showNoConnection = ready && !databaseUrl

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-semibold tracking-tight">
            Table
          </h1>
          <p className="font-mono text-sm text-muted-foreground">{decoded}</p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/">← All tables</Link>
        </Button>
      </div>

      {showNoConnection ? (
        <Alert>
          <AlertTitle>No connection selected</AlertTitle>
          <AlertDescription>
            Select a saved connection in the header to load this table.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {updateError ? (
        <Alert variant="destructive">
          <AlertTitle>Update failed</AlertTitle>
          <AlertDescription className="space-y-2">
            <div>{updateError.message}</div>
            {updateError.sql && (
              <div className="rounded bg-destructive/10 p-2 font-mono text-xs break-all">
                {updateError.sql}
              </div>
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="data" className="gap-4">
        <TabsList>
          <TabsTrigger value="data">Data</TabsTrigger>
          <TabsTrigger value="schema">Schema</TabsTrigger>
        </TabsList>

        <TabsContent value="data">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <CardTitle className="text-base">Rows</CardTitle>
                <CardDescription>
                  {loading ? (
                    "Loading…"
                  ) : data ? (
                    <>
                      Showing{" "}
                      <span className="font-mono">
                        {data.offset + 1}–
                        {Math.min(data.offset + data.limit, data.totalRows)}
                      </span>{" "}
                      of{" "}
                      <span className="font-mono">
                        {data.totalRows.toLocaleString()}
                      </span>
                    </>
                  ) : null}
                </CardDescription>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <Input
                  placeholder="Filter current page…"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="sm:w-56"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void copyRowsJson()}
                  disabled={!filteredRows.length}
                >
                  <Copy className="size-4" />
                  Copy JSON
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-4">
              {loading ? (
                <div className="space-y-2 px-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </div>
              ) : !data?.rows?.length ? (
                <p className="px-4 text-sm text-muted-foreground">No rows.</p>
              ) : (
                <div className="max-w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {columnNames.map((col) => (
                          <TableHead key={col}>{col}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRows.map((row, i) => (
                        <ContextMenu key={i}>
                          <ContextMenuTrigger asChild>
                            <TableRow>
                              {columnNames.map((col) => (
                                <EditableTableCell
                                  key={col}
                                  column={col}
                                  rowIndex={i}
                                  cellValue={row[col]}
                                  isSelected={
                                    selectedKey === getCellKey(i, col)
                                  }
                                  onCellClick={(col, rowIndex, value) => {
                                    void setSelectedCell({
                                      rowIndex,
                                      column: col,
                                      value,
                                    })
                                  }}
                                  onCellDoubleClick={(col, rowIndex, value) => {
                                    openCellPopup({
                                      rowIndex,
                                      column: col,
                                      value,
                                    })
                                  }}
                                  className="max-w-[12rem] cursor-default truncate font-mono text-xs"
                                  title={String(row[col] ?? "")}
                                >
                                  {formatCell(row[col])}
                                </EditableTableCell>
                              ))}
                            </TableRow>
                          </ContextMenuTrigger>
                          <ContextMenuContent>
                            <ContextMenuItem
                              className="text-red-600 focus:text-red-600"
                              onClick={() => setDeleteTarget({ row })}
                            >
                              <Trash className="mr-2 size-4" />
                              Delete row
                            </ContextMenuItem>
                          </ContextMenuContent>
                        </ContextMenu>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-4">
                <div className="text-xs text-muted-foreground">
                  Filter applies to the current page only.
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!hasPrev || loading || showNoConnection}
                    onClick={() => setPage(offset - PAGE_SIZE)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!hasNext || loading || showNoConnection}
                    onClick={() => setPage(offset + PAGE_SIZE)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="schema">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Columns</CardTitle>
              <CardDescription>
                Column metadata from{" "}
                <span className="font-mono">information_schema</span>.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-4">
              {loading ? (
                <div className="space-y-2 px-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-8 w-full" />
                  ))}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Column</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Nullable</TableHead>
                      <TableHead>Default</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(data?.columns ?? []).map((c) => (
                      <TableRow key={c.name}>
                        <TableCell className="font-mono text-xs">
                          {c.name}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {c.dataType}
                        </TableCell>
                        <TableCell>
                          {c.isNullable ? (
                            <Badge variant="secondary">YES</Badge>
                          ) : (
                            <Badge variant="outline">NO</Badge>
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs truncate font-mono text-xs text-muted-foreground">
                          {c.default ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <CellPopupComponent />

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={() => setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete row?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (deleteTarget) {
                  handleDeleteRow(deleteTarget.row)
                  setDeleteTarget(null)
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
