/* eslint-disable react/prop-types -- Internal display component receives aggregate metrics only. */
import { cohortRate, count, currency, hasActivity, meetingOutcome, noShowRate, rate } from './mbaSalesModel'

const ROLE = { admin: 'admin', head: 'gestão', vendedor: 'vendedor', sdr: 'SDR' }
function Row({ name, role, metrics: m, isMe }) {
  const contacted = rate(m.leadsContacted.newLeads.contacted, m.leadsContacted.newLeads.received, 10)
  const noShow = noShowRate(m.meetings, 10), perMeeting = cohortRate(m.cohort, 'close', 10)
  const held = meetingOutcome(m.meetings, 'held'), absence = meetingOutcome(m.meetings, 'noShow')
  return <tr className={isMe ? 'is-me' : undefined}>
    <th scope="row">{name}{role && <small>{ROLE[role] ?? role}</small>}</th>
    <td className="number">{count(m.leadsReceived.leads)}</td>
    <td className="number">{count(m.leadsAttempted?.leads)}</td>
    <td className="number">{count(m.leadsContacted.leads)}<small>{contacted.text} dos novos</small></td>
    <td className="number">{count(m.calls.attempted)}<small>{count(m.calls.answered)} atendidas</small></td>
    <td className="number">{m.meetings ? count(m.meetings.scheduled) : '—'}{m.meetings && <small>{count(m.meetings.cancelled)} canceladas</small>}</td>
    <td className="number">{held.text}{m.meetings && !held.unconfirmed && <small>Confirmadas</small>}{m.meetings?.withoutOutcome > 0 && <small>{held.notice}</small>}</td>
    <td className="number">{absence.text}{m.meetings && !absence.unconfirmed && <small>Confirmados</small>}<small>{noShow.text}</small></td>
    <td className="number">{count(m.sales.won)}<small>{currency(m.sales.valueCents)}</small></td>
    <td className="number">{perMeeting.text}{perMeeting.small && <small>Amostra pequena</small>}</td>
  </tr>
}

export default function MbaSalesTeam({ data }) {
  const own = data.view === 'own'
  const unassigned = data.unassigned
  const hasUnassigned = hasActivity(unassigned)
  return <section className="surface-panel mba-team" aria-labelledby="mba-team-title">
    <h2 id="mba-team-title">{own ? 'Meus números' : 'Por vendedor'}</h2>
    <p>{own ? 'Só os seus números neste período. Tentativas, contatos e ligações ficam com quem fez; reuniões e vendas, com o responsável pelo negócio no momento.'
      : 'Tentativas, contatos e ligações ficam com quem fez; reuniões e vendas, com o responsável pelo negócio no momento. A soma das linhas pode passar do total do time, que conta cada lead uma vez.'} A conversão acompanha as oportunidades atribuídas ao vendedor na entrada da coorte.</p>
    <div className="table-responsive"><table className="data-table">
      <thead><tr><th scope="col">Vendedor</th><th scope="col" className="number">Recebidos</th><th scope="col" className="number">Com tentativa</th><th scope="col" className="number">Contato efetivo</th><th scope="col" className="number">Ligações 3C</th>
        <th scope="col" className="number">Agendadas</th><th scope="col" className="number">Realizadas</th><th scope="col" className="number">No-show</th><th scope="col" className="number">Vendas</th><th scope="col" className="number">Reunião → venda (coorte)</th></tr></thead>
      <tbody>
        {data.people.map(p => <Row key={p.id} name={p.name} role={p.crmRole} metrics={p.metrics} isMe={p.isMe && !own} />)}
        {!own && hasUnassigned && <Row name="Sem responsável" metrics={unassigned} />}
      </tbody>
    </table></div>
  </section>
}
