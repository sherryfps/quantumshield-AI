import type { FeatureSchema, Traffic, Track } from '../types/api'

export const count = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString('en-US')
export const percent = (value: number | null | undefined) => value == null ? '—' : `${(value * 100).toFixed(1)}%`
export const decimal = (value: number | null | undefined, digits = 3) => value == null ? '—' : value.toFixed(digits)
export const trackName = (track: Track) => track === 'matched' ? 'Matched features' : 'Full features'
export const labelName = (label: number) => label === 1 ? 'Attack' : 'Normal'

export function readTraffic(values: Record<string, string>, schema: FeatureSchema): Traffic {
  const result: Traffic = {}
  const categorical = new Set(schema.categorical)
  for (const field of [...schema.categorical, ...schema.numeric]) {
    const value = values[field]?.trim() ?? ''
    if (!value) {
      result[field] = null
      continue
    }
    if (categorical.has(field)) {
      if (!/^[a-z0-9_.-]{1,64}$/i.test(value)) throw new Error(`Enter a valid value for ${field}.`)
      result[field] = value
    } else {
      const number = Number(value)
      if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(value) || !Number.isFinite(number) || Math.abs(number) > 1e18) {
        throw new Error(`Enter a finite numeric value for ${field}.`)
      }
      result[field] = number
    }
  }
  if (Object.values(result).every(value => value === null)) throw new Error('Enter at least one traffic feature.')
  return result
}
