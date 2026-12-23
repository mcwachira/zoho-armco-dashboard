import { describe, expect, it } from 'vitest'
import { documentRoutePath } from './document-routes'

describe('documentRoutePath', () => {
  it.each([
    ['invoice', '1462401000021687350', '/invoices?id=1462401000021687350'],
    ['credit_note', '1462401000024295095', '/credit-notes?id=1462401000024295095'],
    ['Credit note', 'credit note/1', '/credit-notes?id=credit%20note%2F1'],
  ])('maps %s documents to their canonical Zoho-ID route', (kind, id, expected) => {
    expect(documentRoutePath(kind, id)).toBe(expected)
  })

  it.each([
    ['', 'id'],
    ['unsupported', 'id'],
    ['invoice', ''],
    ['credit_note', '   '],
  ])('rejects missing or unsupported document route inputs: %s / %s', (kind, id) => {
    expect(documentRoutePath(kind, id)).toBeNull()
  })
})
