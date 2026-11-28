import test from 'node:test'
import assert from 'node:assert/strict'
import { apiPath, duration, filtersToParams, funnelSteps, noShowRate, parseFilters, presetRange, rate, selectView, validRange } from '../src/components/mbaSales/mbaSalesModel.js'
import { buildMbaSalesReport } from '../src/utils/mbaSalesExport.js'

const P1 = '0a000000-0000-4000-8000-000000000001', P2 = 'f0000000-0000-4000-8000-000000000002'
const metrics = (n = 1) => ({
  leadsReceived: { leads: n, deals: n, imported: 0 },
  leadsContacted: { leads: n, byMove: n, byCall: 0, newLeads: { received: n, contacted: n }, firstAttempt: { n, medianMinutes: 30, p90Minutes: 45 } },
  calls: { attempted: n, answered: n, connected: n, minutes: n, linked: 0, byStatus: { done: n } },
  meetings: { scheduled: n, held: n, noShow: 0, withoutOutcome: 0, pending: 0, unscheduled: 0 },
  sales: { won: n, valueCents: 100 * n, valueMissing: 0 },
})

test('period presets follow Sao Paulo calendar days, including month and year turns', () => {
  assert.deepEqual(presetRange('hoje', '2026-11-27'), { from: '2026-11-27', to: '2026-11-27' })
  assert.deepEqual(presetRange('7d', '2026-11-03'), { from: '2026-10-28', to: '2026-11-03' })
  assert.deepEqual(presetRange('30d', '2026-03-01'), { from: '2026-01-31', to: '2026-03-01' })
  assert.deepEqual(presetRange('mes', '2026-11-27'), { from: '2026-11-01', to: '2026-11-27' })
  assert.deepEqual(presetRange('mes-anterior', '2026-01-15'), { from: '2025-12-01', to: '2025-12-31' })
  assert.deepEqual(presetRange('mes-anterior', '2028-03-10'), { from: '2028-02-01', to: '2028-02-29' })
})

test('a custom period ends today or before and spans at most 366 days', () => {
  assert.equal(validRange({ from: '2025-11-27', to: '2026-11-27' }, '2026-11-27'), true)
  for (const range of [{ from: '2025-11-26', to: '2026-11-27' }, { from: '2026-11-27', to: '2026-11-28' }, { from: '2026-11-20', to: '2026-11-19' },
    { from: '2026-02-30', to: '2026-03-01' }, { from: '2019-12-31', to: '2020-01-02' }, { from: null, to: '2026-11-27' }]) {
    assert.equal(validRange(range, '2026-11-27'), false, JSON.stringify(range))
  }
})

test('filters round-trip through the URL and invalid ones fall back to the current month', () => {
  const filters = { preset: 'personalizado', from: '2026-11-01', to: '2026-11-15', pipelines: [P1, P2], person: 'p1' }
  const params = new URLSearchParams(filtersToParams(filters))
  assert.deepEqual(parseFilters(params, '2026-11-27'), filters)
  assert.equal(apiPath(filters), `/sales-panels/mba?from=2026-11-01&to=2026-11-15&pipelineIds=${P1}%2C${P2}`)
  assert.deepEqual(parseFilters(new URLSearchParams('periodo=personalizado&de=2026-12-01&ate=2026-12-02&funis=abc'), '2026-11-27'),
    { preset: 'mes', from: '2026-11-01', to: '2026-11-27', pipelines: null, person: '' })
  assert.equal(new URLSearchParams(filtersToParams({ preset: 'mes', from: '2026-11-01', to: '2026-11-27', pipelines: null, person: '' })).toString(), 'periodo=mes')
})

test('a person view is that row from the CRM, never a sum of rows', () => {
  const data = { view: 'team', totals: metrics(5), daily: [{ date: '2026-11-01' }], people: [{ id: 'p0', metrics: metrics(2), daily: [] }, { id: 'p1', metrics: metrics(3), daily: [] }] }
  assert.equal(selectView(data, '').metrics.leadsReceived.leads, 5)
  assert.equal(selectView(data, 'p1').metrics.leadsReceived.leads, 3)
  assert.equal(selectView(data, 'gone').metrics.leadsReceived.leads, 5)
  assert.equal(selectView({ ...data, view: 'own' }, 'p1').metrics.leadsReceived.leads, 5, 'Only the team view filters by person')
})

test('rates need a base: small samples show x de y, an empty base shows a dash', () => {
  assert.deepEqual(rate(10, 40), { text: '25%', small: false })
  assert.deepEqual(rate(3, 7), { text: '3 de 7', small: true, percent: '42,9%' })
  assert.deepEqual(rate(0, 0), { text: '—', small: false })
  assert.deepEqual(rate(null, 10), { text: '—', small: false })
  assert.equal(rate(12, 10, 10).text, '120%', 'Sales per held meeting may pass 100%')
  assert.equal(noShowRate({ noShow: 40, held: 38 }).text, '51,3%')
  assert.equal(noShowRate(null).text, '—')
  assert.deepEqual([duration(35), duration(343), duration(120), duration(2225 + 2000), duration(null)], ['35 min', '5 h 43 min', '2 h', '3 dias', 'Não informado'])
})

test('the funnel shows unavailable meeting steps as unknown, not zero', () => {
  assert.deepEqual(funnelSteps({ ...metrics(2), meetings: null }).map(step => step.value), [2, 2, null, null, 2])
})

test('the export carries aggregates and context only', () => {
  const data = { generatedAt: '2026-11-27T15:00:00.000Z', pipelines: [{ id: P1, name: 'MBA' }, { id: P2, name: 'MBA - Webinário' }],
    totals: metrics(3), daily: [{ date: '2026-11-01', leadsReceived: 1, leadsContacted: 1, callsAttempted: 2, meetingsScheduled: 1, meetingsHeld: 1, noShows: 0, salesWon: 1 }],
    people: [{ id: 'p0', name: 'Ana', metrics: metrics(2) }, { id: 'p1', name: 'Bruno', metrics: metrics(1) }] }
  const report = buildMbaSalesReport(data, { from: '2026-11-01', to: '2026-11-27', pipelines: [P1] })
  assert.equal(report.filename, 'vendas-mba-2026-11-01-2026-11-27')
  assert.deepEqual(report.context.find(([label]) => label === 'Funis'), ['Funis', 'MBA'])
  assert.deepEqual(report.sheets.map(sheet => sheet.name), ['Indicadores', 'Vendedores', 'Por dia'])
  assert.deepEqual(report.sheets[1].headers, ['Indicador', 'Ana', 'Bruno'])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Valor das vendas ganhas (R$)'), ['Valor das vendas ganhas (R$)', 3])
  assert.equal(report.sheets[2].rows[0][0], '01/11/2026')
})
