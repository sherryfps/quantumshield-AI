import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { readTraffic } from '../utils/format'

const schema = { numeric: ['dur'], categorical: ['proto'], max_batch: 128, max_upload_bytes: 524288 }
const model = { id: 'test:vqc', name: 'Variational Quantum Classifier', track: 'matched', algorithm: 'vqc', run_id: 'test', evaluated: true }
const example = { index: 17, features: { dur: 0.7, proto: 'tcp' }, label: 1, category: 'Generic' }
const prediction = {
  model_id: model.id, algorithm: model.name, track: model.track, classification: 'Normal', label: 0,
  ground_truth: 1, ground_truth_category: 'Generic', replay_index: 17, score: 0.28, threshold: 0.5,
  inference_ms: 2, timing_scope: 'single record', score_kind: 'Uncalibrated sigmoid score', imputed_features: [],
}

function mockApi() {
  const endpoints: Record<string, unknown> = {
    '/api/health': { status: 'ok' },
    '/api/models': [model],
    '/api/replay/samples': [example],
    '/api/features': schema,
    '/api/metrics': [],
    '/api/experiments': [],
    '/api/dataset/summary': {
      status: 'ready', total_records: 1234, predictors: 42, test_overlap_rows: 0,
      training: { records: 1000, labels: { '0': 700, '1': 300 } },
      testing: { records: 234, labels: { '0': 120, '1': 114 }, attacks: {} },
    },
    '/api/predict': prediction,
  }
  const fetch = vi.fn(async (target: string) => {
    const path = target.split('?')[0]
    return endpoints[path] ? Response.json(endpoints[path]) : Response.json({}, { status: 404 })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function open(route = '/') {
  render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>)
  return userEvent.setup()
}

describe('research console', () => {
  it('renders the real API counts and navigates', async () => {
    mockApi()
    const user = open()
    expect(await screen.findByText('1,234')).toBeInTheDocument()
    expect(screen.getByText('API online')).toBeInTheDocument()
    await user.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'About the Research' }))
    expect(screen.getByRole('heading', { name: 'About the Research' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'View measured results' })).toBeVisible()
  })

  it('reports connection failure and retries', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('offline'))
    vi.stubGlobal('fetch', fetch)
    const user = open('/comparison')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not reach the local API')
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    expect(fetch.mock.calls.filter(([url]) => url.includes('/api/metrics'))).toHaveLength(2)
  })

  it('renders prediction separately from the dataset label', async () => {
    const fetch = mockApi()
    const user = open('/detection')
    await screen.findByRole('option', { name: /Row 17/ })
    await user.click(screen.getByRole('button', { name: 'Classify traffic' }))
    expect(await screen.findByRole('heading', { name: 'Normal' })).toBeVisible()
    expect(screen.getByText('Attack · Generic')).toBeVisible()
    expect(screen.getByText('Uncalibrated sigmoid score')).toBeVisible()
    expect(fetch).toHaveBeenCalledWith('/api/predict', expect.objectContaining({
      body: JSON.stringify({ model_id: model.id, replay_index: 17 }),
    }))
  })

  it('validates an invalid manual numeric field locally', async () => {
    const fetch = mockApi()
    const user = open('/detection')
    await user.click(screen.getByRole('button', { name: 'Manual entry' }))
    await user.type(await screen.findByLabelText('dur'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Classify traffic' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a finite numeric value for dur')
    expect(fetch.mock.calls.some(([url]) => url === '/api/predict')).toBe(false)
  })

  it('classifies actual replay indices through the prediction API', async () => {
    mockApi()
    const user = open('/replay')
    const next = await screen.findByRole('button', { name: 'Next record' })
    await screen.findByText('Official test row 17')
    await user.click(next)
    expect(await screen.findByText('Predicted Normal')).toBeVisible()
    expect(screen.getByText('Ground truth Attack')).toBeVisible()
  })

  it('preserves numeric units and represents blank fields as null', () => {
    expect(readTraffic({ dur: '1.2e3' }, schema)).toEqual({ dur: 1200, proto: null })
    expect(() => readTraffic({ dur: 'Infinity' }, schema)).toThrow('finite numeric value')
    expect(() => readTraffic({}, schema)).toThrow('at least one traffic feature')
  })
})
