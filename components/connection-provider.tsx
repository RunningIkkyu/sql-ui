"use client"

import * as React from "react"

import {
  CONNECTIONS_STORAGE_KEY,
  type SavedConnection,
} from "@/lib/connections"

const ACTIVE_KEY = "sqlui-active-connection-id"

type ConnectionContextValue = {
  ready: boolean
  connections: SavedConnection[]
  activeId: string | null
  active: SavedConnection | null
  databaseUrl: string | null
  setActiveId: (id: string | null) => void
  addConnection: (input: Omit<SavedConnection, "id">) => SavedConnection
  updateConnection: (
    id: string,
    patch: Partial<Pick<SavedConnection, "name" | "url">>
  ) => void
  removeConnection: (id: string) => void
}

const ConnectionContext = React.createContext<ConnectionContextValue | null>(
  null
)

function readStoredConnections(): SavedConnection[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(CONNECTIONS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (x): x is SavedConnection =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as SavedConnection).id === "string" &&
        typeof (x as SavedConnection).name === "string" &&
        typeof (x as SavedConnection).url === "string"
    )
  } catch {
    return []
  }
}

function writeStoredConnections(list: SavedConnection[]) {
  localStorage.setItem(CONNECTIONS_STORAGE_KEY, JSON.stringify(list))
}

export function ConnectionProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [ready, setReady] = React.useState(false)
  const [connections, setConnections] = React.useState<SavedConnection[]>([])
  const [activeId, setActiveIdState] = React.useState<string | null>(null)

  React.useEffect(() => {
    const list = readStoredConnections()
    setConnections(list)
    const stored = localStorage.getItem(ACTIVE_KEY)
    const initial =
      stored && list.some((c) => c.id === stored) ? stored : list[0]?.id ?? null
    setActiveIdState(initial)
    setReady(true)
  }, [])

  const setActiveId = React.useCallback((id: string | null) => {
    setActiveIdState(id)
    if (id) localStorage.setItem(ACTIVE_KEY, id)
    else localStorage.removeItem(ACTIVE_KEY)
  }, [])

  const addConnection = React.useCallback(
    (input: Omit<SavedConnection, "id">) => {
      const row: SavedConnection = { id: crypto.randomUUID(), ...input }
      setConnections((prev) => {
        const next = [...prev, row]
        writeStoredConnections(next)
        return next
      })
      setActiveId(row.id)
      return row
    },
    [setActiveId]
  )

  const updateConnection = React.useCallback(
    (id: string, patch: Partial<Pick<SavedConnection, "name" | "url">>) => {
      setConnections((prev) => {
        const next = prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
        writeStoredConnections(next)
        return next
      })
    },
    []
  )

  const removeConnection = React.useCallback((id: string) => {
    setConnections((prev) => {
      const next = prev.filter((c) => c.id !== id)
      writeStoredConnections(next)
      setActiveIdState((active) => {
        if (active !== id) return active
        const first = next[0]?.id ?? null
        if (first) localStorage.setItem(ACTIVE_KEY, first)
        else localStorage.removeItem(ACTIVE_KEY)
        return first
      })
      return next
    })
  }, [])

  const active = connections.find((c) => c.id === activeId) ?? null
  const databaseUrl = active?.url ?? null

  const value = React.useMemo(
    (): ConnectionContextValue => ({
      ready,
      connections,
      activeId,
      active,
      databaseUrl,
      setActiveId,
      addConnection,
      updateConnection,
      removeConnection,
    }),
    [
      ready,
      connections,
      activeId,
      active,
      databaseUrl,
      setActiveId,
      addConnection,
      updateConnection,
      removeConnection,
    ]
  )

  return (
    <ConnectionContext.Provider value={value}>
      {children}
    </ConnectionContext.Provider>
  )
}

export function useConnection() {
  const ctx = React.useContext(ConnectionContext)
  if (!ctx) {
    throw new Error("useConnection must be used within ConnectionProvider")
  }
  return ctx
}
