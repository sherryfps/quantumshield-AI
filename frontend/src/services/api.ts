const base = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${base}/api${path}`, options)
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new Error('Could not reach the local API. Check that FastAPI is running.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const issues: { field: string; message: string }[] = body?.error?.issues ?? []
    const details = issues.slice(0, 4).map(issue => `${issue.field}: ${issue.message}`).join(' · ')
    throw new Error([body?.error?.message || `API request failed (HTTP ${response.status}).`, details].filter(Boolean).join(' '))
  }
  if (body === null) throw new Error('The API returned an unreadable response.')
  return body as T
}

export function post<T>(path: string, body: object) {
  return request<T>(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
}
