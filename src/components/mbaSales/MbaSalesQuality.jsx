/* eslint-disable react/prop-types -- Internal display component receives aggregate metrics only. */
import { count } from './mbaSalesModel'

const SEMANTIC = { entrada: 'entrada', tentativa: 'tentativa de contato', conexao: 'em conversa', desqualificado: 'desqualificado', agendado: 'reunião agendada',
  no_show: 'no-show', realizada: 'reunião realizada', proposta: 'proposta', negociacao: 'negociação', acompanhamento: 'acompanhamento', ganho: 'ganho', perdido: 'perdido', desconhecida: 'sem classificação' }
const time = value => value ? new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : 'Não informado'

export default function MbaSalesQuality({ data }) {
  const q = data.quality, coverage = data.coverage
  const items = q ? [
    ['Reuniões agendadas há mais de 7 dias, ainda sem desfecho', q.meetingsPendingOver7d],
    ['Leads recebidos sem tentativa humana depois de 48 h', q.receivedWithoutAttempt48h],
    ['Reuniões que saíram de "Reunião agendada" sem No-Show nem realizada', q.meetingsWithoutOutcome],
    ['Movimentações feitas por automação ou IA (não contam como contato)', q.automationMoves],
    ['Ligações humanas sem vínculo com um lead no CRM', q.callsUnlinked],
  ] : []
  return <>
    {q && <section className="surface-panel mba-quality" aria-labelledby="mba-quality-title">
      <h2 id="mba-quality-title">Qualidade do registro</h2><p>O que deixa os números menos precisos. Quanto mais perto de zero, mais confiável o painel.</p>
      <ul>{items.map(([label, value]) => <li key={label}><strong>{count(value)}</strong><span>{label}</span></li>)}</ul>
    </section>}
    <details className="surface-panel mba-method">
      <summary>Como contamos</summary>
      <dl>{Object.entries(data.definitions || {}).map(([key, text]) => <div key={key}><dt>{{ leadsReceived: 'Leads recebidos', leadsContacted: 'Leads contatados', calls: 'Ligações', meetings: 'Reuniões e no-show', sales: 'Vendas' }[key] ?? key}</dt><dd>{text}</dd></div>)}</dl>
      {data.mapping?.byPipeline.map(p => <p key={p.pipelineId}><strong>{data.pipelines.find(item => item.id === p.pipelineId)?.name ?? 'Funil'}:</strong> {p.stages.filter(s => s.active).map(s => `${s.name} → ${SEMANTIC[s.semantic] ?? s.semantic}`).join(' · ')}</p>)}
      <p>Fonte: CRM DevClub. Gerado às {time(data.generatedAt)}; esta tela guarda a consulta por até 1 minuto (5 minutos para períodos fechados).
        {coverage?.callsLinkedShare !== null && coverage?.callsLinkedShare !== undefined ? ` ${Math.round(coverage.callsLinkedShare * 100)}% das ligações têm vínculo com um lead.` : ''}
        {data.status.leadsContacted === 'partial' ? ` Antes de ${new Date(`${coverage?.humanSignalFrom ?? '2026-10-11'}T12:00:00Z`).toLocaleDateString('pt-BR')} o CRM não separa movimentação manual de automação: contatos desse trecho podem incluir automações.` : ''}</p>
      <p>Referências externas, só como contexto e não como meta: no-show em demonstrações de software B2B fica entre 13% e 20% (Reply.io; RevenueHero 2024, 18,1% em software de educação). Ligar em até 5 min em vez de 30 min aumenta muito a chance de contato (MIT/InsideSales 2007; HBR 2011). A meta deve sair da linha de base do próprio time.</p>
    </details>
  </>
}
