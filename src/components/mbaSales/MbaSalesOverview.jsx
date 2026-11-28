/* eslint-disable react/prop-types -- Internal display components receive aggregate metrics only. */
import { ChartPanel } from '../charts/AnalyticsVisuals'
import { ReferenceChart } from '../charts/ReferenceChart'
import { count, currency, duration, funnelSteps, noShowRate, rate } from './mbaSalesModel'

function Card({ label, value, children, warn }) {
  return <article className={`stat-card mba-card${warn ? ' is-partial' : ''}`}><span className="label">{label}</span><strong className="value">{value}</strong>{children}</article>
}
// A small base reads "x de y <base>"; a full one reads "z% <base>".
const rateLine = (value, smallBase, fullBase) => value.small ? `${value.text} ${smallBase} · amostra pequena` : `${value.text} ${fullBase}`

export default function MbaSalesOverview({ metrics, daily, status, minimum, today }) {
  const m = metrics, meetings = m.meetings, contacted = m.leadsContacted
  const ticketBase = m.sales.won - m.sales.valueMissing
  const steps = funnelSteps(m), top = Math.max(1, steps[0]?.value ?? 1)
  return <>
    <section className="stat-grid mba-cards" aria-label="Indicadores do período">
      <Card label="Leads recebidos" value={count(m.leadsReceived.leads)}><small>{m.leadsReceived.imported ? `${count(m.leadsReceived.imported)} importados ficam à parte` : 'Entradas nos funis no período'}</small></Card>
      <Card label="Leads contatados" value={count(contacted.leads)} warn={status.leadsContacted !== 'complete'}>
        <small>{rateLine(rate(contacted.newLeads.contacted, contacted.newLeads.received, minimum), 'leads novos já tiveram tentativa', 'dos leads novos já tiveram tentativa')}</small>
        <small>1ª tentativa: mediana {duration(contacted.firstAttempt.medianMinutes)} · 90% em até {duration(contacted.firstAttempt.p90Minutes)}</small>
      </Card>
      <Card label="Ligações humanas" value={count(m.calls.attempted)}><small>{count(m.calls.answered)} atendidas · {count(m.calls.connected)} conversas de 30 s ou mais · {count(m.calls.minutes)} min</small></Card>
      <Card label="Reuniões agendadas" value={meetings ? count(meetings.scheduled) : 'Não informado'} warn={!meetings}><small>{meetings ? `${count(meetings.pending)} ainda aguardando desfecho` : 'Etapas de reunião não configuradas'}</small></Card>
      <Card label="Reuniões realizadas" value={meetings ? count(meetings.held) : 'Não informado'} warn={!meetings}><small>{meetings?.unscheduled ? `${count(meetings.unscheduled)} sem agendamento no CRM` : 'Card movido para Reunião realizada ou etapa depois dela'}</small></Card>
      <Card label="No-shows" value={meetings ? count(meetings.noShow) : 'Não informado'} warn={!meetings}><small>{meetings ? rateLine(noShowRate(meetings, minimum), 'reuniões com desfecho', 'das reuniões com desfecho') : 'Etapas de reunião não configuradas'}</small></Card>
      <Card label="Vendas ganhas no CRM" value={count(m.sales.won)}><small>{currency(m.sales.valueCents)}{ticketBase > 0 ? ` · ticket ${currency(Math.round(m.sales.valueCents / ticketBase))}` : ''}{m.sales.valueMissing ? ` · ${count(m.sales.valueMissing)} sem valor` : ''}</small></Card>
      <Card label="Vendas ÷ reuniões realizadas" value={meetings ? rate(m.sales.won, meetings.held, minimum).text : 'Não informado'}><small>{meetings && rate(m.sales.won, meetings.held, minimum).small ? 'Amostra pequena · ' : ''}Relação no período, não é conversão</small></Card>
    </section>
    <section className="surface-panel mba-funnel" aria-labelledby="mba-funnel-title">
      <h2 id="mba-funnel-title">Funil do período</h2><p>Contagens do período, não é coorte: um lead pode entrar num mês e comprar no outro.</p>
      <ol>{steps.map(step => <li key={step.label}><span>{step.label}</span><span className="mba-bar" aria-hidden="true"><i style={{ width: `${step.value === null ? 0 : Math.min(100, step.value / top * 100)}%` }} /></span><strong>{step.value === null ? 'Não informado' : count(step.value)}</strong></li>)}</ol>
    </section>
    <div className="mba-charts">
      <ChartPanel title="Leads por dia" description="Recebidos e contatados no dia, horário de Brasília."><ReferenceChart rows={daily} height={280} referenceDate={today}
        series={[{ key: 'leadsReceived', label: 'Recebidos', unit: 'count' }, { key: 'leadsContacted', label: 'Contatados', unit: 'count' }]} /></ChartPanel>
      <ChartPanel title="Reuniões e vendas por dia" description="Agendadas na data do agendamento; realizadas, no-shows e vendas na data do desfecho."><ReferenceChart rows={daily} height={280} mode="bar" referenceDate={today}
        series={[{ key: 'meetingsScheduled', label: 'Agendadas', unit: 'count' }, { key: 'meetingsHeld', label: 'Realizadas', unit: 'count' }, { key: 'noShows', label: 'No-shows', unit: 'count' }, { key: 'salesWon', label: 'Vendas', unit: 'count' }]} /></ChartPanel>
    </div>
  </>
}
