import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextUsage, SessionRateLimit, Timer } from 'claude-code'

import type { TimerState, Verbrauch } from '../types'
import { figurSvg } from './figur'

const PANE = 'antwort-timer'
const TITLE = 'Antwort-Timer'

// Das Werkzeug, mit dem Claude dem Wecker seine Restzeit-Schätzung gibt
const TOOL = 'restzeit'

const timer = atom(
  { plugin: 'antwort-timer', key: 'timer' } as const,
  {
    phase: 'bereit',
    startedAt: 0,
    endedAt: 0,
    estimateEnd: 0,
    problem: false,
    asking: false,
    resetAt: 0,
  } as TimerState,
  { shape: 'timer-4' },
)
// Werkzeuge, mit denen Claude dir eine Frage stellt oder auf deine Freigabe wartet
const FRAGE_TOOLS = new Set(['AskUserQuestion', 'ExitPlanMode'])

const now = atom({ plugin: 'antwort-timer', key: 'now' } as const, 0)

const verbrauch = atom(
  { plugin: 'antwort-timer', key: 'verbrauch' } as const,
  { tokens: 0, percent: 0, fiveHour: -1 } as Verbrauch,
  { shape: 'verbrauch-1' },
)

type Stufe = { name: string; bg: string; fg: string; tipp: string }

// Je größer der Verlauf, desto mehr kostet jede weitere Nachricht – er geht
// jedes Mal komplett mit. Ab „hoch“ lohnt sich ein neuer Chat.
function verbrauchsStufe(v: Verbrauch): Stufe {
  const byTokens = v.tokens < 60_000 ? 0 : v.tokens < 120_000 ? 1 : v.tokens < 250_000 ? 2 : 3
  const byPercent = v.percent < 40 ? 0 : v.percent < 60 ? 1 : v.percent < 80 ? 2 : 3
  const byLimit = v.fiveHour < 0 ? 0 : v.fiveHour < 60 ? 0 : v.fiveHour < 80 ? 1 : v.fiveHour < 90 ? 2 : 3
  const level = Math.max(byTokens, byPercent, byLimit)
  return [
    { name: 'niedrig', bg: '#2F9E5B', fg: '#FFFFFF', tipp: '' },
    { name: 'mittel', bg: '#E2B714', fg: '#1A1A1A', tipp: '' },
    { name: 'hoch', bg: '#F07B16', fg: '#1A1A1A', tipp: 'Tipp: Für eine neue Aufgabe lieber einen neuen Chat öffnen.' },
    { name: 'sehr hoch', bg: '#D93A3A', fg: '#FFFFFF', tipp: 'Bitte neuen Chat öffnen – jede Nachricht hier kostet viele Credits.' },
  ][level]!
}

function messung(context: SessionContextUsage, rateLimits: readonly SessionRateLimit[]): Verbrauch {
  const five = rateLimits.find(r => r.kind === 'five_hour')
  return {
    tokens: context.tokens ?? 0,
    percent: context.percent ?? 0,
    fiveHour: five ? five.percentUsed : -1,
  }
}

const ANWEISUNG = [
  'Antwort-Timer: Neben dem Chat zeigt ein Wecker dem Nutzer, wie lange er noch warten muss.',
  `Rufe deshalb zu Beginn jeder Antwort, noch vor anderen Werkzeugen, das Werkzeug ${TOOL} mit deiner ehrlichen Schätzung auf,`,
  'wie viele Sekunden die gesamte Antwort ab jetzt noch dauert (inklusive aller Werkzeugaufrufe).',
  'Wenn sich unterwegs zeigt, dass es deutlich länger oder kürzer dauert, rufe es erneut mit der neuen Restzeit auf.',
  'Bei einer reinen Kurzantwort ohne Werkzeuge kannst du es weglassen.',
].join(' ')

function mmss(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

// Nach „Fertig“ wird der Wecker so lange nach deiner Rückkehr wieder „Bereit“
const ZURUECK_NACH_MS = 2 * 60 * 1000
// Für welches Antwort-Ende der Wechsel zu „Bereit“ schon geplant ist
let geplantFuer = 0

// Sekundentakt, solange eine Antwort läuft
let tick: Timer | undefined

function startTick($: EngineInterface): void {
  tick?.cancel()
  tick = $.clock.every(1000, () => {
    void $.clock.now().then(ms => update($, now, () => ms))
  })
}

// Springt nach Ablauf der Frist auf „Bereit“ – nur wenn inzwischen keine neue
// Antwort begonnen hat. Der Sekundentakt läuft bis dahin für den Countdown.
function planReset($: EngineInterface, endedAt: number, resetAt: number, nowMs: number): void {
  geplantFuer = endedAt
  startTick($)
  $.clock.after(Math.max(0, resetAt - nowMs), () => {
    void update($, timer, (cur): TimerState =>
      cur.phase === 'fertig' && cur.endedAt === endedAt
        ? { ...cur, phase: 'bereit', problem: false, asking: false, estimateEnd: 0, resetAt: 0 }
        : cur,
    ).then(async () => {
      const cur = await read($, timer)
      if (cur.phase !== 'laeuft') {
        tick?.cancel()
        tick = undefined
      }
    })
  })
}

export const register: Register = on => {

  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: TOOL,
      title: 'Wecker stellen',
      description:
        'Stellt den Antwort-Timer neben dem Chat: übergib in "sekunden" deine Schätzung, wie lange deine aktuelle Antwort ab jetzt noch dauert. Der Wecker zählt davon rückwärts.',
      inputSchema: {
        type: 'object',
        properties: {
          sekunden: {
            type: 'integer',
            minimum: 1,
            maximum: 14400,
            description: 'Geschätzte Restdauer der Antwort in Sekunden',
          },
        },
        required: ['sekunden'],
      },
      isDeferred: false,
      isConcurrencySafe: true,
    })
    await $.command.register({
      name: 'wecker',
      description: 'Zeigt den Antwort-Timer (den Wecker) neben dem Chat',
    })
    void $.ui.open({ id: PANE, title: TITLE })
    // Erste Verbrauchsmessung (bei einem fortgesetzten Chat schon vorhanden)
    const usage = await $.session.usage()
    await update($, verbrauch, () => messung(usage.context, usage.rateLimits))
    // Nach einem Neuladen weiterzählen, falls gerade eine Antwort läuft.
    const t = await read($, timer)
    if (t.phase === 'laeuft') startTick($)
    if (t.phase === 'fertig' && t.resetAt > 0) planReset($, t.endedAt, t.resetAt, await $.clock.now())
    return next(e)
  })

  // Nach jeder Antwort meldet Claude, wie groß der Verlauf ist
  on('session.measure', async ($, e, next) => {
    await update($, verbrauch, () => messung(e.context, e.rateLimits))
    return next(e)
  })

  // /wecker holt das Panel nach vorn, falls es zu oder hinter einem Tab ist
  on('command.run', { command: 'wecker' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Der Wecker ist geöffnet.' }
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    return {
      sections: [
        ...composed.sections,
        { id: 'antwort-timer:restzeit', text: ANWEISUNG, scope: 'session' as const },
      ],
    }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const start = await $.clock.now()
    await update($, timer, (): TimerState => ({
      phase: 'laeuft',
      startedAt: start,
      endedAt: 0,
      estimateEnd: 0,
      problem: false,
      asking: false,
      resetAt: 0,
    }))
    await update($, now, () => start)
    startTick($)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    tick?.cancel()
    tick = undefined
    const end = await $.clock.now()
    const answer = await next(e)
    const lastLine = answer.text.trim().split('\n').pop() ?? ''
    const isError = e.reason === 'error' || e.reason === 'refusal'
    await update($, timer, (t): TimerState => ({
      ...t,
      phase: 'fertig',
      endedAt: end,
      problem: isError,
      asking: !isError && lastLine.trim().endsWith('?'),
    }))
    await update($, now, () => end)
    return answer
  })

  on('tool.call', async ($, e, next) => {
    // Claudes Schätzung: hier beantwortet, ohne Rückfrage an dich
    const toolName: string = e.tool
    if (toolName === TOOL || toolName.endsWith(`__${TOOL}`)) {
      // Die Eingabe des Werkzeugs liegt direkt auf dem Ereignis
      const sekunden = Number((e as unknown as { sekunden?: unknown }).sekunden)
      if (!Number.isFinite(sekunden) || sekunden <= 0) {
        return { deny: 'sekunden muss eine positive Zahl sein' }
      }
      if (e.agentId === undefined) {
        const at = await $.clock.now()
        await update($, timer, (t): TimerState =>
          t.phase === 'laeuft' ? { ...t, estimateEnd: at + Math.round(sekunden) * 1000 } : t,
        )
        await update($, now, () => at)
      }
      return { result: `Wecker gestellt: noch ca. ${mmss(sekunden * 1000)}.` }
    }

    if (e.agentId !== undefined) return next(e)
    const isQuestion = FRAGE_TOOLS.has(e.tool)
    if (isQuestion) await update($, timer, (t): TimerState => ({ ...t, asking: true }))
    const ran = await next(e)
    const failed = 'deny' in ran ? !isQuestion : ran.isError === true
    await update($, timer, (t): TimerState =>
      t.phase === 'laeuft' ? { ...t, asking: false, problem: failed } : t,
    )
    return ran
  })

  // Du siehst den fertigen Wecker (Panel gezeigt, Fenster im Vordergrund):
  // 2 Minuten später wechselt er zurück auf „Bereit“.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { gesehen?: unknown } | null
    const endedAt = typeof data?.gesehen === 'number' ? data.gesehen : 0
    const t = await read($, timer)
    if (endedAt > 0 && t.phase === 'fertig' && t.endedAt === endedAt && geplantFuer !== endedAt) {
      const at = await $.clock.now()
      // Schon geplant (z. B. vor einem Neuladen)? Dann die alte Frist behalten.
      const resetAt = t.resetAt > 0 ? t.resetAt : at + ZURUECK_NACH_MS
      await update($, timer, (cur): TimerState => ({ ...cur, resetAt }))
      await update($, now, () => at)
      planReset($, endedAt, resetAt, at)
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const t = await read($, timer)
    const current = await read($, now)
    const v = await read($, verbrauch)
    const stufe = verbrauchsStufe(v)
    const kTokens = `${Math.round(v.tokens / 1000)}k`
    const verbrauchText =
      v.tokens > 0
        ? `Verbrauch ${stufe.name} · ${kTokens} Tokens pro Nachricht` +
          (v.fiveHour >= 0 ? ` · 5-Std-Limit ${Math.round(v.fiveHour)} %` : '')
        : 'Verbrauch: noch keine Messung'

    const running = t.phase === 'laeuft'
    const elapsed = running ? current - t.startedAt : t.phase === 'fertig' ? t.endedAt - t.startedAt : 0
    const sec = Math.floor(Math.max(0, elapsed) / 1000)
    const hasEstimate = running && t.estimateEnd > 0
    const remaining = t.estimateEnd - current
    const overtime = hasEstimate && remaining < 0

    // Was im Gesicht des Weckers steht
    const display = running
      ? hasEstimate
        ? overtime
          ? `+${mmss(-remaining)}`
          : mmss(remaining)
        : '--:--'
      : t.phase === 'fertig'
        ? mmss(elapsed)
        : '00:00'

    // Zweites Feld bei „Fertig“: Countdown bis zum Wechsel auf grau
    const done = t.phase === 'fertig'
    const resetField = done
      ? t.resetAt > 0
        ? `Grau in ${mmss(Math.max(0, t.resetAt - current))}`
        : 'Grau 2 Min. nachdem du hinsiehst'
      : ''

    const rest = hasEstimate ? (overtime ? `länger als geschätzt (${display})` : `noch ca. ${display}`) : 'schätze Restzeit …'
    const look = running
      ? t.asking
        ? { bg: '#FA8C1E', fg: '#1A1A1A', label: `Frage an dich · ${rest}` }
        : t.problem
          ? { bg: '#E5484D', fg: '#FFFFFF', label: `Problem · ${rest}` }
          : overtime
            ? { bg: '#E5484D', fg: '#FFFFFF', label: `Dauert ${rest}` }
            : { bg: '#F5C518', fg: '#1A1A1A', label: `Claude arbeitet · ${rest}` }
      : t.phase === 'fertig'
        ? t.problem
          ? { bg: '#E5484D', fg: '#FFFFFF', label: `Abgebrochen mit Problem · ${display}` }
          : t.asking
            ? { bg: '#FA8C1E', fg: '#1A1A1A', label: `Fertig · Frage an dich · ${display}` }
            : { bg: '#1E9E4A', fg: '#FFFFFF', label: `Fertig · Gesamtdauer ${display}` }
        : { bg: '#8A8A8A', fg: '#FFFFFF', label: 'Bereit · wartet auf eine Aufgabe' }

    // Auf dem Desktop der Wecker (groß, oben rechts) mit Balken darunter; im
    // Terminal, das keine Grafik zeichnet, nur die Textzeile.
    if (e.surface === 'terminal') {
      return (
        <Box flexDirection="column">
          <Text bold>{done ? `${look.label} · ${resetField}` : look.label}</Text>
          <Text color={stufe.bg}>{verbrauchText}</Text>
          {stufe.tipp !== '' && <Text color={stufe.bg} bold>{stufe.tipp}</Text>}
        </Box>
      )
    }
    const { Svg } = $.ui.resolve(e)
    // Nur der Desktop meldet, ob du hinsiehst
    const beobachter =
      e.surface === 'desktop'
        ? (() => {
            const { Client } = $.ui.resolve(e)
            return (
              <Client
                key="sichtbar"
                module="./sichtbar.tsx"
                props={{ phase: t.phase, endedAt: t.endedAt }}
                width={1}
                height={1}
              />
            )
          })()
        : null
    return (
      <Box flexDirection="column" alignItems="flex-end" gap={1}>
        <Svg
          source={figurSvg({
            phase: t.phase,
            elapsedSec: sec,
            display,
            problem: t.problem,
            asking: t.asking,
            overtime,
          })}
          alt={look.label}
          width={290}
          isInteractive
        />
        {beobachter}
        <Box flexDirection="row" gap={1} width="100%">
          <Box backgroundColor={look.bg} paddingX={1} justifyContent="center" flexGrow={1}>
            <Text color={look.fg} size="body" weight="semibold" tabular>
              {look.label}
            </Text>
          </Box>
          {done && (
            <Box backgroundColor="#8A8A8A" paddingX={1} justifyContent="center">
              <Text color="#FFFFFF" size="body" weight="semibold" tabular>
                {resetField}
              </Text>
            </Box>
          )}
        </Box>
        <Box flexDirection="column" backgroundColor={stufe.bg} paddingX={1} width="100%" alignItems="center">
          <Text color={stufe.fg} size="footnote" weight="semibold" tabular>
            {verbrauchText}
          </Text>
          {stufe.tipp !== '' && (
            <Text color={stufe.fg} size="body" weight="bold">
              {stufe.tipp}
            </Text>
          )}
        </Box>
      </Box>
    )
  })
}
