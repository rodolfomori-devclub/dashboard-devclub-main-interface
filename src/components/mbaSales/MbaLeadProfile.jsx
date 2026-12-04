import { useState } from 'react'
import PropTypes from 'prop-types'
import { count, PROFILE_INCOME, PROFILE_INVESTMENT, profileConversion, rate } from './mbaSalesModel'

export default function MbaLeadProfile({ profile }) {
  const [mode, setMode] = useState('leads')
  const total = profile?.total, coverage = profile?.coverage
  const matrixValue = row => <><strong>{mode === 'leads' ? count(row?.leads) : profileConversion(row?.won, row?.leads)}</strong>
    <small>{mode === 'leads' ? `${count(row?.won)} com venda` : `${count(row?.leads)} leads`}</small></>
  const distribution = (title, bands, rows) => <div className="mba-profile-distribution">
    <h3>{title}</h3>
    <div className="table-responsive" tabIndex={0} role="region" aria-label={`Tabela de ${title.toLocaleLowerCase('pt-BR')}`}>
      <table className="data-table" aria-label={title}>
        <thead><tr><th scope="col">Faixa mensal</th><th scope="col">Leads</th><th scope="col">% da base</th><th scope="col">Com contato efetivo</th>
          <th scope="col">Com agendamento</th><th scope="col">Com reunião realizada</th><th scope="col">Com venda</th><th scope="col">Venda / leads</th><th scope="col">No-show</th></tr></thead>
        <tbody>{bands.map(([band, label]) => {
          const row = rows.find(item => item.band === band)
          return <tr key={band}><th scope="row">{label}</th><td className="number">{count(row?.leads)}</td><td className="number">{rate(row?.leads, total.leads, 1).text}</td>
            {['contacted', 'scheduled', 'held', 'won'].map(key => <td className="number" key={key}>{count(row?.[key])}</td>)}
            <td className="number">{profileConversion(row?.won, row?.leads)}</td><td className="number">{profileConversion(row?.meetingsNoShow, row ? row.meetingsHeld + row.meetingsNoShow : null)}
              {row?.meetingsWithoutOutcome > 0 && <small>{count(row.meetingsWithoutOutcome)} sem desfecho</small>}</td></tr>
        })}</tbody>
      </table>
    </div>
  </div>
  return <section className="surface-panel mba-profile" aria-labelledby="mba-profile-title">
    <h2 id="mba-profile-title">Perfil e conversão dos leads</h2>
    <p>Renda líquida mensal declarada e orçamento mensal para a pós-graduação.</p>
    {!profile ? <p className="notice">Perfil dos leads indisponível nesta consulta. Não há base para mostrar a distribuição.</p> : <>
      <p className="mba-profile-base"><strong>{count(total.leads)} leads recebidos</strong> · Cada lead entra uma vez, com o responsável pela primeira entrada nos funis escolhidos.</p>
      {total.leads === 0 ? <p className="notice">Nenhum lead novo nesta base para o período e os filtros selecionados.</p> : <>
        <div className="mba-profile-coverage">
          {[[coverage.incomeKnown, 'Renda líquida com faixa identificada'], [coverage.investmentKnown, 'Orçamento com faixa identificada'], [coverage.bothKnown, 'Ambas as faixas identificadas']].map(([n, label]) =>
            <article className="stat-card" key={label}><span className="label">{label}</span><strong className="value">{count(n)}</strong><small>{rate(n, total.leads, 1).text} da base de {count(total.leads)} leads</small></article>)}
        </div>
        {profile.status === 'partial' && <p className="notice">Perfil parcial. Consulte as faixas “Outra resposta” e “Não informado” e os avisos abaixo antes de comparar conversões.</p>}
        <p className="mba-profile-note">“Sem ganhos no momento” e “Não posso investir” são respostas informadas. “Outra resposta” não tem faixa identificada; “Não informado” indica ausência de informação ou conflito.</p>
        {coverage.undatedLeads > 0 && <p className="mba-profile-note">{count(coverage.undatedLeads)} {coverage.undatedLeads === 1 ? 'lead com respostas sem data' : 'leads com respostas sem data'}: registros antigos podem não refletir o perfil naquele período.</p>}
        {coverage.conflictingLeads > 0 && <p className="mba-profile-note">{count(coverage.conflictingLeads)} {coverage.conflictingLeads === 1 ? 'lead com respostas conflitantes' : 'leads com respostas conflitantes'}: os campos em conflito ficam em “Não informado”.</p>}
        {distribution('Renda líquida mensal', PROFILE_INCOME, profile.income)}
        {distribution('Orçamento mensal para a pós', PROFILE_INVESTMENT, profile.investment)}
        <div className="mba-profile-cross-heading"><div><h3>Renda líquida × orçamento mensal</h3><p>Linhas: renda líquida mensal. Colunas: orçamento mensal para a pós.</p></div>
          <label>Exibir no cruzamento<select value={mode} onChange={event => setMode(event.target.value)}><option value="leads">Leads</option><option value="conversion">Conversão em vendas</option></select></label></div>
        <div className="table-responsive" tabIndex={0} role="region" aria-label="Tabela de cruzamento do perfil">
          <table className="data-table mba-profile-matrix" aria-label="Renda líquida mensal × orçamento mensal">
            <thead><tr><th scope="col">Renda líquida / orçamento</th>{PROFILE_INVESTMENT.map(([band, label]) => <th scope="col" key={band}>{label}</th>)}<th scope="col">Total</th></tr></thead>
            <tbody>{PROFILE_INCOME.map(([income, label]) => <tr key={income}><th scope="row">{label}</th>{PROFILE_INVESTMENT.map(([investment]) =>
              <td key={investment} data-profile-cell data-income={income} data-investment={investment}>{matrixValue(profile.cross.find(row => row.incomeBand === income && row.investmentBand === investment))}</td>)}
              <td>{matrixValue(profile.income.find(row => row.band === income))}</td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total</th>{PROFILE_INVESTMENT.map(([band]) => <td key={band}>{matrixValue(profile.investment.find(row => row.band === band))}</td>)}<td>{matrixValue(total)}</td></tr></tfoot>
          </table>
        </div>
        <p className="mba-profile-note">Conversão em vendas = leads com venda ÷ leads da faixa. Abaixo de 10 leads, mostramos a contagem e avisamos sobre a amostra pequena. No-show usa ausências ÷ (presenças + ausências confirmadas); reuniões sem desfecho ficam fora.</p>
      </>}
      <p className="mba-profile-note">Esta base acompanha leads novos do período, sem importações, testes ou arquivados. Contatos, agendamentos, realizadas e vendas contam leads únicos; no-show conta reuniões, e um lead pode ter mais de uma. A atribuição considera o responsável na entrada, mesmo que outra pessoa tenha ligado. Usa a última resposta conhecida até o período escolhido, com aviso para registros antigos sem data.</p>
    </>}
  </section>
}

MbaLeadProfile.propTypes = { profile: PropTypes.shape({ total: PropTypes.object.isRequired, coverage: PropTypes.object.isRequired,
  status: PropTypes.oneOf(['complete', 'partial']).isRequired, income: PropTypes.array.isRequired, investment: PropTypes.array.isRequired, cross: PropTypes.array.isRequired }) }
