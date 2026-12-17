// One call gives live matches plus about 7 days of results and fixtures.
const CACHE_MS = 20 * 60 * 1000
const cache = new Map()

// Saves every answer, errors too, so a failing call cannot use up the daily limit.
function cached(id, load) {
  const hit = cache.get(id)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value
  const value = load()
  cache.set(id, { at: Date.now(), value })
  return value
}

async function get(path, key, params = {}) {
  const query = new URLSearchParams({ apikey: key, ...params })
  const res = await fetch(`https://api.cricapi.com/v1/${path}?${query}`, { signal: AbortSignal.timeout(8000) })
  const body = await res.json()
  if (body.status !== 'success') throw new Error(body.reason || 'API request failed')
  return body.data
}

const STATES = { live: 'live', result: 'finished', fixture: 'upcoming' }
const code = (team) => team.match(/\[(.+?)\]/)?.[1] ?? team
const name = (team) => team.replace(/\s*\[.*?\]/, '')

// Turns "57/9 (20)" into numbers. For Tests it takes the latest innings.
function innings(team, text = '') {
  const last = [...text.matchAll(/(\d+)\/(\d+)\s*\(([\d.]+)\)/g)].at(-1)
  return last ? [{ team, code: code(team), runs: last[1], wickets: last[2], overs: last[3] }] : []
}

const indiaTime = (gmt) =>
  new Date(`${gmt}Z`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// The API sometimes keeps old or postponed matches marked "live".
// A match with no score whose start time is long past is hidden.
function clean(m, now = Date.now()) {
  if (m.t1s || m.t2s || m.ms === 'result') return [m]
  const hoursSinceStart = (now - new Date(`${m.dateTimeGMT}Z`)) / 36e5
  if (/postponed|cancel/i.test(`${m.series} ${m.status}`) || hoursSinceStart > 6) return []
  return [{ ...m, ms: /^match (starts|not started)/i.test(m.status) ? 'fixture' : m.ms }]
}

export const realMatches = (key) =>
  cached('list', async () => {
    const data = await get('cricScore', key)

    return (data ?? [])
      .flatMap((m) => clean(m))
      .sort((a, b) => a.dateTimeGMT.localeCompare(b.dateTimeGMT) * (a.ms === 'result' ? -1 : 1))
      .map((m) => ({
        id: m.id,
        title: `${name(m.t1)} vs ${name(m.t2)}`,
        venue: m.series,
        date: m.dateTimeGMT.slice(0, 10),
        status: m.ms === 'fixture' ? `Starts ${indiaTime(m.dateTimeGMT)} IST` : m.status,
        state: STATES[m.ms],
        teams: [code(m.t1), code(m.t2)],
        innings: [...innings(m.t1, m.t1s), ...innings(m.t2, m.t2s)],
      }))
  })

export const realScorecard = (key, id) =>
  cached(`card-${id}`, async () => {
    const data = await get('match_scorecard', key, { id })

    return (data.scorecard ?? []).map((card) => {
      const total = data.score?.find((s) => s.inning.toLowerCase() === card.inning.toLowerCase())
      return {
        team: card.inning,
        code: card.inning,
        runs: total?.r ?? '-',
        wickets: total?.w ?? '-',
        overs: total?.o ?? '-',
        extras: Object.values(card.extras ?? {}).reduce((sum, n) => sum + Number(n), 0),
        batters: (card.batting ?? []).map((b) => ({
          name: b.batsman?.name,
          runs: b.r,
          balls: b.b,
          fours: b['4s'],
          sixes: b['6s'],
          out: b['dismissal-text'],
        })),
        bowlers: (card.bowling ?? []).map((b) => ({ name: b.bowler?.name, overs: b.o, runs: b.r, wickets: b.w })),
      }
    })
  })
