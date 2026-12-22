import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { GatewayDependencies } from './dashboard-gateway'
import { handleDashboardRequest } from './dashboard-gateway'
import type { DashboardSession } from './auth'

const fixture = JSON.parse(
  readFileSync(
    new URL(
      '../../src/features/api/__fixtures__/fiscalization-queue-response.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as unknown

function responseMock() {
  let statusCode = 200
  let body: unknown
  const headers: Record<string, string> = {}
  const response = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value
      return response
    },
    status(value: number) {
      statusCode = value
      return response
    },
    json(value: unknown) {
      body = value
    },
  }
  return { response, headers, status: () => statusCode, body: () => body }
}

const viewer: DashboardSession = {
  email: 'viewer@example.test',
  role: 'viewer',
  expiresAt: Date.now() + 60_000,
}
const request = (method: string, url: string) => ({ method, url, headers: {} }) as never
const env = {
  DASHBOARD_UPSTREAM_BASE_URL: 'https://gateway.example.test',
  DASHBOARD_UPSTREAM_TOKEN: 'synthetic-dashboard-read-token',
}

function dependencies(overrides: Partial<GatewayDependencies> = {}): GatewayDependencies {
  return { authorize: () => viewer, fetch: vi.fn(), env, ...overrides }
}

describe('fiscalization queue Dashboard BFF integration', () => {
  it('forwards only the bounded GET contract and validates the response', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(fixture), {
        headers: { 'content-type': 'application/json', 'x-request-id': 'queue-upstream-1' },
      }),
    )
    const result = responseMock()
    await handleDashboardRequest(
      request('GET', '/api/dashboard/fiscalization-queue?page=1&pageSize=20'),
      result.response as never,
      dependencies({ fetch }),
    )
    expect(result.status()).toBe(200)
    expect(result.headers['cache-control']).toBe('no-store')
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://gateway.example.test/api/dashboard/fiscalization-queue?page=1&pageSize=20'),
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer synthetic-dashboard-read-token',
          'X-Request-ID': expect.any(String),
        }),
      }),
    )
    expect(JSON.stringify(result.body())).not.toContain('synthetic-dashboard-read-token')
  })

  it.each([
    '/api/dashboard/fiscalization-queue?page=0',
    '/api/dashboard/fiscalization-queue?pageSize=21',
    '/api/dashboard/fiscalization-queue?page=1&page=2',
    '/api/dashboard/fiscalization-queue?documentType=invoice',
  ])('rejects invalid queue query %s before an upstream call', async (url) => {
    const fetch = vi.fn()
    const result = responseMock()
    await handleDashboardRequest(
      request('GET', url),
      result.response as never,
      dependencies({ fetch }),
    )
    expect(result.status()).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects unauthorized reads and all non-GET queue operations', async () => {
    const fetch = vi.fn()
    const authorize: GatewayDependencies['authorize'] = (_req, res) => {
      res.status(403).json({ error: { code: 'forbidden' } })
      return null
    }
    const denied = responseMock()
    await handleDashboardRequest(
      request('GET', '/api/dashboard/fiscalization-queue'),
      denied.response as never,
      dependencies({ authorize, fetch }),
    )
    expect(denied.status()).toBe(403)
    const mutation = responseMock()
    await handleDashboardRequest(
      request('POST', '/api/dashboard/fiscalization-queue'),
      mutation.response as never,
      dependencies({ fetch }),
    )
    expect(mutation.status()).toBe(405)
    expect(mutation.headers.allow).toBe('GET')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not turn a malformed response or sensitive sentinel into queue data', async () => {
    const payload = {
      ...(fixture as object),
      items: [{ ...(fixture as { items: object[] }).items[0], customerPin: 'private-sentinel' }],
    }
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload)))
    const result = responseMock()
    await handleDashboardRequest(
      request('GET', '/api/dashboard/fiscalization-queue'),
      result.response as never,
      dependencies({ fetch }),
    )
    expect(result.status()).toBe(502)
    expect(JSON.stringify(result.body())).not.toContain('private-sentinel')
  })
})
