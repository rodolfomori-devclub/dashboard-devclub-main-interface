/* eslint-disable react/prop-types -- Internal display component receives aggregate metrics only. */
import { count, currency, noShowRate, rate } from './mbaSalesModel'

const ROLE = { admin: 'admin', head: 'gestão', vendedor: 'vendedor', sdr: 'SDR' }
function Row({ name, role, metrics: m, isMe }) {
  const contacted = rate(m.leadsContacted.newLeads.contacted, m.leadsContacted.newLeads.received, 10)
  const noShow = noShowRate(m.meetings, 10), perMeeting = m.meetings ? rate(m.sales.won, m.meetings.held, 10) : { text: '—' }
  return <tr className={isMe ? 'is-me' : undefined}>
    <th scope="row">{name}{role && <small>{ROLE[role] ?? role}</small>}</th>
    <td className="number">{count(m.leadsReceived.leads)}</td>
    <td className="number">{count(m.leadsContacted.leads)}<small>{contacted.text} dos novos</small></td>
    <td className="number">{count(m.calls.attempted)}<small>{count(m.calls.answered)} atendidas</small></td>
    <td className="number">{m.meetings ? count(m.meetings.scheduled) : '—'}</td>
    <td className="number">{m.meetings ? count(m.meetings.held) : '—'}</td>
    <td className="number">{m.meetings ? count(m.meetings.noShow) : '—'}<small>{noShow.text}</small></td>
    <td className="number">{count(m.sales.won)}<small>{currency(m.sales.valueCents)}</small></td>
    <td className="number">{perMeeting.text}</td>
  </tr>
}

export default function MbaSalesTeam({ data }) {
  const own = data.view === 'own'
  const unassigned = data.unassigned
  const hasUnassigned = unassigned && [unassigned.leadsReceived.leads, unassigned.leadsContacted.leads, unassigned.calls.attempted, unassigned.sales.won, unassigned.meetings?.scheduled ?? 0].some(value => value > 0)
  return <section className="surface-panel mba-team" aria-labelledby="mba-team-title">
    <h2 id="mba-team-title">{own ? 'Meus números' : 'Por vendedor'}</h2>
    <p>{own ? 'Só os seus números neste período. Contatos e ligações ficam com quem fez; reuniões e vendas, com o responsável pelo negócio no momento.'
      : 'Cada número fica com quem agiu: contatos e ligações com quem fez, reuniões e vendas com o responsável pelo negócio no momento. A soma das linhas pode passar do total do time, que conta cada lead uma vez.'}</p>
    <div className="table-responsive"><table className="data-table">
      <thead><tr><th scope="col">Vendedor</th><th scope="col" className="number">Recebidos</th><th scope="col" className="number">Contatados</th><th scope="col" className="number">Ligações</th>
        <th scope="col" className="number">Agendadas</th><th scope="col" className="number">Realizadas</th><th scope="col" className="number">No-show</th><th scope="col" className="number">Vendas</th><th scope="col" className="number">Vendas/realizadas</th></tr></thead>
      <tbody>
        {data.people.map(p => <Row key={p.id} name={p.name} role={p.crmRole} metrics={p.metrics} isMe={p.isMe && !own} />)}
        {!own && hasUnassigned && <Row name="Sem responsável" metrics={unassigned} />}
      </tbody>
    </table></div>
  </section>
}
