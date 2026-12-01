// The agent reads the data of the financial screens, so any of them opens it.
// Mirrors financialRead in the API, which is what actually enforces this.
// Goals and pace are not here: outside admin they show only the own goal.
export const FINANCIAL_READ = ['today', 'daily', 'monthly', 'yearly', 'comparativo', 'refunds', 'attribution']

// Shared catalog for navigation and guards; assignment belongs to Vault.
export const NAVIGATION = [
  { group: 'Visão do negócio', items: [
    { path: '/diario', label: 'Diário', permission: 'today', icon: 'Sun' },
    { path: '/global', label: 'Visão global', permission: 'daily', icon: 'ChartNoAxesCombined' },
    { path: '/mensal', label: 'Mensal', permission: 'monthly', icon: 'CalendarDays' },
    { path: '/anual', label: 'Anual', permission: 'yearly', icon: 'CalendarRange' },
    { path: '/comparativo', label: 'Comparativos', permission: 'comparativo', icon: 'Columns3' },
    { path: '/reembolsos', label: 'Reembolsos', permission: 'refunds', icon: 'Undo2' },
    { path: '/pace', label: 'Ritmo das metas', permission: 'goal-pace', icon: 'Gauge' },
    { path: '/atribuicao', label: 'Atribuição e conciliação', permission: 'attribution', icon: 'GitCompareArrows' },
    { path: '/compradores', label: 'Compradores', accessLabel: 'Atribuição, conciliação e compradores', permission: 'attribution', icon: 'Database' },
    { path: '/metas', label: 'Metas', permission: 'goals', icon: 'Target' },
    { path: '/agente', label: 'Agente', permission: FINANCIAL_READ, icon: 'Bot' },
  ] },
  // Every sales team screen in one group that opens and closes, so the menu stays short.
  { group: 'Comercial', id: 'comercial', collapsible: true, items: [
    { path: '/hub', label: 'Meu espaço', permission: 'hub-home', icon: 'House' },
    { path: '/daily-kpis', label: 'KPIs diários', permission: 'daily-kpis', icon: 'ListChecks' },
    { path: '/kpi-report', label: 'Relatórios de KPIs', permission: 'kpi-report', icon: 'ClipboardList' },
    { path: '/daily-checklist', label: 'Checklist', permission: 'daily-checklist', icon: 'CheckCheck' },
    { path: '/results', label: 'Resultados', permission: 'results', icon: 'ChartColumnIncreasing' },
    { path: '/comercial/mba', label: 'Painel de vendas MBA', permission: 'sales-mba', icon: 'Funnel' },
    { path: '/ranking', label: 'Ranking e TV', permission: 'ranking', icon: 'Trophy' },
    { path: '/materials', label: 'Materiais', permission: 'materials', icon: 'Library' },
    { path: '/sales-links', label: 'Links de venda', permission: 'sales-links', icon: 'Link' },
    { path: '/apoio-vendas', label: 'Apoio Vendas', permission: 'sales-support', icon: 'Presentation' },
    { path: '/manager-notes', label: 'Anotações', permission: 'manager-notes', icon: 'NotebookPen' },
    { path: '/onboarding/mba', label: 'Onboarding MBA', permission: 'onboarding-mba', icon: 'GraduationCap' },
    { path: '/onboarding/devclub', label: 'Onboarding DevClub', permission: 'onboarding-devclub', icon: 'BookOpen' },
    { path: '/commissions', label: 'Minhas comissões', permission: 'commissions', icon: 'Wallet' },
    { path: '/financial', label: 'Financeiro comercial', permission: 'financial', icon: 'Landmark' },
  ] },
  { group: 'Gestão', items: [
    { path: '/dre-global', label: 'DRE Global', permission: 'dre-global', icon: 'Table2' },
    { path: '/marketing', label: 'Marketing do Hub', permission: 'marketing', icon: 'Megaphone' },
    { path: '/settings', label: 'Configurações', permission: 'settings', icon: 'Settings2' },
    { path: '/activity-log', label: 'Atividades', permission: 'activity-log', icon: 'History' },
    { path: '/data-sources', label: 'Fontes de dados', permission: 'data-sources', icon: 'Database' },
    { path: '/admin', label: 'Administração', permission: 'admin', icon: 'ShieldCheck' },
  ] },
]
export const SCREENS = NAVIGATION.flatMap(group => group.items)
// A screen owns its own path and every path below it, never a sibling that shares the prefix.
export const isPathIn = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`)
// Outside admin, Metas and Ritmo das metas both open only the person's own goal.
export const OWN_GOAL = ['goals', 'goal-pace']
export const OWN_GOAL_LABEL = 'Minha meta'
// The menu as this user sees it: outside admin the two goal screens become one
// "Minha meta" entry, in place of the first one, opening Ritmo das metas when granted.
export function navigationFor(isAdmin, hasPermission) {
  return NAVIGATION.map(group => {
    const items = group.items.filter(item => hasPermission(item.permission))
    const goals = items.filter(item => OWN_GOAL.includes(item.permission))
    if (isAdmin || !goals.length) return { ...group, items }
    const entry = { ...(goals.find(item => item.permission === 'goal-pace') || goals[0]), label: OWN_GOAL_LABEL }
    const at = items.indexOf(goals[0])
    const rest = items.filter(item => !OWN_GOAL.includes(item.permission))
    return { ...group, items: [...rest.slice(0, at), entry, ...rest.slice(at)] }
  }).filter(group => group.items.length)
}
// A screen opened by a list has no id of its own to assign to a user.
export const isAssignable = screen => typeof screen.permission === 'string'
export const hasAnyPermission = (granted, permission) => [].concat(permission).some(id => granted[id] === true)
export function permissionsFromUser(user) {
  const raw = user?.roles?.dashboard || []
  const permissions = Array.isArray(raw) ? raw : Object.keys(raw).filter(key => raw[key] === true)
  return { permissions, isAdmin: permissions.includes('admin') }
}
export function canAccess(user, permission) {
  const access = permissionsFromUser(user)
  return access.isAdmin || access.permissions.includes(permission)
}
