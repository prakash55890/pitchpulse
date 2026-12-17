import { useEffect, useState } from 'react'

// Asks the server again every few seconds, so scores update on their own.
function usePolling(url, ms = 5000) {
  const [state, setState] = useState({ data: null, error: '' })
  useEffect(() => {
    let active = true
    setState({ data: null, error: '' })
    const load = () =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((data) => active && setState({ data, error: '' }))
        .catch(() => active && setState((s) => ({ ...s, error: 'Could not update. Retrying…' })))
    load()
    const timer = setInterval(load, ms)
    return () => { active = false; clearInterval(timer) }
  }, [url, ms])
  return state
}

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const change = () => setHash(location.hash)
    addEventListener('hashchange', change)
    return () => removeEventListener('hashchange', change)
  }, [])
  return hash
}

const Card = ({ children, className = '' }) => <div className={`rounded-xl bg-slate-900 p-4 ${className}`}>{children}</div>
const Live = () => <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold">LIVE</span>

function Scores({ innings }) {
  return innings.map((i) => (
    <div key={i.team} className="flex justify-between gap-3 py-1">
      <span className="font-semibold">{i.code}</span>
      <span className="font-bold tabular-nums">{i.runs}/{i.wickets} <span className="text-sm font-normal text-slate-400">({i.overs})</span></span>
    </div>
  ))
}

const Maintenance = () => (
  <Card className="py-12 text-center">
    <p className="text-4xl">🛠️</p>
    <h2 className="mt-3 text-xl font-bold">Under maintenance</h2>
    <p className="mt-2 text-slate-400">We will be back soon.</p>
  </Card>
)

function Home() {
  const { data, error } = usePolling('/api/matches')
  const [tab, setTab] = useState('live')
  if (!data) return <p className="text-slate-400">{error || 'Loading…'}</p>
  if (data.source === 'down') return <Maintenance />
  const list = data.matches.filter((m) => m.state === tab)
  return (
    <>
      <div className="mb-4 grid grid-cols-3 gap-2">
        {['live', 'upcoming', 'finished'].map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded-full py-2 text-sm font-semibold capitalize ${tab === t ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900'}`}>{t}</button>
        ))}
      </div>
      {data.source === 'sample' && <p className="mb-2 text-sm text-amber-400">Demo data: fictional teams.</p>}
      {error && <p className="mb-2 text-sm text-amber-400">{error}</p>}
      {!list.length && <p className="text-slate-400">No {tab} matches right now.</p>}
      <div className="space-y-3">
        {list.map((m) => (
          <a key={m.id} href={`#/match/${m.id}`} className="block">
            <Card>
              <div className="mb-2 flex justify-between gap-2 text-xs text-slate-400"><span>{m.venue}</span>{m.state === 'live' && <Live />}</div>
              <p className="mb-1 text-sm">{m.title}</p>
              <Scores innings={m.innings} />
              <p className="mt-2 text-sm text-emerald-400">{m.status}</p>
            </Card>
          </a>
        ))}
      </div>
    </>
  )
}

function Table({ head, rows }) {
  return (
    <table className="w-full text-right text-sm tabular-nums">
      <thead className="text-xs text-slate-400">
        <tr>{head.map((h, i) => <th key={h} className={`py-1 font-medium ${i === 0 ? 'text-left' : 'pl-2'}`}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-t border-slate-800">
            {row.cells.map((c, i) => <td key={i} className={`py-2 ${i === 0 ? 'text-left' : 'pl-2'}`}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const strikeRate = (b) => (b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '-')
const battingHead = ['Batter', 'R', 'B', '4s', '6s', 'SR']
const battingRow = (b, note) => ({
  key: b.name,
  cells: [<div>{b.name}{b.onStrike && ' *'}{note && <div className="text-xs text-slate-500">{note}</div>}</div>, b.runs, b.balls, b.fours, b.sixes, strikeRate(b)],
})

function LiveTab({ match }) {
  const i = match.innings.at(-1)
  if (match.state !== 'live' || !i?.atCrease) return <Card><p className="text-slate-400">Live details are not available for this match.</p></Card>
  const bowler = i.bowlers.find((b) => b.name === i.currentBowler)
  const required = (((match.target - i.runs) * 6) / (120 - i.legal)).toFixed(2)
  return (
    <div className="space-y-3">
      <Card>
        <p className="mb-2 text-sm text-slate-400">Target {match.target} · CRR {i.runRate} · RRR {required}</p>
        <Table head={battingHead} rows={i.atCrease.map((b) => battingRow(b))} />
        <p className="mt-3 text-sm">Bowling: <b>{i.currentBowler}</b> {bowler && `${bowler.wickets}/${bowler.runs} (${bowler.overs})`}</p>
      </Card>
      <Card>
        <p className="mb-2 text-sm text-slate-400">Latest over</p>
        <div className="flex flex-wrap gap-2">
          {i.thisOver.map((ball, n) => (
            <span key={n} className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${ball === 'W' ? 'bg-red-600' : ball === '4' || ball === '6' ? 'bg-emerald-600' : 'bg-slate-800'}`}>{ball}</span>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Scorecard({ match }) {
  const full = match.innings.filter((i) => i.batters)
  if (!full.length) return <Card><p className="text-slate-400">No scorecard yet.</p></Card>
  return full.map((i) => (
    <Card key={i.team} className="mb-3">
      <h2 className="mb-2 font-bold">{i.team} {i.runs}/{i.wickets} ({i.overs})</h2>
      <Table head={battingHead} rows={i.batters.map((b) => battingRow(b, b.out || 'not out'))} />
      <p className="my-3 text-sm text-slate-400">Extras: {i.extras}</p>
      <Table head={['Bowler', 'O', 'R', 'W']} rows={i.bowlers.map((b) => ({ key: b.name, cells: [b.name, b.overs, b.runs, b.wickets] }))} />
    </Card>
  ))
}

function Match({ id }) {
  const { data: match, error } = usePolling(`/api/matches/${encodeURIComponent(id)}`)
  const [tab, setTab] = useState('live')
  if (match?.down) return <Maintenance />
  if (!match) return <p className="text-slate-400">{error || 'Loading…'}</p>
  return (
    <>
      <a href="#/" className="text-sm text-emerald-400">← All matches</a>
      <Card className="my-3">
        <div className="mb-2 flex justify-between gap-2 text-xs text-slate-400"><span>{match.venue}</span>{match.state === 'live' && <Live />}</div>
        <p className="text-sm">{match.title}</p>
        <Scores innings={match.innings} />
        <p className="mt-2 text-sm text-emerald-400">{match.status}</p>
      </Card>
      {error && <p className="mb-2 text-sm text-amber-400">{error}</p>}
      <div className="mb-3 flex border-b border-slate-800">
        {['live', 'scorecard'].map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 font-semibold capitalize ${tab === t ? 'border-b-2 border-emerald-400' : 'text-slate-400'}`}>{t}</button>
        ))}
      </div>
      {tab === 'live' ? <LiveTab match={match} /> : <Scorecard match={match} />}
    </>
  )
}

export default function App() {
  const id = useHash().match(/^#\/match\/(.+)/)?.[1]
  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="mb-4 text-2xl font-black">Pitch<span className="text-emerald-400">Pulse</span></h1>
      {id ? <Match key={id} id={id} /> : <Home />}
    </main>
  )
}
