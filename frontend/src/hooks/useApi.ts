import { useEffect, useState } from 'react'
import { request } from '../services/api'

export function useApi<T>(path: string | null) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  const key = `${path}:${revision}`
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    request<T>(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ key, data }) },
      error => { if (!controller.signal.aborted) setResult({ key, error: error.message }) },
    )
    return () => controller.abort()
  }, [path, key])
  const current = result.key === key ? result : null
  return { data: current?.data, error: current?.error, loading: Boolean(path && !current), retry: () => setRevision(i => i + 1) }
}
