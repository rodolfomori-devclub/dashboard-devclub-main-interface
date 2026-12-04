import test from 'node:test'
import assert from 'node:assert/strict'
import { apiPath, cohortRate, duration, filtersToParams, funnelSteps, noShowRate, parseFilters, presetRange, rate, selectView, validRange } from '../src/components/mbaSales/mbaSalesModel.js'
import { buildMbaSalesReport } from '../src/utils/mbaSalesExport.js'
import * as mbaModel from '../src/components/mbaSales/mbaSalesModel.js'

const P1 = '0a000000-0000-4000-8000-000000000001', P2 = 'f0000000-0000-4000-8000-000000000002'
const metrics = (n = 1) => ({
  leadsReceived: { leads: n, deals: n, imported: 0 },
  leadsAttempted: { leads: n, byMove: n, byCall: 0, newLeads: { received: n, contacted: n }, firstAttempt: { n, medianMinutes: 30, p90Minutes: 45 } },
  leadsContacted: { leads: n, byMove: n, byCall: 0, newLeads: { received: n, contacted: n }, firstAttempt: { n, medianMinutes: 30, p90Minutes: 45 } },
  calls: { source: 'threec', attempted: n, answered: n, connected: n, minutes: n, linked: 0, byStatus: { done: n } },
  meetings: { scheduled: n, held: n, noShow: 0, cancelled: 0, withoutOutcome: 0, pending: 0, unscheduled: 0 },
  sales: { won: n, valueCents: 100 * n, valueMissing: 0 },
  cohort: { received: n, attempted: n, contacted: n, scheduled: n, held: n, proposed: n, won: n,
    conversions: Object.fromEntries(['attempt', 'contact', 'schedule', 'attendance', 'proposal', 'close', 'overall'].map(key => [key, { eligible: n, converted: n }])) },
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

test('the funnel follows opportunities in the same cohort, not independent period totals', () => {
  const m = metrics(2)
  m.cohort = { ...m.cohort, received: 10, attempted: 8, contacted: 6, scheduled: 7, held: 4, proposed: 3, won: 2,
    conversions: { ...m.cohort.conversions, schedule: { eligible: 6, converted: 4 }, overall: { eligible: 10, converted: 2 } } }
  assert.deepEqual(funnelSteps(m).map(step => step.value), [10, 8, 6, 7, 4, 3, 2])
  assert.equal(funnelSteps(m)[3].conversion, 'schedule')
  assert.deepEqual(cohortRate(m.cohort, 'schedule', 1), { text: '66,7%', small: false })
  assert.deepEqual(cohortRate(m.cohort, 'overall'), { text: '2 de 10', small: true, percent: '20%' })
})

test('unavailable cohort counts and conversion pairs never become zero or period ratios', () => {
  const m = { ...metrics(2), cohort: null }
  assert.deepEqual(funnelSteps(m).map(step => step.value), [null, null, null, null, null, null, null])
  assert.deepEqual(cohortRate(null, 'overall'), { text: '—', small: false })
  assert.deepEqual(cohortRate({ conversions: {} }, 'attendance'), { text: '—', small: false })
  assert.equal(noShowRate({ noShow: 4, held: 6, cancelled: 12, pending: 9 }, 1).text, '40%', 'Only confirmed attendance outcomes enter the denominator')
})

test('the export carries aggregates and context only', () => {
  const data = { view: 'team', generatedAt: '2026-11-27T15:00:00.000Z', pipelines: [{ id: P1, name: 'MBA' }, { id: P2, name: 'MBA - Webinário' }],
    totals: metrics(3), daily: [{ date: '2026-11-01', leadsReceived: 1, leadsContacted: 1, callsAttempted: 2, meetingsScheduled: 1, meetingsHeld: 1, noShows: 0, salesWon: 1 }],
    people: [{ id: 'p0', name: 'Ana', metrics: metrics(2), daily: [] }, { id: 'p1', name: 'Bruno', metrics: metrics(1), daily: [{ date: '2026-11-02', leadsReceived: 1, leadsAttempted: 1, leadsContacted: 1, callsAttempted: 1, meetingsScheduled: 1, meetingsHeld: 1, noShows: 0, salesWon: 1 }] }] }
  const report = buildMbaSalesReport(data, { from: '2026-11-01', to: '2026-11-27', pipelines: [P1] })
  assert.equal(report.filename, 'vendas-mba-2026-11-01-2026-11-27')
  assert.deepEqual(report.context.find(([label]) => label === 'Funis'), ['Funis', 'MBA'])
  assert.deepEqual(report.sheets.map(sheet => sheet.name), ['Indicadores', 'Vendedores', 'Por dia', 'Perfil - cobertura', 'Perfil - renda', 'Perfil - orçamento', 'Perfil - cruzamento'])
  assert.deepEqual(report.sheets[1].headers, ['Indicador', 'Ana', 'Bruno'])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Valor das vendas ganhas (R$)'), ['Valor das vendas ganhas (R$)', 3])
  assert.equal(report.sheets[2].rows[0][0], '01/11/2026')
  assert.match(report.context.find(([label]) => label === 'Fonte')[1], /3C/)
  assert.doesNotMatch(report.context.find(([label]) => label === 'Fonte')[1], /Tell/)
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Leads com tentativa humana'), ['Leads com tentativa humana', 3])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Leads com contato efetivo'), ['Leads com contato efetivo', 3])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Reuniões canceladas'), ['Reuniões canceladas', 0])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Coorte: oportunidades recebidas'), ['Coorte: oportunidades recebidas', 3])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Conversão total da coorte: oportunidades convertidas'), ['Conversão total da coorte: oportunidades convertidas', 3])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Conversão total da coorte: oportunidades elegíveis'), ['Conversão total da coorte: oportunidades elegíveis', 3])
  const filtered = buildMbaSalesReport(data, { from: '2026-11-01', to: '2026-11-27', pipelines: [P1], person: 'p1' })
  assert.deepEqual(filtered.context.find(([label]) => label === 'Vendedor'), ['Vendedor', 'Bruno'])
  assert.deepEqual(filtered.sheets[0].headers, ['Indicador', 'Bruno'])
  assert.deepEqual(filtered.sheets[0].rows.find(([label]) => label === 'Leads recebidos'), ['Leads recebidos', 1])
  assert.deepEqual(filtered.sheets[1].headers, ['Indicador', 'Bruno'])
  assert.equal(filtered.sheets[2].rows[0][0], '02/11/2026')
  const withUnassigned = { ...data, totals: metrics(4), unassigned: metrics(1) }
  const everyone = buildMbaSalesReport(withUnassigned, { from: '2026-11-01', to: '2026-11-27' })
  assert.deepEqual(everyone.sheets[1].headers, ['Indicador', 'Ana', 'Bruno', 'Sem responsável'])
  assert.deepEqual(everyone.sheets[1].rows.find(([label]) => label === 'Ligações 3C'), ['Ligações 3C', 2, 1, 1])
  assert.deepEqual(buildMbaSalesReport(withUnassigned, { from: '2026-11-01', to: '2026-11-27', person: 'p1' }).sheets[1].headers, ['Indicador', 'Bruno'])
  assert.deepEqual(buildMbaSalesReport({ ...data, unassigned: metrics(0) }, { from: '2026-11-01', to: '2026-11-27' }).sheets[1].headers, ['Indicador', 'Ana', 'Bruno'])
})

test('meeting exports distinguish unconfirmed outcomes, partial confirmed counts and true zero for each person', () => {
  const withMeetings = meetings => ({ ...metrics(0), meetings })
  const unconfirmed = withMeetings({ ...metrics(0).meetings, withoutOutcome: 7 })
  const confirmed = withMeetings({ ...metrics(0).meetings, held: 2, withoutOutcome: 3 })
  const futureOnly = withMeetings({ ...metrics(0).meetings, pending: 3 })
  const data = { view: 'team', generatedAt: '2026-12-02T15:00:00.000Z', pipelines: [], totals: unconfirmed, daily: [],
    people: [{ id: 'p0', name: 'Sem desfechos', metrics: unconfirmed }, { id: 'p1', name: 'Parcial', metrics: confirmed },
      { id: 'p2', name: 'Futuras', metrics: futureOnly }, { id: 'p3', name: 'Indisponível', metrics: withMeetings(null) }] }
  const report = buildMbaSalesReport(data, { from: '2026-12-01', to: '2026-12-02' })
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'Reuniões realizadas'), ['Reuniões realizadas', 'Sem confirmação'])
  assert.deepEqual(report.sheets[0].rows.find(([label]) => label === 'No-shows'), ['No-shows', 'Sem confirmação'])
  assert.deepEqual(report.sheets[1].rows.find(([label]) => label === 'Reuniões realizadas'), ['Reuniões realizadas', 'Sem confirmação', 2, 0, null])
  assert.deepEqual(report.sheets[1].rows.find(([label]) => label === 'No-shows'), ['No-shows', 'Sem confirmação', 0, 0, null])
  assert.deepEqual(report.sheets[1].rows.find(([label]) => label === 'Reuniões passadas sem desfecho'), ['Reuniões passadas sem desfecho', 7, 3, 0, null])
  const notice = report.sheets[1].rows.find(([label]) => label === 'Confirmação dos desfechos')
  assert.match(notice[1], /7 reuniões passadas aguardam confirmação/)
  assert.match(notice[2], /Contagem parcial.*3 reuniões passadas aguardam confirmação/)
  assert.equal(notice[3], 'Nenhuma reunião passada sem desfecho.')
  assert.equal(notice[4], 'Agenda do CRM indisponível.')
})

const profileFields = ['leads', 'contacted', 'scheduled', 'held', 'won', 'meetingsHeld', 'meetingsNoShow', 'meetingsWithoutOutcome']
function leadProfile(n = 1) {
  const incomes = ['none', '1_2k', '3_5k', '6_8k', '9k_plus', 'other', 'unknown']
  const investments = ['none', '500_700', '800_1000', '1100_1500', 'other', 'unknown']
  const values = { 'none/none': [3, 1, 1, 0, 0, 0, 1, 1], '1_2k/500_700': [8, 6, 4, 3, 2, 4, 2, 1],
    '3_5k/800_1000': [10, 8, 6, 4, 3, 4, 1, 0], '9k_plus/1100_1500': [5, 4, 3, 2, 1, 2, 0, 0],
    'other/other': [1, 0, 0, 0, 0, 0, 0, 0], 'unknown/unknown': [3, 0, 0, 0, 0, 0, 0, 0] }
  const cross = incomes.flatMap(incomeBand => investments.map(investmentBand => ({ incomeBand, investmentBand,
    ...Object.fromEntries(profileFields.map((field, i) => [field, (values[`${incomeBand}/${investmentBand}`]?.[i] ?? 0) * n])) })))
  const total = rows => Object.fromEntries(profileFields.map(field => [field, rows.reduce((sum, row) => sum + row[field], 0)]))
  return { basis: 'received_leads', status: n ? 'partial' : 'complete', total: total(cross),
    coverage: { incomeKnown: 26 * n, investmentKnown: 26 * n, bothKnown: 26 * n, undatedLeads: 2 * n, conflictingLeads: n }, cross,
    income: incomes.map(band => ({ band, ...total(cross.filter(row => row.incomeBand === band)) })),
    investment: investments.map(band => ({ band, ...total(cross.filter(row => row.investmentBand === band)) })) }
}
const profileReportData = profile => ({ view: 'team', pipelines: [], generatedAt: '2026-11-27T15:00:00Z',
  totals: { ...metrics(30), leadProfile: profile }, unassigned: metrics(0), daily: [], people: [] })

test('profile conversion always identifies its base and suppresses percentages below ten leads', () => {
  assert.equal(mbaModel.profileConversion(2, 8), '2 de 8 · amostra pequena')
  assert.equal(mbaModel.profileConversion(3, 10), '30% (3 de 10)')
  assert.equal(mbaModel.profileConversion(0, 0), '— · sem base')
  assert.equal(mbaModel.profileConversion(null, 10), 'Não informado')
})

test('profile export preserves all 42 cells, marginal totals, unknown bands and the selected seller', () => {
  const data = profileReportData(leadProfile(3))
  data.people = [{ id: 'p0', name: 'Pessoa A', metrics: { ...metrics(60), leadProfile: leadProfile(2) }, daily: [] },
    { id: 'p1', name: 'Pessoa B', metrics: { ...metrics(30), leadProfile: leadProfile() }, daily: [] }]
  const filters = { from: '2026-11-01', to: '2026-11-03', person: 'p1' }
  const report = buildMbaSalesReport(data, filters)
  const cross = report.sheets.find(s => s.name === 'Perfil - cruzamento')
  const income = report.sheets.find(s => s.name === 'Perfil - renda')
  const investment = report.sheets.find(s => s.name === 'Perfil - orçamento')
  assert.ok(cross && income && investment)
  assert.equal(cross.rows.length, 42)
  assert.equal(income.rows.length, 7)
  assert.equal(investment.rows.length, 6)
  const leads = cross.headers.indexOf('Leads')
  assert.equal(cross.rows.reduce((sum, row) => sum + row[leads], 0), 30)
  for (const sheet of [income, investment]) {
    assert.equal(sheet.rows.reduce((sum, row) => sum + row[sheet.headers.indexOf('Leads')], 0), 30)
    assert.equal(sheet.rows.reduce((sum, row) => sum + row[sheet.headers.indexOf('Leads com venda')], 0), 6)
  }
  assert.ok(cross.rows.every(row => row[0] === 'Pessoa B'))
  assert.ok(cross.rows.some(row => row[1] === 'Sem ganhos no momento' && row[2] === 'Não posso investir'))
  assert.ok(cross.rows.some(row => row[1] === 'Não informado' && row[2] === 'Não informado' && row[leads] === 3))
  assert.ok(cross.rows.some(row => row.includes('2 de 8 · amostra pequena')))
  assert.ok(cross.rows.some(row => row.includes('30% (3 de 10)')))
  assert.match(report.context.find(([label]) => label === 'Perfil dos leads')[1], /mensal/)
  assert.match(report.context.find(([label]) => label === 'Base do perfil')[1], /primeira entrada/)
  const team = buildMbaSalesReport(data, { ...filters, person: '' })
  assert.equal(team.sheets.find(s => s.name === 'Perfil - cruzamento').rows.length, 126)
  assert.equal(new Set(team.sheets.find(s => s.name === 'Perfil - cruzamento').rows.map(row => row[0])).size, 3)
})

test('profile export distinguishes unavailable data from a complete empty cohort', () => {
  const filters = { from: '2026-11-01', to: '2026-11-03' }
  for (const profile of [undefined, null]) {
    const report = buildMbaSalesReport(profileReportData(profile), filters)
    assert.equal(report.sheets.find(s => s.name === 'Perfil - cobertura')?.rows[0][1], 'Indisponível')
    assert.equal(report.sheets.find(s => s.name === 'Perfil - cruzamento')?.rows.length, 0)
  }
  const empty = buildMbaSalesReport(profileReportData(leadProfile(0)), filters)
  const cross = empty.sheets.find(s => s.name === 'Perfil - cruzamento')
  assert.equal(cross.rows.length, 42)
  assert.ok(cross.rows.every(row => row[cross.headers.indexOf('Leads')] === 0))
  assert.equal(empty.sheets.find(s => s.name === 'Perfil - cobertura').rows[0][1], 'Completo')
})
