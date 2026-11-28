// Excel/CSV/PDF export of the Painel de vendas MBA (team view only). Aggregates only: no lead data
// reaches this screen, so none can reach the file.
const day = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
const value = n => Number.isSafeInteger(n) ? n : null
const reais = cents => Number.isSafeInteger(cents) ? cents / 100 : null

function indicators(m) {
  return [
    ['Leads recebidos', value(m.leadsReceived.leads)], ['Leads importados (à parte)', value(m.leadsReceived.imported)],
    ['Leads contatados', value(m.leadsContacted.leads)], ['Contatados por movimentação do card', value(m.leadsContacted.byMove)],
    ['Contatados por ligação', value(m.leadsContacted.byCall)], ['Leads novos do período', value(m.leadsContacted.newLeads.received)],
    ['Leads novos já tentados', value(m.leadsContacted.newLeads.contacted)], ['1ª tentativa: mediana (min)', value(m.leadsContacted.firstAttempt.medianMinutes)],
    ['1ª tentativa: p90 (min)', value(m.leadsContacted.firstAttempt.p90Minutes)], ['Ligações humanas', value(m.calls.attempted)],
    ['Ligações atendidas', value(m.calls.answered)], ['Conversas de 30 s ou mais', value(m.calls.connected)], ['Minutos em ligação', value(m.calls.minutes)],
    ['Reuniões agendadas', value(m.meetings?.scheduled)], ['Reuniões realizadas', value(m.meetings?.held)], ['No-shows', value(m.meetings?.noShow)],
    ['Reuniões sem desfecho', value(m.meetings?.withoutOutcome)], ['Reuniões aguardando desfecho', value(m.meetings?.pending)],
    ['Vendas ganhas no CRM', value(m.sales.won)], ['Valor das vendas ganhas (R$)', reais(m.sales.valueCents)], ['Vendas sem valor no CRM', value(m.sales.valueMissing)],
  ]
}

export function buildMbaSalesReport(data, filters) {
  const names = data.pipelines.filter(p => !filters.pipelines || filters.pipelines.includes(p.id)).map(p => p.name).join(', ')
  return {
    title: 'Painel de vendas MBA', filename: `vendas-mba-${filters.from}-${filters.to}`,
    context: [
      ['Período', `${day(filters.from)} a ${day(filters.to)}, horário de Brasília`], ['Funis', names || 'Funis do MBA'],
      ['Fonte', 'CRM DevClub e ligações do Tell, só agregados. Nenhum dado de lead.'],
      ['Venda', 'Negócio ganho no CRM. Não é venda paga.'],
      ['Gerado em', new Date(data.generatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })],
    ],
    sheets: [
      { name: 'Indicadores', headers: ['Indicador', 'Time'], rows: indicators(data.totals) },
      { name: 'Vendedores', headers: ['Indicador', ...data.people.map(p => p.name)],
        rows: indicators(data.totals).map(([label], index) => [label, ...data.people.map(p => indicators(p.metrics)[index][1])]) },
      { name: 'Por dia', headers: ['Data', 'Leads recebidos', 'Leads contatados', 'Ligações', 'Reuniões agendadas', 'Reuniões realizadas', 'No-shows', 'Vendas'],
        rows: data.daily.map(d => [day(d.date), d.leadsReceived, d.leadsContacted, d.callsAttempted, d.meetingsScheduled, d.meetingsHeld, d.noShows, d.salesWon]) },
    ],
  }
}
