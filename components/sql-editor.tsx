"use client"

import type { OnMount } from "@monaco-editor/react"
import dynamic from "next/dynamic"
import * as React from "react"

import { Skeleton } from "@/components/ui/skeleton"

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <Skeleton className="h-[360px] w-full rounded-lg" />,
})

type SqlEditorProps = {
  value: string
  onChange: (value: string) => void
  theme: "vs-dark" | "light"
  height?: number
  /** Fired on ⌘/Ctrl+Enter when the editor is focused */
  onRun?: () => void
}

export function SqlEditor({
  value,
  onChange,
  theme,
  height = 360,
  onRun,
}: SqlEditorProps) {
  const onRunRef = React.useRef(onRun)
  React.useEffect(() => {
    onRunRef.current = onRun
  }, [onRun])

  const handleMount = React.useCallback<OnMount>((editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current?.()
    })
  }, [])

  return (
    <div className="overflow-hidden rounded-lg border border-border ring-1 ring-foreground/5">
      <MonacoEditor
        height={height}
        defaultLanguage="sql"
        value={value}
        theme={theme}
        onChange={(v) => onChange(v ?? "")}
        onMount={onRun ? handleMount : undefined}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          fontFamily: "var(--font-mono), ui-monospace, monospace",
          wordWrap: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          padding: { top: 12, bottom: 12 },
        }}
      />
    </div>
  )
}
