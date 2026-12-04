// Pure helpers of the Painel de vendas MBA: period presets, URL filters, rates with a minimum sample.
import { brazilDate } from '../../utils/goalPace.js'

export const PRESETS = [['hoje', 'Hoje'], ['7d', 'Últimos 7 dias'], ['30d', 'Últimos 30 dias'], ['mes', 'Mês atual'], ['mes-anterior', 'Mês anterior'], ['personalizado', 'Personalizado']]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const shift = (date, days) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value
export const todayInBrazil = () => brazilDate()

export function presetRange(preset, today) {
  if (preset === 'hoje') return { from: today, to: today }
  if (preset === '7d') return { from: shift(today, -6), to: today }
  if (preset === '30d') return { from: shift(today, -29), to: today }
  if (preset === 'mes') return { from: `${today.slice(0, 7)}-01`, to: today }
  if (preset === 'mes-anterior') {
    const last = shift(`${today.slice(0, 7)}-01`, -1)
    return { from: `${last.slice(0, 7)}-01`, to: last }
  }
  return null
}
export const validRange = ({ from, to }, today) => validDate(from) && validDate(to) && from >= '2020-01-01' && from <= to && to <= today
  && (Date.parse(to) - Date.parse(from)) / 86400000 <= 365

// Filters live in the URL so a view can be shared and reloaded. Anything invalid falls back to the current month.
export function parseFilters(params, today) {
  const preset = PRESETS.some(([id]) => id === params.get('periodo')) ? params.get('periodo') : 'mes'
  const range = preset === 'personalizado' ? { from: params.get('de'), to: params.get('ate') } : presetRange(preset, today)
  const pipelines = (params.get('funis') || '').split(',').map(id => id.trim().toLowerCase()).filter(id => UUID.test(id))
  if (!validRange(range, today)) return { preset: 'mes', ...presetRange('mes', today), pipelines: pipelines.length ? [...new Set(pipelines)].sort() : null, person: params.get('vendedor') || '' }
  return { preset, ...range, pipelines: pipelines.length ? [...new Set(pipelines)].sort() : null, person: params.get('vendedor') || '' }
}
export function filtersToParams({ preset, from, to, pipelines, person }) {
  const params = { periodo: preset }
  if (preset === 'personalizado') Object.assign(params, { de: from, ate: to })
  if (pipelines?.length) params.funis = pipelines.join(',')
  if (person) params.vendedor = person
  return params
}
export const apiPath = ({ from, to, pipelines }) => `/sales-panels/mba?${new URLSearchParams({ from, to, ...(pipelines?.length ? { pipelineIds: pipelines.join(',') } : {}) })}`

// Team totals come from the CRM (distinct people); a person's view is their own row, never a sum.
export function selectView(data, personId) {
  const person = personId && data?.view === 'team' ? data.people.find(p => p.id === personId) : null
  return person ? { metrics: person.metrics, daily: person.daily, person } : { metrics: data?.totals ?? null, daily: data?.daily ?? [], person: null }
}
export const hasActivity = metrics => Boolean(metrics && [metrics.leadsReceived.leads, metrics.leadsReceived.imported, metrics.leadsAttempted?.leads,
  metrics.leadsContacted.leads, metrics.calls.attempted, metrics.sales.won, metrics.cohort?.received, ...Object.values(metrics.meetings ?? {})].some(value => value > 0))

const number = new Intl.NumberFormat('pt-BR')
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const count = value => Number.isSafeInteger(value) && value >= 0 ? number.format(value) : 'Não informado'
export const currency = cents => Number.isSafeInteger(cents) && cents >= 0 ? money.format(cents / 100) : 'Não informado'
export function duration(minutes) {
  if (!Number.isSafeInteger(minutes) || minutes < 0) return 'Não informado'
  if (minutes < 60) return `${minutes} min`
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
  return `${Math.round(minutes / 1440)} dias`
}
// A rate needs a minimum base; below it the screen shows "x de y · amostra pequena" instead of a percentage.
export function rate(numerator, denominator, minimum = 20) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) return { text: '—', small: false }
  const percent = `${(numerator / denominator * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  return denominator < minimum ? { text: `${count(numerator)} de ${count(denominator)}`, small: true, percent } : { text: percent, small: false }
}
export const noShowRate = (meetings, minimum) => meetings ? rate(meetings.noShow, meetings.noShow + meetings.held, minimum) : { text: '—', small: false }
export const cohortRate = (cohort, key, minimum) => rate(cohort?.conversions?.[key]?.converted, cohort?.conversions?.[key]?.eligible, minimum)

export const PROFILE_INCOME = [['none', 'Sem ganhos no momento'], ['1_2k', 'R$ 1 mil a R$ 2 mil'], ['3_5k', 'R$ 3 mil a R$ 5 mil'],
  ['6_8k', 'R$ 6 mil a R$ 8 mil'], ['9k_plus', 'Acima de R$ 9 mil'], ['other', 'Outra resposta'], ['unknown', 'Não informado']]
export const PROFILE_INVESTMENT = [['none', 'Não posso investir'], ['500_700', 'R$ 500 a R$ 700'], ['800_1000', 'R$ 800 a R$ 1.000'],
  ['1100_1500', 'R$ 1.100 a R$ 1.500'], ['other', 'Outra resposta'], ['unknown', 'Não informado']]
export function profileConversion(numerator, denominator) {
  if (![numerator, denominator].every(n => Number.isSafeInteger(n) && n >= 0) || numerator > denominator) return 'Não informado'
  if (!denominator) return '— · sem base'
  const result = rate(numerator, denominator, 10)
  return result.small ? `${result.text} · amostra pequena` : `${result.text} (${count(numerator)} de ${count(denominator)})`
}

export function meetingOutcome(meetings, key) {
  const unconfirmed = meetings?.held === 0 && meetings?.noShow === 0 && meetings?.withoutOutcome > 0
  const raw = meetings?.[key]
  const value = unconfirmed ? 'Sem confirmação' : Number.isSafeInteger(raw) && raw >= 0 ? raw : null
  const pending = meetings?.withoutOutcome
  const notice = !meetings ? 'Agenda do CRM indisponível.' : pending > 0
    ? `${unconfirmed ? '' : 'Contagem parcial: '}${count(pending)} ${pending === 1 ? 'reunião passada aguarda' : 'reuniões passadas aguardam'} confirmação de presença ou ausência.`
    : 'Nenhuma reunião passada sem desfecho.'
  return { value, text: typeof value === 'string' ? value : count(value), unconfirmed, notice }
}

export function funnelSteps(metrics) {
  if (!metrics) return []
  const cohort = metrics.cohort
  return [
    ['Oportunidades recebidas', 'received', null, ''],
    ['Com tentativa humana', 'attempted', 'attempt', 'Da entrada à tentativa'],
    ['Com contato efetivo', 'contacted', 'contact', 'Da tentativa ao contato'],
    ['Com reunião agendada', 'scheduled', 'schedule', 'Do contato ao agendamento'],
    ['Com reunião realizada', 'held', 'attendance', 'Do agendamento à realização'],
    ['Com proposta enviada', 'proposed', 'proposal', 'Da reunião à proposta'],
    ['Ganhas no CRM', 'won', 'close', 'Da reunião realizada à venda'],
  ].map(([label, key, conversion, conversionLabel]) => ({ label, value: cohort?.[key] ?? null, conversion, conversionLabel }))
}
