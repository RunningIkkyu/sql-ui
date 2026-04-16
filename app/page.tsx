"use client"

import { Database, Star } from "lucide-react"
import Link from "next/link"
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
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const FAVORITES_MAP_KEY = "sqlui-favorites-v2"

type TableRow = {
  schema: string
  name: string
  fullName: string
  rowEstimate: number | null
}

function readFavoritesMap(): Record<string, string[]> {
  if (typeof window === "undefined") return {}
  try {
    const raw = localStorage.getItem(FAVORITES_MAP_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== "object" || parsed === null) return {}
    const out: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
        out[k] = v
      }
    }
    return out
  } catch {
    return {}
  }
}

function getFavoritesForConnection(connectionId: string): string[] {
  return readFavoritesMap()[connectionId] ?? []
}

function saveFavoritesForConnection(connectionId: string, names: string[]) {
  const m = readFavoritesMap()
  m[connectionId] = names
  localStorage.setItem(FAVORITES_MAP_KEY, JSON.stringify(m))
}

export default function DashboardPage() {
  const { ready, databaseUrl, activeId } = useConnection()
  const [tables, setTables] = React.useState<TableRow[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [favorites, setFavorites] = React.useState<string[]>([])

  React.useEffect(() => {
    if (!activeId) {
      setFavorites([])
      return
    }
    setFavorites(getFavoritesForConnection(activeId))
  }, [activeId])

  React.useEffect(() => {
    if (!ready || !databaseUrl) {
      setTables(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch("/api/tables", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ databaseUrl }),
        })
        const data = (await res.json()) as { tables?: TableRow[]; error?: string }
        if (!res.ok) {
          throw new Error(data.error ?? "Failed to load tables")
        }
        if (!cancelled) setTables(data.tables ?? [])
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load tables")
          setTables(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [ready, databaseUrl])

  function toggleFavorite(fullName: string) {
    if (!activeId) return
    setFavorites((prev) => {
      const next = prev.includes(fullName)
        ? prev.filter((x) => x !== fullName)
        : [...prev, fullName]
      saveFavoritesForConnection(activeId, next)
      return next
    })
  }

  const sorted =
    tables?.slice().sort((a, b) => {
      const fa = favorites.includes(a.fullName) ? 0 : 1
      const fb = favorites.includes(b.fullName) ? 0 : 1
      if (fa !== fb) return fa - fb
      return a.fullName.localeCompare(b.fullName)
    }) ?? null

  const showNoConnection = ready && !databaseUrl

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Database
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a saved connection in the header, then browse tables. Favorites
          are stored per connection in this browser only.
        </p>
      </div>

      {showNoConnection ? (
        <Alert>
          <AlertTitle>No connection selected</AlertTitle>
          <AlertDescription>
            Use the connection menu in the header to add a PostgreSQL URL and
            select it.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not connect</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="size-4 opacity-70" />
            Tables
          </CardTitle>
          <CardDescription>
            Row counts are approximate (from PostgreSQL statistics) unless you
            open a table.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {!ready || (databaseUrl && loading) ? (
            <div className="space-y-2 px-4 pb-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : showNoConnection ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              Add a connection to list tables.
            </p>
          ) : sorted && sorted.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              No user tables found (excluding system schemas).
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>Name</TableHead>
                  <TableHead>Schema</TableHead>
                  <TableHead className="text-right">Est. rows</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted?.map((t) => (
                  <TableRow key={t.fullName}>
                    <TableCell className="align-middle">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-amber-500 hover:text-amber-600 dark:text-amber-400"
                        aria-label={
                          favorites.includes(t.fullName)
                            ? "Remove from favorites"
                            : "Add to favorites"
                        }
                        onClick={() => toggleFavorite(t.fullName)}
                      >
                        <Star
                          className="size-4"
                          fill={
                            favorites.includes(t.fullName)
                              ? "currentColor"
                              : "none"
                          }
                        />
                      </Button>
                    </TableCell>
                    <TableCell className="font-mono text-[13px]">
                      <Link
                        href={`/table/${encodeURIComponent(t.fullName)}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {t.fullName}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {t.schema}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-muted-foreground">
                      {t.rowEstimate != null ? (
                        <Badge variant="secondary" className="font-mono">
                          ~{t.rowEstimate.toLocaleString()}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
