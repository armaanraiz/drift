"use client"

type SparklineProps = {
  values: number[]
  height?: number
  stroke?: string
  fill?: string
  className?: string
}

export function Sparkline({
  values,
  height = 72,
  stroke = "#7dd3fc",
  fill = "rgba(125, 211, 252, 0.18)",
  className = "",
}: SparklineProps) {
  if (values.length === 0) {
    return <div className={`w-full ${className}`} style={{ height }} />
  }

  const width = 320
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1

  const points = values
    .map((value, index) => {
      const x = (index / Math.max(values.length - 1, 1)) * width
      const y = height - ((value - min) / range) * (height - 10) - 5
      return `${x},${y}`
    })
    .join(" ")

  const areaPoints = `0,${height} ${points} ${width},${height}`

  return (
    <svg className={`w-full ${className}`} preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
      <polyline fill={fill} points={areaPoints} />
      <polyline
        fill="none"
        points={points}
        stroke={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </svg>
  )
}
