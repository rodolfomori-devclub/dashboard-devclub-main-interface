/* eslint-disable react/prop-types -- Internal filter form with explicit props. */
import { useEffect, useState } from 'react'
import { PRESETS, presetRange, validRange } from './mbaSalesModel'

export default function MbaSalesFilters({ filters, today, pipelines, people, onApply, onPerson }) {
  const [draft, setDraft] = useState(filters)
  const [error, setError] = useState('')
  useEffect(() => { setDraft(filters) }, [filters])
  const range = draft.preset === 'personalizado' ? { from: draft.from, to: draft.to } : presetRange(draft.preset, today)
  const selected = draft.pipelines ?? pipelines.map(p => p.id)
  function togglePipeline(id) {
    const next = selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]
    setDraft({ ...draft, pipelines: next.length === pipelines.length ? null : next.sort() })
  }
  function apply(event) {
    event.preventDefault()
    if (!validRange(range, today)) { setError('Escolha um período de até 366 dias, terminando hoje ou antes.'); return }
    if (!selected.length) { setError('Escolha ao menos um funil.'); return }
    setError('')
    onApply({ ...draft, ...range })
  }
  return <>
    <form className="filter-bar mba-filters" onSubmit={apply} aria-label="Filtros do painel">
      <label>Período<select aria-label="Período" value={draft.preset} onChange={event => setDraft({ ...draft, preset: event.target.value })}>{PRESETS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {draft.preset === 'personalizado' && <>
        <label>De<input type="date" min="2020-01-01" max={today} value={draft.from} onChange={event => setDraft({ ...draft, from: event.target.value })} required /></label>
        <label>Até<input type="date" min="2020-01-01" max={today} value={draft.to} onChange={event => setDraft({ ...draft, to: event.target.value })} required /></label>
      </>}
      {(pipelines.length > 1 || filters.pipelines?.length > 0) && <fieldset className="mba-pipelines"><legend>Funis</legend>{pipelines.map(p =>
        <label key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={() => togglePipeline(p.id)} />{p.name}</label>)}</fieldset>}
      <button className="button" type="submit">Aplicar</button>
      {filters.pipelines?.length > 0 && <button className="button" type="button" onClick={() => { setError(''); onApply({ ...filters, pipelines: null }) }}>Todos os funis MBA</button>}
      {people && <label>Vendedor<select aria-label="Vendedor" value={filters.person} onChange={event => onPerson(event.target.value)}>
        <option value="">Time inteiro</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
    </form>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
  </>
}
