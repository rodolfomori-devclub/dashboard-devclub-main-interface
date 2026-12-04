// Local UI only. The Dashboard API is intercepted with synthetic aggregates of the Painel de vendas MBA.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { expect } from '@playwright/test'
import * as XLSX from 'xlsx'

const root = fileURLToPath(new URL('../../', import.meta.url))
const out = process.env.UI_ARTIFACTS_DIR || await fs.mkdtemp(join(tmpdir(), 'mba-sales-smoke-'))
const socket = createServer()
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve))
const port = socket.address().port
await new Promise(resolve => socket.close(resolve))
const base = `http://127.0.0.1:${port}`
const env = { ...process.env, VITE_API_URL: `${base}/api`, VITE_VAULT_URL: base, VITE_VAULT_CLIENT_ID: 'local-mba-fixture', VITE_VAULT_REDIRECT_URI: `${base}/callback` }
const server = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url)), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
let output = '', browser, scenario = 'team', permission = true
const errors = [], calls = [], checks = []
server.stdout.on('data', value => { output = (output + value).slice(-3000) })
server.stderr.on('data', value => { output = (output + value).slice(-3000) })
const P1 = '0a000000-0000-4000-8000-000000000001', P2 = 'f0000000-0000-4000-8000-000000000002'
function leadProfile(n) {
  const fields = ['leads', 'contacted', 'scheduled', 'held', 'won', 'meetingsHeld', 'meetingsNoShow', 'meetingsWithoutOutcome']
  const income = ['none', '1_2k', '3_5k', '6_8k', '9k_plus', 'other', 'unknown']
  const investment = ['none', '500_700', '800_1000', '1100_1500', 'other', 'unknown']
  const values = { 'none/none': [3, 1, 1, 0, 0, 0, 1, 1], '1_2k/500_700': [8, 6, 4, 3, 2, 4, 2, 1],
    '3_5k/800_1000': [10, 8, 6, 4, 3, 4, 1, 0], '9k_plus/1100_1500': [5, 4, 3, 2, 1, 2, 0, 0],
    'other/other': [1, 0, 0, 0, 0, 0, 0, 0], 'unknown/unknown': [3, 0, 0, 0, 0, 0, 0, 0] }
  const cross = income.flatMap(incomeBand => investment.map(investmentBand => ({ incomeBand, investmentBand,
    ...Object.fromEntries(fields.map((field, i) => [field, (values[`${incomeBand}/${investmentBand}`]?.[i] ?? 0) * n])) })))
  const total = rows => Object.fromEntries(fields.map(field => [field, rows.reduce((sum, row) => sum + row[field], 0)]))
  return { basis: 'received_leads', status: n ? 'partial' : 'complete', total: total(cross),
    coverage: { incomeKnown: 26 * n, investmentKnown: 26 * n, bothKnown: 26 * n, undatedLeads: 2 * n, conflictingLeads: n }, cross,
    income: income.map(band => ({ band, ...total(cross.filter(row => row.incomeBand === band)) })),
    investment: investment.map(band => ({ band, ...total(cross.filter(row => row.investmentBand === band)) })) }
}
const metrics = (n, meetings = true) => ({
  leadsReceived: { leads: 30 * n, deals: 31 * n, imported: n },
  leadsAttempted: { leads: 40 * n, byMove: 38 * n, byCall: 9 * n, newLeads: { received: 30 * n, contacted: 26 * n }, firstAttempt: { n: 26 * n, medianMinutes: 343, p90Minutes: 2225 } },
  leadsContacted: { leads: 20 * n, byMove: 18 * n, byCall: 5 * n, newLeads: { received: 30 * n, contacted: 20 * n }, firstAttempt: { n: 20 * n, medianMinutes: 400, p90Minutes: 2400 } },
  calls: { source: 'threec', attempted: 70 * n, answered: 25 * n, connected: 5 * n, minutes: 12 * n, linked: 20 * n, byStatus: { done: 25 * n, no_answer: 30 * n, failed: 15 * n } },
  meetings: meetings ? { scheduled: 9 * n, held: 3 * n, noShow: 4 * n, cancelled: 2 * n, withoutOutcome: n, pending: 3 * n, unscheduled: n } : null,
  sales: { won: 2 * n, valueCents: 1250000 * n, valueMissing: 0 },
  leadProfile: meetings ? leadProfile(n) : null,
  cohort: { received: 30 * n, attempted: 26 * n, contacted: 20 * n, scheduled: 9 * n, held: 3 * n, proposed: 2 * n, won: 2 * n,
    conversions: Object.fromEntries(Object.entries({ attempt: [30, 26], contact: [26, 20], schedule: [20, 8], attendance: [9, 3], proposal: [3, 2], close: [3, 2], overall: [30, 2] })
      .map(([key, [eligible, converted]]) => [key, { eligible: eligible * n, converted: converted * n }])) },
})
const days = ['2026-11-01', '2026-11-02', '2026-11-03'].map((date, i) => ({ date, leadsReceived: 10 + i, leadsAttempted: 12, leadsContacted: 6, callsAttempted: 20, meetingsScheduled: 3, meetingsHeld: 1, noShows: 1, salesWon: i }))
const status = { leadsReceived: 'complete', leadsAttempted: 'complete', leadsContacted: 'complete', calls: 'complete', meetings: 'complete', sales: 'complete', cohort: 'complete' }
function panel(url) {
  const pipelineIds = url.searchParams.get('pipelineIds')?.split(',')
  const common = { generatedAt: '2026-11-27T15:00:00.000Z', cachedAt: '2026-11-27T15:00:00.000Z', period: { since: url.searchParams.get('from'), until: url.searchParams.get('to'), timezone: 'America/Sao_Paulo', days: 3 },
    pipelines: [{ id: P1, name: 'MBA' }, { id: P2, name: 'MBA - Webinário' }].filter(p => !pipelineIds || pipelineIds.includes(p.id)), pipelineRule: pipelineIds ? 'explicit' : 'default_name_prefix_mba',
    mapping: { version: 'mba-stage-map-v1', byPipeline: [{ pipelineId: P1, stages: [{ name: 'No-Show', semantic: 'no_show', active: true }], missing: [], unknownStages: [] }] },
    status, definitions: { meetings: 'Reuniões da agenda do CRM, com presença ou ausência confirmada.', leadProfile: 'Perfil por renda líquida mensal e orçamento mensal para a pós, na base de leads recebidos.' } }
  const person = (id, name, n, isMe = false) => ({ id, isMe, name, crmRole: 'vendedor', metrics: metrics(n), daily: days })
  if (scenario === 'profile-empty') return { ...common, view: 'team', state: 'ok', totals: metrics(0), unassigned: metrics(0), daily: [], people: [], quality: null, coverage: null }
  if (scenario === 'outcomes-unconfirmed' || scenario === 'outcomes-confirmed') {
    const meetingMetrics = (held, noShow, withoutOutcome, pending = 0) => ({ ...metrics(0), meetings: { ...metrics(0).meetings, held, noShow, withoutOutcome, pending } })
    return { ...common, view: 'team', state: 'ok', status: { ...status, meetings: 'partial' },
      totals: meetingMetrics(scenario === 'outcomes-confirmed' ? 2 : 0, 0, 7), unassigned: metrics(0), daily: days, quality: null, coverage: null,
      people: [{ ...person('p0', 'Sem desfechos', 0), metrics: meetingMetrics(0, 0, 2) },
        { ...person('p1', 'Com confirmações', 0), metrics: meetingMetrics(2, 0, 3) },
        { ...person('p2', 'Só futuras', 0), metrics: meetingMetrics(0, 0, 0, 3) }] }
  }
  if (scenario === 'team' || scenario === 'partial') return { ...common, view: 'team', state: 'ok', totals: metrics(3, scenario !== 'partial'), unassigned: metrics(0), daily: days,
    status: scenario === 'partial' ? { ...status, leadsContacted: 'partial', meetings: 'unavailable' } : status,
    people: [person('p0', 'Ana Vendedora', 2), person('p1', 'Bruno Closer', 1)],
    quality: { meetingsPendingOver7d: 4, receivedWithoutAttempt48h: 27, meetingsWithoutOutcome: 12, unscheduledMeetings: 8, automationMoves: 56, callsUnlinked: 476,
      ...(scenario === 'team' ? { meetingOutcomeConflicts: 2, meetingOutcomesUnmatched: 3 } : {}) },
    coverage: { humanSignalFrom: '2026-10-11', callsLinkedShare: 0.357, callsAmbiguous: 0, callsUnassigned: 2, unknownContactOutcome: 7, meetingsUnknown: 12, winsUnattributed: 0, salesValueMissing: 0, peopleWithoutVaultIdentity: 0 } }
  const closed = { ...common, view: 'own', totals: null, unassigned: null, daily: [], people: [], quality: null, coverage: null }
  if (scenario === 'own') return { ...closed, state: 'ok', totals: metrics(1), daily: days, people: [person('p0', 'Bruno Closer', 1, true)] }
  return { ...closed, state: scenario }
}
try {
  let ready = false
  for (let i = 0; i < 100; i++) { try { ready = (await fetch(base)).ok } catch { /* local Vite startup */ } if (ready) break; if (server.exitCode !== null) throw new Error(output); await new Promise(resolve => setTimeout(resolve, 100)) }
  assert.ok(ready, output)
  await fs.mkdir(out, { recursive: true })
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  browser = await chromium.launch({ headless: true, executablePath: existsSync(chrome) ? chrome : undefined })
  const context = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
  await context.addInitScript(() => {
    const encode = value => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    localStorage.setItem('vault_access_token', `${encode({ alg: 'RS256' })}.${encode({ sub: 'fixture', token_use: 'access', exp: 4102444800 })}.fixture`)
  })
  if (context.routeWebSocket) await context.routeWebSocket('**/*', () => {})
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== base) { errors.push(`Unexpected external request ${url.origin}`); await route.abort(); return }
    if (!url.pathname.startsWith('/api/')) { await route.continue(); return }
    assert.equal(req.method(), 'GET')
    let body, code = 200
    if (url.pathname === '/api/access') body = { user: { sub: 'fixture', name: 'Gestora de teste', permissions: permission ? ['sales-mba'] : ['today'], isAdmin: false } }
    else if (url.pathname === '/api/sales-panels/mba') {
      assert.equal(permission, true)
      calls.push(Object.fromEntries(url.searchParams))
      if (scenario === 'error') { code = 503; body = { error: 'Não foi possível consultar o CRM agora. Tente novamente.', code: 'MBA_SALES_UNAVAILABLE' } }
      else if (scenario === 'limited') { code = 429; body = { error: 'Muitas consultas ao CRM. Aguarde um minuto e tente de novo.', code: 'MBA_SALES_RATE_LIMITED' } }
      else if (scenario === 'invalid') { code = 400; body = { error: 'Confira o período e os funis escolhidos.', code: 'MBA_SALES_FILTER_INVALID' } }
      else body = panel(url)
    } else { errors.push(`Unexpected API path ${url.pathname}`); await route.abort(); return }
    await route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) })
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${base}/comercial/mba?periodo=personalizado&de=2026-11-01&ate=2026-11-03`, { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Painel de vendas MBA', exact: true })).toBeVisible()
  assert.deepEqual(calls.at(-1), { from: '2026-11-01', to: '2026-11-03' })
  const card = label => page.locator('.mba-card').filter({ has: page.getByText(label, { exact: true }) })
  await expect(card('Leads recebidos').locator('.value')).toHaveText('90')
  await expect(card('No-shows').locator('.value')).toHaveText('12')
  await expect(card('No-shows')).toContainText('57,1% das reuniões com desfecho')
  await expect(card('Leads com tentativa humana')).toContainText('mediana 5 h 43 min')
  await expect(card('Leads com contato efetivo').locator('.value')).toHaveText('60')
  await expect(card('Ligações 3C')).toContainText('conversas com agente')
  await expect(card('Ligações 3C')).not.toContainText('30 s')
  await expect(card('Reuniões agendadas')).toContainText('6 canceladas')
  await expect(page.getByRole('heading', { name: 'Funil da mesma coorte' })).toBeVisible()
  const profile = page.getByRole('region', { name: 'Perfil e conversão dos leads', exact: true })
  await expect(profile).toBeVisible()
  await expect(profile.getByText('90 leads recebidos', { exact: true })).toBeVisible()
  await expect(profile.getByRole('table', { name: 'Renda líquida mensal', exact: true }).locator('tbody tr')).toHaveCount(7)
  await expect(profile.getByRole('table', { name: 'Orçamento mensal para a pós', exact: true }).locator('tbody tr')).toHaveCount(6)
  await expect(profile.locator('[data-profile-cell]')).toHaveCount(42)
  await expect(profile).toContainText('Sem ganhos no momento')
  await expect(profile).toContainText('Não posso investir')
  await expect(profile).toContainText('Não informado')
  await expect(profile).toContainText('6 leads com respostas sem data')
  await expect(profile).toContainText('3 leads com respostas conflitantes')
  await expect(profile).toContainText('Não informado')
  await expect(page.locator('.mba-funnel').getByText('40%', { exact: false })).toBeVisible()
  await page.getByText('Como contamos', { exact: true }).click()
  await expect(page.locator('.mba-method dt').filter({ hasText: 'Perfil e conversão dos leads' })).toBeVisible()
  await expect(page.getByText('Referências externas', { exact: false })).toHaveCount(0)
  await page.getByText('Como contamos', { exact: true }).click()
  await expect(page.getByRole('rowheader', { name: /Ana Vendedora/ })).toBeVisible()
  await expect(page.getByRole('rowheader', { name: 'Sem responsável' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Exportar', exact: true })).toBeVisible()
  await expect(page.getByText('Movimentações feitas por automação ou IA', { exact: false })).toBeVisible()
  await expect(page.getByText('Ligações atendidas sem classificação de contato com a pessoa certa')).toBeVisible()
  const qualityItem = label => page.locator('.mba-quality li').filter({ hasText: label }).locator('strong')
  await expect(qualityItem('Reuniões com desfechos divergentes')).toHaveText('2')
  await expect(qualityItem('Desfechos manuais sem vínculo único com uma reunião')).toHaveText('3')
  await expect(page.locator('#workspace-navigation a[href="/comercial/mba"]')).toHaveClass(/active/)
  checks.push('team view: cards, no-show rate, people table, quality strip, menu entry active inside Comercial')
  await page.getByRole('combobox', { name: 'Vendedor', exact: true }).selectOption('p1')
  await expect(card('Leads recebidos').locator('.value')).toHaveText('30')
  await expect(card('No-shows')).toContainText('4 de 7')
  await expect(card('No-shows')).toContainText('reuniões com desfecho · amostra pequena')
  await expect(profile.getByText('30 leads recebidos', { exact: true })).toBeVisible()
  await profile.getByRole('combobox', { name: 'Exibir no cruzamento' }).selectOption('conversion')
  const smallCell = profile.locator('[data-income="1_2k"][data-investment="500_700"]')
  await expect(smallCell).toContainText('2 de 8 · amostra pequena')
  await expect(smallCell).not.toContainText('25%')
  await expect(profile.locator('[data-income="3_5k"][data-investment="800_1000"]')).toContainText('30% (3 de 10)')
  await expect(profile.getByRole('table', { name: 'Renda líquida mensal', exact: true }).getByRole('row').filter({ hasText: 'R$ 1 mil a R$ 2 mil' })).toContainText('1 sem desfecho')
  assert.equal(calls.length, 1, 'Choosing a person filters the loaded answer without asking the CRM again')
  checks.push('person filter shows that row, with the small-sample rule')
  for (const [theme, width] of [['light', 1440], ['dark', 1440], ['light', 360], ['dark', 360]]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme)
    await page.screenshot({ path: `${out}/${theme}-${width}.png`, fullPage: true, animations: 'disabled' })
    await page.setViewportSize({ width, height: await page.evaluate(() => document.documentElement.scrollHeight) })
    await profile.screenshot({ path: `${out}/profile-${theme}-${width}.png`, animations: 'disabled' })
    await page.setViewportSize({ width, height: 1000 })
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    assert.ok(documentWidth <= width, `No horizontal overflow ${theme} ${width}: ${documentWidth}`)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  checks.push('360/1440px light and dark without horizontal overflow')
  await page.getByRole('combobox', { name: 'Vendedor', exact: true }).selectOption('')
  await page.getByRole('checkbox', { name: 'MBA - Webinário' }).uncheck()
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
  await expect.poll(() => calls.at(-1)).toEqual({ from: '2026-11-01', to: '2026-11-03', pipelineIds: P1 })
  await expect(page.getByRole('checkbox', { name: 'MBA - Webinário' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'MBA - Webinário' })).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'MBA - Webinário' }).check()
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click()
  await expect.poll(() => calls.at(-1)).toEqual({ from: '2026-11-01', to: '2026-11-03' })
  await page.goto(`${base}/comercial/mba?periodo=personalizado&de=2026-11-01&ate=2026-11-03&funis=${P1}`, { waitUntil: 'networkidle' })
  await expect(page.getByRole('button', { name: 'Todos os funis MBA', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Todos os funis MBA', exact: true }).click()
  await expect.poll(() => calls.at(-1)).toEqual({ from: '2026-11-01', to: '2026-11-03' })
  await expect(page.getByRole('checkbox', { name: 'MBA - Webinário' })).toBeChecked()
  checks.push('funnel selection is sent to the API')
  const pendingDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar', exact: true }).click()
  await page.getByRole('group', { name: 'Formatos de exportação' }).getByRole('button', { name: 'Excel (.xlsx)', exact: true }).click()
  const download = await pendingDownload
  assert.equal(download.suggestedFilename(), 'vendas-mba-2026-11-01-2026-11-03.xlsx')
  const workbook = XLSX.read(await fs.readFile(await download.path()), { type: 'buffer' })
  assert.equal(XLSX.utils.sheet_to_json(workbook.Sheets.Indicadores).find(row => row.Indicador === 'No-shows').Time, 12)
  assert.deepEqual(Object.keys(XLSX.utils.sheet_to_json(workbook.Sheets.Vendedores)[0]), ['Indicador', 'Ana Vendedora', 'Bruno Closer'])
  const profileRows = XLSX.utils.sheet_to_json(workbook.Sheets['Perfil - cruzamento'])
  assert.equal(profileRows.length, 126)
  assert.equal(profileRows.filter(row => row.Escopo === 'Time inteiro').reduce((sum, row) => sum + row.Leads, 0), 90)
  assert.ok(profileRows.some(row => row['Renda líquida mensal'] === 'Não informado' && row['Orçamento mensal para a pós'] === 'Não informado'))
  checks.push('team export carries aggregates per indicator and person')
  scenario = 'profile-empty'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(profile.getByText('0 leads recebidos', { exact: true })).toBeVisible()
  await expect(profile).toContainText('Nenhum lead novo nesta base')
  await expect(profile.getByRole('table')).toHaveCount(0)
  scenario = 'outcomes-unconfirmed'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  for (const label of ['Reuniões realizadas', 'No-shows']) {
    await expect(card(label).locator('.value')).toHaveText('Sem confirmação')
    await expect(card(label)).toContainText('7 reuniões passadas aguardam confirmação')
  }
  await expect(card('No-shows')).toContainText('Taxa indisponível até confirmar os desfechos')
  const unknownRow = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Sem desfechos/ }) })
  await expect(unknownRow.getByRole('cell', { name: /^Sem confirmação/ })).toHaveCount(2)
  await expect(unknownRow).toContainText('2 reuniões passadas aguardam confirmação')
  const confirmedRow = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Com confirmações/ }) })
  await expect(confirmedRow).toContainText('Contagem parcial: 3 reuniões passadas aguardam confirmação')
  await page.setViewportSize({ width: 360, height: 1000 })
  await page.screenshot({ path: `${out}/outcomes-unconfirmed-360.png`, fullPage: true, animations: 'disabled' })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 360, 'Unconfirmed outcome labels do not overflow on mobile')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('combobox', { name: 'Vendedor', exact: true }).selectOption('p2')
  await expect(card('Reuniões realizadas').locator('.value')).toHaveText('0')
  await expect(card('No-shows').locator('.value')).toHaveText('0')
  await expect(card('Reuniões realizadas')).not.toContainText('aguardam confirmação')
  await page.getByRole('combobox', { name: 'Vendedor', exact: true }).selectOption('')
  scenario = 'outcomes-confirmed'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(card('Reuniões realizadas').locator('.value')).toHaveText('2')
  await expect(card('No-shows').locator('.value')).toHaveText('0')
  await expect(card('Reuniões realizadas')).toContainText('Contagem parcial: 7 reuniões passadas aguardam confirmação')
  checks.push('unconfirmed meetings are explicit in cards and rows; partial counts and future-only zero remain distinct')
  scenario = 'own'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Meus números' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Exportar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Vendedor', exact: true })).toHaveCount(0)
  await expect(page.getByText('Ana Vendedora')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Qualidade do registro' })).toHaveCount(0)
  await expect(profile.getByText('30 leads recebidos', { exact: true })).toBeVisible()
  await expect(profile.getByText('90 leads recebidos', { exact: true })).toHaveCount(0)
  await expect(profile.locator('[data-profile-cell]')).toHaveCount(42)
  checks.push('seller view: own numbers only, no export, no person filter, no team quality')
  for (const [name, heading] of [['not_linked', 'Seu usuário não está ligado a um vendedor do CRM'], ['no_activity', 'Nenhuma atividade sua neste período']]) {
    scenario = name; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page.locator('.mba-card')).toHaveCount(0)
  }
  scenario = 'partial'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(page.getByText('Parte dos números está incompleta', { exact: false })).toBeVisible()
  await expect(card('Reuniões agendadas').locator('.value')).toHaveText('Não informado')
  await expect(qualityItem('Reuniões com desfechos divergentes')).toHaveText('0')
  await expect(qualityItem('Desfechos manuais sem vínculo único com uma reunião')).toHaveText('0')
  await expect(profile).toContainText('Perfil dos leads indisponível nesta consulta')
  await expect(profile.getByRole('table')).toHaveCount(0)
  checks.push('lead profile: 42 cells, marginal distributions, partial coverage, small samples, seller and own scope, export, empty and unavailable')
  checks.push('not linked, no activity and partial answers are explicit, never zeros')
  scenario = 'error'; await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Consulta indisponível' })).toBeVisible()
  await expect(page.getByText('Nenhum número foi mostrado', { exact: false })).toBeVisible()
  await expect(page.locator('.mba-card')).toHaveCount(0)
  scenario = 'limited'; await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByText('Muitas consultas ao CRM', { exact: false })).toBeVisible()
  scenario = 'invalid'; await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByRole('button', { name: 'Limpar filtros' })).toBeVisible()
  checks.push('outage, rate limit and invalid filters have their own messages')
  const previous = calls.length
  permission = false; await page.reload({ waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Acesso não liberado' })).toBeVisible()
  assert.equal(calls.length, previous)
  checks.push('without sales-mba the screen never asks for the panel')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ checks, requests: calls.length, screenshots: out }, null, 2))
} finally { await browser?.close(); server.kill('SIGTERM') }
