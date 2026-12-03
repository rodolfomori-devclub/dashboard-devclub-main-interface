/* eslint-disable react/prop-types -- Internal display components receive aggregate metrics only. */
import { ChartPanel } from '../charts/AnalyticsVisuals'
import { ReferenceChart } from '../charts/ReferenceChart'
import { cohortRate, count, currency, duration, funnelSteps, meetingOutcome, noShowRate, rate } from './mbaSalesModel'

function Card({ label, value, children, warn }) {
  return <article className={`stat-card mba-card${warn ? ' is-partial' : ''}`}><span className="label">{label}</span><strong className="value">{value}</strong>{children}</article>
}
// A small base reads "x de y <base>"; a full one reads "z% <base>".
const rateLine = (value, smallBase, fullBase) => value.small ? `${value.text} ${smallBase} · amostra pequena` : `${value.text} ${fullBase}`

export default function MbaSalesOverview({ metrics, daily, status, minimum, today }) {
  const m = metrics, meetings = m.meetings, attempted = m.leadsAttempted, contacted = m.leadsContacted
  const held = meetingOutcome(meetings, 'held'), noShow = meetingOutcome(meetings, 'noShow')
  const ticketBase = m.sales.won - m.sales.valueMissing
  const steps = funnelSteps(m), top = Math.max(1, steps[0]?.value ?? 1)
  const close = cohortRate(m.cohort, 'close', minimum), overall = cohortRate(m.cohort, 'overall', minimum)
  return <>
    <section className="stat-grid mba-cards" aria-label="Indicadores do período">
      <Card label="Leads recebidos" value={count(m.leadsReceived.leads)}><small>{m.leadsReceived.imported ? `${count(m.leadsReceived.imported)} importados ficam à parte` : 'Entradas nos funis no período'}</small></Card>
      <Card label="Leads com tentativa humana" value={count(attempted?.leads)} warn={status.leadsAttempted !== 'complete'}>
        <small>{rateLine(rate(attempted?.newLeads.contacted, attempted?.newLeads.received, minimum), 'leads novos já tiveram tentativa', 'dos leads novos já tiveram tentativa')}</small>
        <small>1ª tentativa: mediana {duration(attempted?.firstAttempt.medianMinutes)} · 90% em até {duration(attempted?.firstAttempt.p90Minutes)}</small>
      </Card>
      <Card label="Leads com contato efetivo" value={count(contacted.leads)} warn={status.leadsContacted !== 'complete'}>
        <small>{rateLine(rate(contacted.newLeads.contacted, contacted.newLeads.received, minimum), 'leads novos tiveram contato efetivo', 'dos leads novos tiveram contato efetivo')}</small>
        <small>Uma tentativa sem resposta não conta como contato efetivo.</small>
      </Card>
      <Card label="Ligações 3C" value={count(m.calls.attempted)} warn={status.calls !== 'complete'}><small>{count(m.calls.answered)} atendidas · {count(m.calls.connected)} conversas com agente · {count(m.calls.minutes)} min</small></Card>
      <Card label="Reuniões agendadas" value={meetings ? count(meetings.scheduled) : 'Não informado'} warn={!meetings || status.meetings !== 'complete'}>
        <small>{meetings ? `Criadas no período, exceto canceladas. ${count(meetings.pending)} ainda não encerradas.` : 'Agenda do CRM indisponível'}</small>
        {meetings && <small>Pela data da reunião: {count(meetings.cancelled)} canceladas · {count(meetings.withoutOutcome)} passadas sem desfecho.</small>}
      </Card>
      <Card label="Reuniões realizadas" value={held.text} warn={!meetings || status.meetings !== 'complete'}>
        <small>{meetings ? 'Presenças registradas na agenda ou na etapa Realizada do CRM.' : held.notice}</small>
        {meetings?.withoutOutcome > 0 && <small>{held.notice}</small>}
      </Card>
      <Card label="No-shows" value={noShow.text} warn={!meetings || status.meetings !== 'complete'}>
        <small>{meetings ? 'Ausências registradas na agenda ou na etapa No-show do CRM.' : noShow.notice}</small>
        {meetings?.withoutOutcome > 0 && <small>{noShow.notice}</small>}
        {meetings && <small>{noShow.unconfirmed ? 'Taxa indisponível até confirmar os desfechos.' : rateLine(noShowRate(meetings, minimum), 'reuniões com desfecho', 'das reuniões com desfecho')}</small>}
      </Card>
      <Card label="Vendas ganhas no CRM" value={count(m.sales.won)}><small>{currency(m.sales.valueCents)}{ticketBase > 0 ? ` · ticket ${currency(Math.round(m.sales.valueCents / ticketBase))}` : ''}{m.sales.valueMissing ? ` · ${count(m.sales.valueMissing)} sem valor` : ''}</small></Card>
      <Card label="Conversão de reunião em venda" value={close.text} warn={status.cohort !== 'complete'}><small>{close.small ? 'Amostra pequena · ' : ''}Oportunidades da coorte que venderam após uma reunião realizada</small></Card>
    </section>
    <section className="surface-panel mba-funnel" aria-labelledby="mba-funnel-title">
      <h2 id="mba-funnel-title">Funil da mesma coorte</h2><p>Oportunidades que entraram no período selecionado. As taxas seguem a mesma oportunidade e a ordem das etapas, pelas datas dentro do período, até a consulta se ainda estiver em aberto. Confirmações posteriores de reunião podem revisar os resultados de períodos passados. Conversão total: {overall.text}{overall.small ? ' · amostra pequena' : ''}.</p>
      <ol>{steps.map(step => {
        const conversion = cohortRate(m.cohort, step.conversion, minimum)
        return <li key={step.label}><span>{step.label}{step.conversion && <><br /><small>{step.conversionLabel}: {conversion.text}{conversion.small ? ' · amostra pequena' : ''}</small></>}</span><span className="mba-bar" aria-hidden="true"><i style={{ width: `${step.value === null ? 0 : Math.min(100, step.value / top * 100)}%` }} /></span><strong>{step.value === null ? 'Não informado' : count(step.value)}</strong></li>
      })}</ol>
    </section>
    <div className="mba-charts">
      <ChartPanel title="Leads por dia" description="Recebidos, tentados e com contato efetivo no dia, horário de Brasília."><ReferenceChart rows={daily} height={280} referenceDate={today}
        series={[{ key: 'leadsReceived', label: 'Recebidos', unit: 'count' }, { key: 'leadsAttempted', label: 'Com tentativa', unit: 'count' }, { key: 'leadsContacted', label: 'Contato efetivo', unit: 'count' }]} /></ChartPanel>
      <ChartPanel title="Reuniões e vendas por dia" description="Desfechos registrados na agenda ou nas etapas Realizada/No-show do CRM; por data da reunião. Reuniões sem desfecho ficam fora. Vendas na data do ganho."><ReferenceChart rows={daily} height={280} mode="bar" referenceDate={today}
        series={[{ key: 'meetingsScheduled', label: 'Agendadas', unit: 'count' }, { key: 'meetingsHeld', label: 'Realizadas', unit: 'count' }, { key: 'noShows', label: 'No-shows', unit: 'count' }, { key: 'salesWon', label: 'Vendas', unit: 'count' }]} /></ChartPanel>
    </div>
  </>
}
