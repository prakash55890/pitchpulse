import express from 'express'
import { sampleMatches } from './sample.js'
import { realMatches, realScorecard } from './cricapi.js'
import { bbsScorecard } from './bbs.js'

const app = express()
const key = process.env.CRICKET_API_KEY
const bbsKey = process.env.BBS_API_KEY

const logError = (name) => (err) => {
  console.error(`${name}:`, err.message)
  return []
}

// Finished matches try BigBallsData first, which saves CricketData's daily calls.
async function getScorecard(match) {
  if (bbsKey && match.state === 'finished') {
    const card = await bbsScorecard(bbsKey, match).catch(logError('BigBallsData'))
    if (card.length) return card
  }
  return realScorecard(key, match.id).catch(logError('Scorecard'))
}

async function getMatches() {
  if (!key) return { source: 'sample', matches: sampleMatches() }
  try {
    return { source: 'api', matches: await realMatches(key) }
  } catch (err) {
    console.error('API failed, showing maintenance page:', err.message)
    return { source: 'down', matches: [] }
  }
}

app.get('/api/matches', async (req, res) => {
  try {
    res.json(await getMatches())
  } catch (err) {
    console.error(err.message)
    res.status(502).json({ error: 'Could not load matches' })
  }
})

app.get('/api/matches/:id', async (req, res) => {
  try {
    const { source, matches } = await getMatches()
    if (source === 'down') return res.json({ down: true })
    const match = matches.find((m) => m.id === req.params.id)
    if (!match) return res.status(404).json({ error: 'Match not found' })

    if (source === 'api' && match.state !== 'upcoming') {
      const scorecard = await getScorecard(match)
      if (scorecard.length) return res.json({ ...match, innings: scorecard })
    }
    res.json(match)
  } catch (err) {
    console.error(err.message)
    res.status(502).json({ error: 'Could not load match' })
  }
})

app.use(express.static('dist'))
app.listen(process.env.PORT || 4000, () => console.log(`API on port ${process.env.PORT || 4000} (${key ? 'real' : 'sample'} data)`))
