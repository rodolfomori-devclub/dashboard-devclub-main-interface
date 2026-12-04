// Excel/CSV/PDF export of the Painel de vendas MBA (team view only). Aggregates only: no lead data
// reaches this screen, so none can reach the file.
import { funnelSteps, hasActivity, meetingOutcome, PROFILE_INCOME, PROFILE_INVESTMENT, profileConversion, rate, selectView } from '../components/mbaSales/mbaSalesModel.js'
const day = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
const value = n => Number.isSafeInteger(n) ? n : null
const reais = cents => Number.isSafeInteger(cents) ? cents / 100 : null

function indicators(m) {
  const steps = funnelSteps(m)
  const conversions = [...steps.filter(step => step.conversion).map(step => [step.conversion, `Conversão: ${step.conversionLabel}`]), ['overall', 'Conversão total da coorte']]
  return [
    ['Leads recebidos', value(m.leadsReceived.leads)], ['Leads importados (à parte)', value(m.leadsReceived.imported)],
    ['Leads com tentativa humana', value(m.leadsAttempted?.leads)], ['Tentados por movimentação do card', value(m.leadsAttempted?.byMove)],
    ['Tentados por ligação', value(m.leadsAttempted?.byCall)], ['Leads novos do período', value(m.leadsAttempted?.newLeads.received)],
    ['Leads novos já tentados', value(m.leadsAttempted?.newLeads.contacted)], ['1ª tentativa: mediana (min)', value(m.leadsAttempted?.firstAttempt.medianMinutes)],
    ['1ª tentativa: p90 (min)', value(m.leadsAttempted?.firstAttempt.p90Minutes)],
    ['Leads com contato efetivo', value(m.leadsContacted.leads)], ['Contatos efetivos por movimentação do card', value(m.leadsContacted.byMove)],
    ['Contatos efetivos por ligação', value(m.leadsContacted.byCall)], ['Ligações 3C', value(m.calls.attempted)],
    ['Ligações atendidas', value(m.calls.answered)], ['Conversas com agente', value(m.calls.connected)], ['Minutos em ligação', value(m.calls.minutes)],
    ['Reuniões agendadas', value(m.meetings?.scheduled)], ['Reuniões realizadas', meetingOutcome(m.meetings, 'held').value], ['No-shows', meetingOutcome(m.meetings, 'noShow').value],
    ['Reuniões canceladas', value(m.meetings?.cancelled)], ['Reuniões passadas sem desfecho', value(m.meetings?.withoutOutcome)], ['Reuniões ainda não encerradas (criadas no período)', value(m.meetings?.pending)],
    ['Confirmação dos desfechos', meetingOutcome(m.meetings, 'held').notice],
    ['Vendas ganhas no CRM', value(m.sales.won)], ['Valor das vendas ganhas (R$)', reais(m.sales.valueCents)], ['Vendas sem valor no CRM', value(m.sales.valueMissing)],
    ...steps.map(step => [`Coorte: ${step.label.toLocaleLowerCase('pt-BR')}`, value(step.value)]),
    ...conversions.flatMap(([key, label]) => [[`${label}: oportunidades convertidas`, value(m.cohort?.conversions?.[key]?.converted)],
      [`${label}: oportunidades elegíveis`, value(m.cohort?.conversions?.[key]?.eligible)]]),
  ]
}

function profileSheets(scopes) {
  const headers = ['Leads', '% da base', 'Leads com contato efetivo', 'Leads com agendamento', 'Leads com reunião realizada', 'Leads com venda',
    'Conversão em vendas', 'Reuniões realizadas', 'No-shows confirmados', 'Taxa de no-show', 'Reuniões sem desfecho', 'Qualidade do perfil']
  const status = profile => !profile ? 'Indisponível' : profile.status === 'partial' ? 'Parcial' : 'Completo'
  const values = (row, profile) => [row.leads, rate(row.leads, profile.total.leads, 1).text, row.contacted, row.scheduled, row.held, row.won,
    profileConversion(row.won, row.leads), row.meetingsHeld, row.meetingsNoShow, profileConversion(row.meetingsNoShow, row.meetingsHeld + row.meetingsNoShow), row.meetingsWithoutOutcome, status(profile)]
  const labels = { income: new Map(PROFILE_INCOME), investment: new Map(PROFILE_INVESTMENT) }
  return [
    { name: 'Perfil - cobertura', headers: ['Escopo', 'Qualidade do perfil', 'Leads na base', 'Renda líquida com faixa identificada', 'Orçamento com faixa identificada', 'Ambas as faixas identificadas', 'Leads com respostas sem data', 'Leads com respostas conflitantes'],
      rows: scopes.map(({ name, profile }) => [name, status(profile), value(profile?.total.leads), ...['incomeKnown', 'investmentKnown', 'bothKnown', 'undatedLeads', 'conflictingLeads'].map(key => value(profile?.coverage[key]))]) },
    ...[['income', 'Perfil - renda', 'Renda líquida mensal'], ['investment', 'Perfil - orçamento', 'Orçamento mensal para a pós']].map(([key, name, label]) => ({ name, headers: ['Escopo', label, ...headers],
      rows: scopes.flatMap(({ name: scope, profile }) => profile ? profile[key].map(row => [scope, labels[key].get(row.band) ?? 'Não informado', ...values(row, profile)]) : []) })),
    { name: 'Perfil - cruzamento', headers: ['Escopo', 'Renda líquida mensal', 'Orçamento mensal para a pós', ...headers],
      rows: scopes.flatMap(({ name, profile }) => profile ? profile.cross.map(row => [name, labels.income.get(row.incomeBand) ?? 'Não informado', labels.investment.get(row.investmentBand) ?? 'Não informado', ...values(row, profile)]) : []) },
  ]
}

export function buildMbaSalesReport(data, filters) {
  const names = data.pipelines.filter(p => !filters.pipelines || filters.pipelines.includes(p.id)).map(p => p.name).join(', ')
  const view = selectView(data, filters.person)
  const people = view.person ? [view.person] : [...data.people, ...(hasActivity(data.unassigned) ? [{ name: 'Sem responsável', metrics: data.unassigned }] : [])]
  const profileScopes = [{ name: view.person?.name ?? (data.view === 'own' ? 'Seus números' : 'Time inteiro'), profile: view.metrics.leadProfile },
    ...(!view.person && data.view === 'team' ? people.map(p => ({ name: p.name, profile: p.metrics.leadProfile })) : [])]
  return {
    title: 'Painel de vendas MBA', filename: `vendas-mba-${filters.from}-${filters.to}`,
    context: [
      ['Período', `${day(filters.from)} a ${day(filters.to)}, horário de Brasília`], ['Funis', names || 'Funis do MBA'],
      ['Vendedor', view.person?.name ?? 'Time inteiro'],
      ['Fonte', 'CRM DevClub e ligações da 3C, só agregados. Nenhum dado de lead.'],
      ['Venda', 'Negócio ganho no CRM. Não é venda paga.'],
      ['Coorte', 'Oportunidades que entraram no período. Conversões usam a mesma oportunidade e a ordem das etapas, pelas datas dentro do período e até a consulta se ainda em aberto. Confirmações posteriores de reunião podem revisar períodos passados, mantendo a data da reunião. Vendedor atribuído na entrada.'],
      ['No-show', 'Ausências confirmadas ÷ (presenças + ausências confirmadas). Canceladas, futuras e sem desfecho ficam fora.'],
      ['Desfechos de reuniões', 'Desfechos registrados na agenda ou nas etapas Realizada/No-show do CRM; por data da reunião. Sem confirmação indica reuniões passadas sem nenhum desfecho registrado; contagens parciais preservam os resultados confirmados e informam as pendências. Gravação, proposta ou venda não comprovam presença.'],
      ['Datas das reuniões', 'Agendadas: criação no período, exceto canceladas; ainda não encerradas: desse grupo. Realizadas, no-shows, canceladas e passadas sem desfecho: data da reunião. Os recortes não formam uma soma.'],
      ['Perfil dos leads', 'Renda líquida mensal declarada e orçamento mensal para a pós-graduação. Sem ganhos/Não posso investir são respostas informadas; Outra resposta não tem faixa identificada; Não informado indica ausência ou conflito.'],
      ['Base do perfil', 'Leads novos do período, sem importações, testes ou arquivados; cada lead aparece uma vez, atribuído ao responsável na primeira entrada. Usa a última resposta conhecida até o período escolhido; registros antigos sem data são sinalizados.'],
      ['Conversões do perfil', 'Contatos, agendamentos, realizadas e vendas contam leads únicos. Conversão em vendas = leads com venda / leads da faixa. No-show conta reuniões: ausências / (presenças + ausências confirmadas), excluindo pendências. Abaixo de 10, contagem com aviso de amostra pequena; base zero sem taxa.'],
      ['Gerado em', new Date(data.generatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })],
    ],
    sheets: [
      { name: 'Indicadores', headers: ['Indicador', view.person?.name ?? 'Time'], rows: indicators(view.metrics) },
      { name: 'Vendedores', headers: ['Indicador', ...people.map(p => p.name)],
        rows: indicators(view.metrics).map(([label], index) => [label, ...people.map(p => indicators(p.metrics)[index][1])]) },
      { name: 'Por dia', headers: ['Data', 'Leads recebidos', 'Leads com tentativa', 'Leads com contato efetivo', 'Ligações 3C', 'Reuniões agendadas', 'Reuniões realizadas (confirmadas)', 'No-shows (confirmados)', 'Vendas'],
        rows: view.daily.map(d => [day(d.date), d.leadsReceived, value(d.leadsAttempted), d.leadsContacted, d.callsAttempted, d.meetingsScheduled, d.meetingsHeld, d.noShows, d.salesWon]) },
      ...profileSheets(profileScopes),
    ],
  }
}
