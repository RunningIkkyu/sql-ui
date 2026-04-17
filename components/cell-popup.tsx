"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { useTheme } from "next-themes"

import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Copy, Wand2, Save } from "lucide-react"

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
})

type CellPopupProps = {
  column: string
  value: unknown
  rowIndex: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave?: (newValue: unknown) => Promise<boolean>
}

export function CellPopup({
  column,
  value,
  rowIndex,
  open,
  onOpenChange,
  onSave,
}: CellPopupProps) {
  const { resolvedTheme } = useTheme()
  const [editValue, setEditValue] = React.useState(() => formatValue(value))
  const [copied, setCopied] = React.useState(false)
  const [saved, setSaved] = React.useState(false)
  const [isSaving, setIsSaving] = React.useState(false)

  React.useEffect(() => {
    setEditValue(formatValue(value))
  }, [value])

  async function copyToClipboard() {
    const text = formatValue(value)
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  function prettifyJson() {
    if (isJson(value)) {
      try {
        const pretty = JSON.stringify(value, null, 2)
        setEditValue(pretty)
      } catch {
        // ignore
      }
    }
  }

  async function handleSave() {
    if (!onSave) return
    let parsedValue: unknown = editValue
    if (isJson(value)) {
      try {
        parsedValue = JSON.parse(editValue)
      } catch {
        parsedValue = editValue
      }
    } else if (typeof value === "number") {
      const num = Number.parseFloat(editValue)
      if (!Number.isNaN(num)) {
        parsedValue = num
      }
    }
    setIsSaving(true)
    const success = await onSave(parsedValue)
    setIsSaving(false)
    if (success) {
      onOpenChange(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
  }

  const isJsonValue = isJson(value)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">Cell Value</DialogTitle>
          <DialogDescription className="text-xs">
            Row {rowIndex + 1} · Column:{" "}
            <span className="font-mono">{column}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="relative min-h-[200px] rounded-md border">
            {isJsonValue ? (
              <MonacoEditor
                height="350px"
                language="json"
                theme={resolvedTheme === "dark" ? "vs-dark" : "vs"}
                value={editValue}
                onChange={(v) => setEditValue(v ?? "")}
                options={{
                  minimap: { enabled: false },
                  fontSize: 12,
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                  wordWrap: "on",
                  automaticLayout: true,
                  tabSize: 2,
                  formatOnPaste: true,
                }}
              />
            ) : (
              <textarea
                className="min-h-[200px] w-full resize-y rounded-md bg-background px-3 py-2 font-mono text-xs ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                spellCheck={false}
              />
            )}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyToClipboard}
              >
                <Copy className="size-3.5" />
                {copied ? "Copied!" : "Copy"}
              </Button>
              {isJsonValue && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={prettifyJson}
                >
                  <Wand2 className="size-3.5" />
                  Prettify
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {isJsonValue
                  ? "JSON"
                  : typeof value === "number"
                    ? "Number"
                    : "Text"}
              </span>
              {onSave && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSave}
                  disabled={isSaving}
                >
                  <Save className="size-3.5" />
                  {isSaving ? "Updating..." : saved ? "Saved!" : "Update"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "object") return JSON.stringify(value, null, 2)
  return String(value)
}

function isJson(value: unknown): boolean {
  return typeof value === "object" && value !== null
}

export type CellState = {
  rowIndex: number
  column: string
  value: unknown
}

type UseCellPopupReturn = {
  selectedCell: CellState | null
  setSelectedCell: (cell: CellState | null) => void
  clearSelection: () => void
  openCellPopup: (cell: CellState) => void
  CellPopupComponent: React.ComponentType
}

type UseCellPopupOptions = {
  onSave?: (
    rowIndex: number,
    column: string,
    newValue: unknown
  ) => Promise<boolean>
}

export function useCellPopup(
  options: UseCellPopupOptions = {}
): UseCellPopupReturn {
  const { onSave } = options
  const [selectedCell, setSelectedCell] = React.useState<CellState | null>(null)
  const [editingCell, setEditingCell] = React.useState<CellState | null>(null)

  const CellPopupComponent = React.useCallback(() => {
    return (
      <CellPopup
        column={editingCell?.column ?? ""}
        value={editingCell?.value ?? null}
        rowIndex={editingCell?.rowIndex ?? 0}
        open={editingCell !== null}
        onOpenChange={(open) => {
          if (!open) setEditingCell(null)
        }}
        onSave={
          onSave && editingCell
            ? async (newValue) => {
                return await onSave(
                  editingCell.rowIndex,
                  editingCell.column,
                  newValue
                )
              }
            : undefined
        }
      />
    )
  }, [editingCell, onSave])

  return {
    selectedCell,
    setSelectedCell,
    clearSelection: () => setSelectedCell(null),
    openCellPopup: (cell: CellState) => {
      setSelectedCell(cell)
      setEditingCell(cell)
    },
    CellPopupComponent,
  }
}

type EditableTableCellProps = Omit<
  React.ComponentProps<"td">,
  "onClick" | "onDoubleClick"
> & {
  column: string
  rowIndex: number
  cellValue: unknown
  align?: "left" | "right" | "center"
  isSelected?: boolean
  onCellClick?: (column: string, rowIndex: number, value: unknown) => void
  onCellDoubleClick?: (column: string, rowIndex: number, value: unknown) => void
}

export function EditableTableCell({
  column,
  rowIndex,
  cellValue,
  align = "left",
  isSelected = false,
  onCellClick,
  onCellDoubleClick,
  className,
  ...props
}: EditableTableCellProps) {
  return (
    <td
      {...props}
      onClick={() => onCellClick?.(column, rowIndex, cellValue)}
      onDoubleClick={() => onCellDoubleClick?.(column, rowIndex, cellValue)}
      className={cn(
        "border border-border/50 px-3 py-2 align-middle text-sm whitespace-nowrap select-none",
        isSelected &&
          "border-primary bg-primary/5 ring-1 ring-primary/50 ring-inset",
        align === "right" && "text-right font-mono tabular-nums",
        align === "center" && "text-center",
        className
      )}
    />
  )
}
