import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FINANCIAL_READ, NAVIGATION, SCREENS, hasAnyPermission, isAssignable, isPathIn, navigationFor } from '../src/lib/navigation.js'

const agent = SCREENS.find(screen => screen.path === '/agente')
const FINANCIAL_SCREENS = ['today', 'daily', 'monthly', 'yearly', 'comparativo', 'refunds', 'attribution']

test('the agent opens with any of the financial screens, and with nothing else', () => {
  assert.deepEqual(agent.permission, FINANCIAL_SCREENS)
  assert.equal(agent.permission, FINANCIAL_READ)
  for (const id of FINANCIAL_SCREENS) assert.equal(hasAnyPermission({ [id]: true }, agent.permission), true, id)
  assert.equal(hasAnyPermission({ materials: true, 'hub-home': true, commissions: true }, agent.permission), false)
  assert.equal(hasAnyPermission({ goals: true, 'goal-pace': true }, agent.permission), false, 'Goals and pace show only the own goal')
  assert.equal(hasAnyPermission({ monthly: false }, agent.permission), false, 'Only a granted permission counts')
  assert.equal(hasAnyPermission({}, agent.permission), false)
})

test('a single permission still works as before', () => {
  assert.equal(hasAnyPermission({ monthly: true }, 'monthly'), true)
  assert.equal(hasAnyPermission({ monthly: true }, 'yearly'), false)
})

test('the agent never becomes the start page of anyone', () => {
  const group = NAVIGATION.find(item => item.group === 'Visão do negócio').items
  assert.equal(group.at(-1).path, '/agente')
  const before = SCREENS.slice(0, SCREENS.indexOf(agent))
  for (const id of FINANCIAL_SCREENS) assert.ok(before.some(screen => screen.permission === id), `${id} has its own screen first`)
})

test('the admin catalog offers only permissions that can be assigned', () => {
  const assignable = SCREENS.filter(isAssignable)
  assert.equal(assignable.includes(agent), false)
  assert.equal(assignable.length, SCREENS.length - 1)
  assert.ok(assignable.every(screen => typeof screen.permission === 'string'))
  const source = readFileSync(new URL('../src/components/admin/UserManagement.jsx', import.meta.url), 'utf8')
  assert.match(source, /items\.filter\(isAssignable\)\.map\(item => \[item\.permission/)
  assert.match(source, /isAssignable\(screen\) && screen\.permission !== 'admin'/)
})

test('session guards accept a list of permissions', () => {
  const auth = readFileSync(new URL('../src/contexts/AuthContext.jsx', import.meta.url), 'utf8')
  assert.match(auth, /userRoles\.isAdmin \|\| hasAnyPermission\(userRoles, permission\)/)
  const workspace = readFileSync(new URL('../src/PrivateWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /\['\/agente', FINANCIAL_READ, Agent\]/)
})

test('outside admin the two goal screens become one Minha meta entry, in place of the first', () => {
  const can = granted => permission => [].concat(permission).some(id => granted.includes(id))
  const entries = nav => nav.flatMap(group => group.items.map(item => `${item.label}>${item.path}`))
  const admin = entries(navigationFor(true, () => true))
  assert.ok(admin.includes('Ritmo das metas>/pace') && admin.includes('Metas>/metas') && !admin.some(entry => entry.startsWith('Minha meta')))
  assert.deepEqual(entries(navigationFor(false, can(['goals']))), ['Minha meta>/metas'])
  assert.deepEqual(entries(navigationFor(false, can(['goal-pace']))), ['Minha meta>/pace'])
  const closer = entries(navigationFor(false, can(['goals', 'goal-pace', 'hub-home', 'daily-kpis', 'ranking'])))
  assert.deepEqual(closer, ['Minha meta>/pace', 'Meu espaço>/hub', 'KPIs diários>/daily-kpis', 'Ranking e TV>/ranking'])
  assert.deepEqual(entries(navigationFor(false, can(['today', 'refunds', 'goals', 'goal-pace', 'attribution']))),
    ['Diário>/diario', 'Reembolsos>/reembolsos', 'Minha meta>/pace', 'Atribuição e conciliação>/atribuicao', 'Compradores>/compradores', 'Agente>/agente'])
  assert.deepEqual(navigationFor(false, can([])), [])
  assert.equal(SCREENS.find(screen => screen.path === '/pace').label, 'Ritmo das metas', 'The admin catalog keeps the screen names')
})

const COMERCIAL = ['/hub', '/daily-kpis', '/kpi-report', '/daily-checklist', '/results', '/comercial/mba', '/ranking', '/materials', '/sales-links',
  '/apoio-vendas', '/manager-notes', '/onboarding/mba', '/onboarding/devclub', '/commissions', '/financial']

test('the Comercial group gathers every sales team screen and is the only one that opens and closes', () => {
  assert.deepEqual(NAVIGATION.map(group => group.group), ['Visão do negócio', 'Comercial', 'Gestão'])
  const comercial = NAVIGATION.find(group => group.group === 'Comercial')
  assert.equal(comercial.id, 'comercial')
  assert.equal(comercial.collapsible, true)
  assert.deepEqual(comercial.items.map(item => item.path), COMERCIAL)
  assert.ok(NAVIGATION.filter(group => group !== comercial).every(group => !group.collapsible))
  assert.deepEqual(NAVIGATION.find(group => group.group === 'Gestão').items.map(item => item.path),
    ['/dre-global', '/marketing', '/settings', '/activity-log', '/data-sources', '/admin'])
  const goals = NAVIGATION.find(group => group.group === 'Visão do negócio').items.map(item => item.path)
  assert.ok(goals.includes('/metas') && goals.includes('/pace'), 'Metas and Ritmo das metas stay together in Visão do negócio')
})

test('regrouping keeps the order of every screen, so nobody lands on a different start page', () => {
  assert.deepEqual(SCREENS.map(screen => screen.path), [
    '/diario', '/global', '/mensal', '/anual', '/comparativo', '/reembolsos', '/pace', '/atribuicao', '/compradores', '/metas', '/agente',
    ...COMERCIAL, '/dre-global', '/marketing', '/settings', '/activity-log', '/data-sources', '/admin',
  ])
})

test('navigationFor keeps the group flags the menu needs to open and close it', () => {
  const nav = navigationFor(false, permission => ['hub-home', 'commissions', 'dre-global'].includes(permission))
  assert.deepEqual(nav.map(group => [group.group, group.id, group.collapsible === true]), [['Comercial', 'comercial', true], ['Gestão', undefined, false]])
  assert.deepEqual(nav[0].items.map(item => item.path), ['/hub', '/commissions'])
})

test('isPathIn matches a screen and its subpages, never a sibling that shares the prefix', () => {
  assert.equal(isPathIn('/kpi-report', '/kpi-report'), true)
  assert.equal(isPathIn('/kpi-report/abc', '/kpi-report'), true)
  assert.equal(isPathIn('/apoio-vendas/diagnostico/sessoes', '/apoio-vendas'), true)
  assert.equal(isPathIn('/hubx', '/hub'), false)
  assert.equal(isPathIn('/', '/hub'), false)
})

test('the MBA sales panel opens with its own permission and never creates a commercial profile', () => {
  const panel = SCREENS.find(screen => screen.path === '/comercial/mba')
  assert.deepEqual([panel.permission, panel.label], ['sales-mba', 'Painel de vendas MBA'])
  assert.equal(isAssignable(panel), true)
  const workspace = readFileSync(new URL('../src/PrivateWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /\['\/comercial\/mba', 'sales-mba', MbaSales\],/, 'Route without the hub flag')
})
