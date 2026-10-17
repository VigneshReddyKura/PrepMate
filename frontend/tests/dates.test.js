import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSavedTimestamp, formatSavedDateTime } from '../src/dates.js'

test('legacy timestamp is interpreted as UTC rather than browser local time', () => {
  assert.equal(parseSavedTimestamp('2026-10-15T13:50:24.512818').toISOString(), '2026-10-15T13:50:24.512Z')
  assert.equal(formatSavedDateTime('2026-10-15T13:50:24.512818', 'Asia/Kolkata'), '15 Oct 2026 · 7:20 pm')
})

test('explicit offsets preserve the same instant without double conversion', () => {
  for (const value of ['2026-10-15T13:50:24Z', '2026-10-15T19:20:24+05:30']) {
    assert.equal(formatSavedDateTime(value, 'Asia/Kolkata'), '15 Oct 2026 · 7:20 pm')
  }
})

test('conversion correctly handles crossing midnight', () => {
  assert.equal(formatSavedDateTime('2026-10-15T22:45:00', 'Asia/Kolkata'), '16 Oct 2026 · 4:15 am')
  assert.equal(formatSavedDateTime('2026-10-15T02:00:00Z', 'America/Los_Angeles'), '14 Oct 2026 · 7:00 pm')
})

test('missing or invalid timestamps never turn into invented dates', () => {
  for (const value of [undefined, null, '', 'invalid', '2026-10-15', '2026-99-99T99:00:00']) {
    assert.equal(formatSavedDateTime(value, 'Asia/Kolkata'), null)
  }
})
