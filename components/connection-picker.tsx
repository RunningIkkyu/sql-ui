"use client"

import { ChevronDown, Plus, Server, Trash2 } from "lucide-react"
import * as React from "react"

import { useConnection } from "@/components/connection-provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function ConnectionPicker() {
  const {
    ready,
    connections,
    active,
    setActiveId,
    addConnection,
    removeConnection,
  } = useConnection()

  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [url, setUrl] = React.useState("postgresql://")

  function handleAdd() {
    const n = name.trim()
    const u = url.trim()
    if (!n || !u) return
    addConnection({ name: n, url: u })
    setName("")
    setUrl("postgresql://")
    setOpen(false)
  }

  const label = !ready
    ? "Loading…"
    : active
      ? active.name
      : "Select connection"

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-w-[10rem] max-w-[14rem] justify-between gap-2 font-normal"
            disabled={!ready}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Server className="size-3.5 shrink-0 opacity-70" />
              <span className="truncate">{label}</span>
            </span>
            <ChevronDown className="size-3.5 shrink-0 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Saved connections</DropdownMenuLabel>
          {connections.length === 0 ? (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No connections yet. Add one below.
            </div>
          ) : (
            connections.map((c) => (
              <DropdownMenuItem
                key={c.id}
                className="flex items-center justify-between gap-2"
                onSelect={(e) => e.preventDefault()}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-sm"
                  onClick={() => setActiveId(c.id)}
                >
                  {active?.id === c.id ? "✓ " : ""}
                  {c.name}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${c.name}`}
                  onClick={() => removeConnection(c.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={(e) => e.preventDefault()}
            className="p-0"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start px-2 font-normal"
              onClick={() => setOpen(true)}
            >
              <Plus className="size-3.5" />
              Add connection…
            </Button>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add connection</DialogTitle>
            <DialogDescription>
              Connection strings are stored in this browser only (localStorage).
              The server opens the database on your behalf; credentials are not
              written to disk on the server.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-2">
              <Label htmlFor="conn-name">Display name</Label>
              <Input
                id="conn-name"
                placeholder="e.g. Local dev"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="conn-url">Connection URL</Label>
              <Input
                id="conn-url"
                className="font-mono text-xs"
                placeholder="postgresql://user:pass@host:5432/db"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleAdd}
              disabled={!name.trim() || !url.trim()}
            >
              Save &amp; use
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
