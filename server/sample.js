// Fictional teams and players. A match is a list of balls; every number on
// screen is calculated from that list, so totals always add up.
const squads = {
  KOL: ['Kolkata Kites', 'A Sen,R Das,S Ghosh,P Roy,M Bose,D Paul,K Dutta,T Nandi,B Saha,J Mitra,N Kar'],
  MUM: ['Mumbai Mariners', 'V Naik,H Shah,Y Patil,S Rane,A Kulkarni,R Mehta,P Sawant,D More,K Joshi,M Desai,T Gawde'],
  DEL: ['Delhi Dynamos', 'A Malik,K Arora,R Bedi,S Chawla,V Sethi,M Gill,P Tyagi,H Rawat,N Bhatia,J Khanna,D Sood'],
  CHE: ['Chennai Chargers', 'S Iyer,R Balan,K Murali,V Raman,A Selvam,G Nair,M Prabhu,D Kumar,P Anand,T Velu,N Ravi'],
}
const team = (code) => ({ code, name: squads[code][0], players: squads[code][1].split(',') })

// Small seeded random generator: same seed gives the same match every time.
function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

const chances = [['0', 34], ['1', 35], ['2', 8], ['3', 1], ['4', 11], ['6', 5], ['W', 4], ['wd', 1.5], ['nb', 0.5]]
function makeBalls(seed) {
  const next = random(seed)
  return Array.from({ length: 160 }, () => {
    let n = next() * 100
    return chances.find(([, weight]) => (n -= weight) < 0)?.[0] ?? '0'
  })
}

function play(battingTeam, bowlingTeam, balls, target) {
  const batters = battingTeam.players.map((name) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, out: '', batted: false }))
  const bowlers = bowlingTeam.players.slice(6).map((name) => ({ name, balls: 0, runs: 0, wickets: 0 }))
  let runs = 0, wickets = 0, legal = 0, extras = 0, striker = 0, other = 1, used = 0
  const log = []
  batters[0].batted = batters[1].batted = true

  for (const ball of balls) {
    if (legal === 120 || wickets === 10 || (target && runs >= target)) break
    const over = Math.floor(legal / 6)
    const bowler = bowlers[over % 5]
    const batter = batters[striker]
    used++
    log.push({ over, ball })

    if (ball === 'wd' || ball === 'nb') {
      runs++, extras++, bowler.runs++
      if (ball === 'nb') batter.balls++
      continue
    }
    legal++, bowler.balls++, batter.balls++
    if (ball === 'W') {
      wickets++, bowler.wickets++
      batter.out = `b ${bowler.name}`
      if (wickets < 10) {
        striker = wickets + 1
        batters[striker].batted = true
      }
    } else {
      const r = Number(ball)
      runs += r, batter.runs += r, bowler.runs += r
      if (r === 4) batter.fours++
      if (r === 6) batter.sixes++
      if (r % 2) [striker, other] = [other, striker]
    }
    if (legal % 6 === 0) [striker, other] = [other, striker]
  }

  const overs = `${Math.floor(legal / 6)}.${legal % 6}`
  const done = legal === 120 || wickets === 10 || Boolean(target && runs >= target)
  return {
    team: battingTeam.name, code: battingTeam.code, runs, wickets, overs, legal, extras, done, used,
    runRate: legal ? ((runs * 6) / legal).toFixed(2) : '0.00',
    batters: batters.filter((b) => b.batted),
    bowlers: bowlers.filter((b) => b.balls).map((b) => ({ ...b, overs: `${Math.floor(b.balls / 6)}.${b.balls % 6}` })),
    atCrease: done ? [] : [{ ...batters[striker], onStrike: true }, batters[other]],
    currentBowler: done ? null : bowlers[Math.floor(legal / 6) % 5].name,
    thisOver: log.filter((b) => b.over === Math.floor(Math.max(legal - 1, 0) / 6)).map((b) => b.ball),
  }
}

function result(first, second) {
  if (second.runs > first.runs) return `${second.team} won by ${10 - second.wickets} wickets`
  if (second.runs < first.runs) return `${first.team} won by ${first.runs - second.runs} runs`
  return 'Match tied'
}

function match(id, a, b, seeds, ballsShown, venue) {
  const [teamA, teamB] = [team(a), team(b)]
  const base = { id, title: `${teamA.name} vs ${teamB.name}`, venue, teams: [a, b] }
  if (!seeds) return { ...base, state: 'upcoming', status: 'Starts today, 7:30 PM', innings: [] }

  const first = play(teamA, teamB, makeBalls(seeds[0]))
  const second = play(teamB, teamA, makeBalls(seeds[1]).slice(0, ballsShown), first.runs + 1)
  if (second.done) return { ...base, state: 'finished', status: result(first, second), innings: [first, second] }
  const need = first.runs + 1 - second.runs
  return { ...base, state: 'live', status: `${teamB.name} need ${need} runs in ${120 - second.legal} balls`, target: first.runs + 1, innings: [first, second] }
}

const startedAt = Date.now()
export function sampleMatches() {
  // The live match gets one new ball every 5 seconds, then replays.
  const shown = 48 + (Math.floor((Date.now() - startedAt) / 5000) % 100)
  return [
    match('sample-live', 'KOL', 'MUM', [11, 29], shown, 'Riverside Ground, Kolkata'),
    match('sample-done', 'DEL', 'CHE', [7, 53], 160, 'Fort Stadium, Delhi'),
    match('sample-next', 'CHE', 'KOL', null, 0, 'Marina Oval, Chennai'),
  ]
}
