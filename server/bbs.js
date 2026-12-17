// Scorecards for finished matches from BigBallsData.
// Its match ids differ from CricketData's, so matches are found by date and team names.
const BASE = 'https://api.bigballsdata.com/v1/cricket/matches'
const CACHE_MS = 60 * 60 * 1000
const cache = new Map()

const plain = (name = '') => name.replace(/\[.*?\]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

async function get(url, key) {
  const res = await fetch(url, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(8000) })
  const body = await res.json()
  if (!res.ok || body.error) throw new Error(body.error?.message ?? body.message ?? `HTTP ${res.status}`)
  return body
}

async function find(key, match) {
  const [a, b] = match.title.split(' vs ').map(plain)
  const list = await get(`${BASE}?date=${match.date}&limit=100`, key)
  const candidates = list.data.filter((m) => {
    const names = [plain(m.home?.name), plain(m.away?.name)]
    return m.status === 'finished' && names.includes(a) && names.includes(b)
  })
  // The same match can be listed twice, so use the first copy that has a scorecard.
  for (const candidate of candidates) {
    const card = await get(`${BASE}/${candidate.id}/scorecard`, key)
    if (card.meta?.available !== false && card.data?.innings?.length) return card.data.innings
  }
  return []
}

// The API does not say which team batted. The result does:
// "won by N runs" means the winner batted first, "by N wickets" means second.
function battingOrder(match) {
  const teams = match.title.split(' vs ')
  const result = match.status.match(/^(.*?) won by \d+ (run|wkt|wicket)/i)
  const winner = result && teams.findIndex((t) => plain(result[1]).includes(plain(t)))
  if (!result || winner < 0) return []
  const first = result[2].toLowerCase() === 'run' ? winner : 1 - winner
  return [teams[first], teams[1 - first]]
}

function howOut(b, names) {
  if (!b.dismissal_type) return 'not out'
  const bowler = names.get(b.dismissal_bowler_id)
  const prefix = { bowled: 'b', lbw: 'lbw b', caught: 'caught, b', 'caught and bowled': 'c & b', stumped: 'stumped, b' }[b.dismissal_type]
  return prefix && bowler ? `${prefix} ${bowler}` : b.dismissal_type
}

function convert(innings, match) {
  const names = new Map(innings.flatMap((i) => [...i.batting, ...i.bowling]).map((p) => [p.player_id, p.player_name]))
  const order = innings.length === 2 ? battingOrder(match) : []

  return innings.map((inn, n) => {
    const team = order[n]
    const total = team && match.innings.find((i) => plain(i.team) === plain(team))
    const fromBat = inn.batting.reduce((sum, b) => sum + b.runs, 0)
    return {
      team: team ?? `Innings ${n + 1}`,
      code: total?.code ?? `Innings ${n + 1}`,
      runs: total?.runs ?? '-',
      wickets: total?.wickets ?? '-',
      overs: total?.overs ?? '-',
      extras: total ? total.runs - fromBat : '-',
      batters: inn.batting.map((b) => ({ name: b.player_name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, out: howOut(b, names) })),
      bowlers: inn.bowling.map((b) => ({ name: b.player_name, overs: b.overs, runs: b.runs, wickets: b.wickets })),
    }
  })
}

export function bbsScorecard(key, match) {
  const hit = cache.get(match.id)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
  const value = find(key, match).then((innings) => convert(innings, match))
  cache.set(match.id, { at: Date.now(), value })
  return value
}
