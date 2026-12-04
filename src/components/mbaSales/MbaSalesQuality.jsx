/* eslint-disable react/prop-types -- Internal display component receives aggregate metrics only. */
import { count } from './mbaSalesModel'

const SEMANTIC = { entrada: 'entrada', tentativa: 'tentativa de contato', conexao: 'em conversa', desqualificado: 'desqualificado', agendado: 'reunião agendada',
  no_show: 'no-show', realizada: 'reunião realizada', proposta: 'proposta', negociacao: 'negociação', acompanhamento: 'acompanhamento', ganho: 'ganho', perdido: 'perdido', desconhecida: 'sem classificação' }
const time = value => value ? new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : 'Não informado'

export default function MbaSalesQuality({ data }) {
  const q = data.quality, coverage = data.coverage
  const items = q ? [
    ['Reuniões passadas há mais de 7 dias, ainda sem desfecho', q.meetingsPendingOver7d],
    ['Leads recebidos sem tentativa humana depois de 48 h', q.receivedWithoutAttempt48h],
    ['Reuniões passadas sem presença ou ausência confirmada', q.meetingsWithoutOutcome],
    ['Reuniões com desfechos divergentes', q.meetingOutcomeConflicts ?? 0],
    ['Desfechos manuais sem vínculo único com uma reunião', q.meetingOutcomesUnmatched ?? 0],
    ['Movimentações feitas por automação ou IA (não contam como contato)', q.automationMoves],
    ['Ligações 3C sem vínculo com um lead no CRM', q.callsUnlinked],
    ['Ligações 3C sem vendedor identificado', coverage?.callsUnassigned],
    ['Ligações atendidas sem classificação de contato com a pessoa certa', coverage?.unknownContactOutcome],
  ] : []
  return <>
    {q && <section className="surface-panel mba-quality" aria-labelledby="mba-quality-title">
      <h2 id="mba-quality-title">Qualidade do registro</h2><p>O que deixa os números menos precisos. Quanto mais perto de zero, mais confiável o painel.</p>
      <ul>{items.map(([label, value]) => <li key={label}><strong>{count(value)}</strong><span>{label}</span></li>)}</ul>
    </section>}
    <details className="surface-panel mba-method">
      <summary>Como contamos</summary>
      <dl>{Object.entries(data.definitions || {}).map(([key, text]) => <div key={key}><dt>{{ leadsReceived: 'Leads recebidos', leadsAttempted: 'Tentativa humana', leadsContacted: 'Contato efetivo', calls: 'Ligações 3C', meetings: 'Reuniões e no-show', sales: 'Vendas', cohort: 'Coorte de oportunidades', leadProfile: 'Perfil e conversão dos leads' }[key] ?? key}</dt><dd>{text}</dd></div>)}</dl>
      {data.mapping?.byPipeline.map(p => <p key={p.pipelineId}><strong>{data.pipelines.find(item => item.id === p.pipelineId)?.name ?? 'Funil'}:</strong> {p.stages.filter(s => s.active).map(s => `${s.name} → ${SEMANTIC[s.semantic] ?? s.semantic}`).join(' · ')}</p>)}
      <p>Fontes: 3C para ligações; CRM DevClub para oportunidades, agenda e vendas ganhas. Gerado às {time(data.generatedAt)}; esta tela guarda a consulta por até 1 minuto (5 minutos para períodos fechados).
        {coverage?.callsLinkedShare !== null && coverage?.callsLinkedShare !== undefined ? ` ${Math.round(coverage.callsLinkedShare * 100)}% das ligações têm vínculo com um lead.` : ''}
        {coverage?.humanSignalFrom && data.period.since < coverage.humanSignalFrom ? ` Antes de ${new Date(`${coverage.humanSignalFrom}T12:00:00Z`).toLocaleDateString('pt-BR')} o CRM não separa movimentação manual de automação; a cobertura de atividade humana é parcial.` : ''}</p>
      <p>Desfechos registrados na agenda ou nas etapas Realizada/No-show do CRM; por data da reunião. Gravação, proposta ou venda não comprovam presença numa reunião.</p>
      <p>No-show = ausências confirmadas ÷ (presenças + ausências confirmadas). Reuniões canceladas, futuras ou sem desfecho ficam fora dessa taxa.</p>
      <p>Agendadas contam a criação no período, exceto canceladas; as ainda não encerradas pertencem a esse grupo. Realizadas, no-shows, canceladas e passadas sem desfecho usam a data da reunião. São recortes diferentes, por isso esses números não formam uma soma.</p>
      <p>Na 3C, contato efetivo exige a classificação de contato com a pessoa certa. Atender a ligação ou conversar com um agente não basta; sem essa classificação, o contato fica sem confirmação.</p>
      <p>A coorte conta oportunidades que entraram no período. Cada conversão exige as duas etapas na ordem correta, na mesma oportunidade, com datas dentro do período e até a consulta se ainda estiver em aberto. Confirmações posteriores de reunião podem revisar os resultados de períodos passados, mantendo a data da reunião. Um lead pode ter mais de uma oportunidade. A atribuição ao vendedor considera o responsável na entrada.</p>
    </details>
  </>
}
