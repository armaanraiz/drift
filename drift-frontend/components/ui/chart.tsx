"use client"

import * as React from "react"
import * as RechartsPrimitive from "recharts"

import { cn } from "@/lib/utils"

type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    color?: string
  }
>

type ChartContextProps = {
  config: ChartConfig
}

const ChartContext = React.createContext<ChartContextProps | null>(null)

function useChart() {
  const context = React.useContext(ChartContext)
  if (!context) {
    throw new Error("useChart must be used within a <ChartContainer />")
  }
  return context
}

function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"]
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`

  return (
    <ChartContext.Provider value={{ config }}>
      <div className={cn("h-[280px] w-full", className)} data-chart={chartId} {...props}>
        <style
          dangerouslySetInnerHTML={{
            __html: Object.entries(config)
              .map(([key, item]) => `\n[data-chart=${chartId}] .color-${key} { stroke: ${item.color}; fill: ${item.color}; }`)
              .join("\n"),
          }}
        />
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

type ChartTooltipContentProps = {
  active?: boolean
  payload?: Array<{
    dataKey?: string | number
    value?: number | string
  }>
  label?: string | number
  className?: string
}

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
}: ChartTooltipContentProps) {
  const { config } = useChart()
  if (!active || !payload?.length) {
    return null
  }

  return (
    <div className={cn("rounded-xl border border-white/15 bg-[#0f172a]/95 px-3 py-2 text-xs text-white", className)}>
      <p className="mb-1 text-white/60">{label}</p>
      <div className="space-y-1">
        {payload.map((item) => {
          const key = item.dataKey as string
          const itemConfig = config[key]
          return (
            <div className="flex items-center justify-between gap-3" key={key}>
              <span className="text-white/70">{itemConfig?.label ?? key}</span>
              <span className="font-semibold">
                {typeof item.value === "number"
                  ? item.value.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
                  : item.value}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export { ChartContainer, ChartTooltip, ChartTooltipContent }
