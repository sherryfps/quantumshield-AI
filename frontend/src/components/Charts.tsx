import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { decimal } from '../utils/format'

export const palette = ['#51e3e7', '#ad92f7', '#6ba5fb', '#f5ad80']
const tooltip = { background: '#101a2c', border: '1px solid #283950', borderRadius: 10, color: '#edf5ff' }
const tick = { fill: '#9aaac1', fontSize: 12 }

export function Bars({ data, format = (value: number) => value.toLocaleString(), horizontal = false }: {
  data: { name: string; value: number; color?: string }[]; format?: (value: number) => string; horizontal?: boolean
}) {
  return <div className="chart" role="img" aria-label={data.map(row => `${row.name}: ${format(row.value)}`).join(', ')}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 12, right: 14, bottom: 4, left: 9 }}>
        <CartesianGrid stroke="#223047" strokeDasharray="3 5" horizontal={!horizontal} vertical={horizontal} />
        {horizontal ? <>
          <XAxis type="number" tick={tick} tickLine={false} axisLine={false} tickFormatter={format} />
          <YAxis dataKey="name" type="category" width={105} tick={tick} tickLine={false} axisLine={false} interval={0} />
        </> : <>
          <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={false} />
          <YAxis tick={tick} tickLine={false} axisLine={false} width={48} tickFormatter={format} />
        </>}
        <Tooltip contentStyle={tooltip} cursor={{ fill: '#29435a33' }} formatter={value => format(Number(value))} />
        <Bar dataKey="value" name="Value" barSize={horizontal ? 12 : 26} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((row, index) => <Cell key={row.name} fill={row.color ?? palette[index % palette.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
}

export function Lines({ series, xLabel, yLabel, unitRange = false }: {
  series: { name: string; values: { x: number; y: number }[] }[]; xLabel: string; yLabel: string; unitRange?: boolean
}) {
  return <>
    <div className="chart" role="img" aria-label={`${yLabel} by ${xLabel}. ${series.map(line => line.name).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart margin={{ top: 12, right: 20, left: 0, bottom: 10 }}>
          <CartesianGrid stroke="#223047" strokeDasharray="3 5" />
          <XAxis dataKey="x" type="number" domain={unitRange ? [0, 1] : ['dataMin', 'dataMax']} tick={tick} />
          <YAxis type="number" domain={unitRange ? [0, 1] : ['auto', 'auto']} tick={tick} width={50} />
          <Tooltip contentStyle={tooltip} formatter={value => decimal(Number(value))} />
          {series.map((line, index) => <Line key={line.name} data={line.values} dataKey="y" name={line.name}
            stroke={palette[index % palette.length]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="chart-key"><span>{xLabel}</span>{series.map((line, index) => <span key={line.name}>
      <i style={{ background: palette[index % palette.length] }} />{line.name}
    </span>)}</div>
  </>
}
