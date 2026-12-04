import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { requestApi } from '../lib/api'
import { PageSkeleton } from '../components/WorkspaceLayout'
import ExportMenu from '../components/ExportMenu'
import MbaSalesFilters from '../components/mbaSales/MbaSalesFilters'
import MbaSalesOverview from '../components/mbaSales/MbaSalesOverview'
import MbaSalesTeam from '../components/mbaSales/MbaSalesTeam'
import MbaSalesQuality from '../components/mbaSales/MbaSalesQuality'
import MbaLeadProfile from '../components/mbaSales/MbaLeadProfile'
import { apiPath, filtersToParams, parseFilters, selectView, todayInBrazil } from '../components/mbaSales/mbaSalesModel'
import '../components/mbaSales/mbaSales.css'

const dayLabel = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })

export default function MbaSalesPage() {
  const [params, setParams] = useSearchParams()
  const [today] = useState(todayInBrazil)
  const filters = useMemo(() => parseFilters(params, today), [params, today])
  const requestKey = apiPath(filters)
  const [refresh, setRefresh] = useState(0)
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [pipelineOptions, setPipelineOptions] = useState([])
  useEffect(() => {
    const controller = new AbortController()
    setState({ loading: true, data: null, error: null })
    requestApi(requestKey, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return
        setState({ loading: false, data, error: null })
        setPipelineOptions(current => data.pipelineRule === 'default_name_prefix_mba' ? data.pipelines
          : [...new Map([...current, ...data.pipelines].map(pipeline => [pipeline.id, pipeline])).values()])
      })
      .catch(error => { if (!controller.signal.aborted) setState({ loading: false, data: null, error }) })
    return () => controller.abort()
  }, [requestKey, refresh])
  const data = state.data, team = data?.view === 'team'
  const view = selectView(data, team ? filters.person : '')
  const apply = next => setParams(filtersToParams({ ...next, person: filters.person }))
  const choosePerson = person => setParams(filtersToParams({ ...filters, person }))
  async function exportFiltered(format) {
    const [{ exportReport }, { buildMbaSalesReport }] = await Promise.all([import('../utils/reportExport.js'), import('../utils/mbaSalesExport.js')])
    await exportReport(buildMbaSalesReport(data, filters), format)
  }
  return <div className="hub-page mba-sales-page">
    <header className="page-heading"><div><h1>Painel de vendas MBA</h1><p>Tentativas, contatos efetivos, ligações 3C, reuniões e conversões do time do MBA.</p></div>
      <div className="mba-actions">
        {team && <ExportMenu disabled={state.loading || !data} onExport={exportFiltered} />}
        <button className="button button-primary" disabled={state.loading} onClick={() => setRefresh(value => value + 1)}><RefreshCw size={16} aria-hidden="true" />{state.loading ? 'Consultando…' : 'Atualizar'}</button>
      </div></header>
    <MbaSalesFilters filters={filters} today={today} pipelines={pipelineOptions} people={team ? data.people.map(p => ({ id: p.id, name: p.name })) : null} onApply={apply} onPerson={choosePerson} />
    {state.loading && <PageSkeleton />}
    {state.error && <section className="surface-panel empty-state" role="alert"><h2>Consulta indisponível</h2>
      <p>{[400, 429].includes(state.error.status) ? state.error.message : 'Não foi possível consultar as fontes do painel agora. Nenhum número foi mostrado para não confundir com zero.'}</p>
      <div className="flex flex-wrap gap-3 justify-center mt-5"><button className="button" onClick={() => setRefresh(value => value + 1)}>Tentar novamente</button>
        {state.error.status === 400 && <button className="button" onClick={() => setParams({})}>Limpar filtros</button>}</div></section>}
    {data && data.state === 'not_linked' && <section className="surface-panel empty-state"><h2>Seu usuário não está ligado a um vendedor do CRM</h2>
      <p>Para ver seus números, entre uma vez no CRM com a mesma conta do Vault ou peça a um administrador para conferir seu acesso.</p></section>}
    {data && data.state === 'no_activity' && <section className="surface-panel empty-state"><h2>Nenhuma atividade sua neste período</h2>
      <p>Não há leads, ligações, reuniões ou vendas com você nos funis escolhidos. Tente outro período.</p></section>}
    {data && view.metrics && <>
      <p className="mba-caption">{dayLabel(data.period.since)} a {dayLabel(data.period.until)}, horário de Brasília · {data.pipelines.map(p => p.name).join(', ')} · Fontes: CRM DevClub e 3C
        {view.person ? ` · ${view.person.name}` : team ? ' · Time inteiro' : ' · Seus números'}</p>
      {Object.values(data.status).some(status => status !== 'complete') && <p className="notice">Parte dos números está incompleta neste período. Os cartões marcados e o “Como contamos” explicam o quê.</p>}
      <MbaSalesOverview metrics={view.metrics} daily={view.daily} status={data.status} minimum={view.person || !team ? 10 : 20} today={today} />
      <MbaLeadProfile profile={view.metrics.leadProfile} />
      {data.people.length > 0 && <MbaSalesTeam data={data} />}
      <MbaSalesQuality data={data} />
    </>}
  </div>
}
