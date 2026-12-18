// Der Wecker als Comic-Männchen im glänzenden 3D-Stil: runder Körper mit
// Verlauf und Glanzlicht, zwei Glocken mit Bügel und Hammer, Zifferblatt mit
// digitaler Anzeige, Gummiarme mit weißen Handschuhen und Schuhe.
//   bereit  – grau und gelangweilt: hängende Lider, schaut hin und her, wippt
//             mit dem Fuß, gähnt; über dem Kopf erscheinen ab und zu „…“, „?“,
//             🥱, 💤 oder „Hallo?“ – wann bekommt er endlich eine Aufgabe?
//   Frage   – orange
//   laeuft  – gelb, geht auf der Stelle und schaut immer wieder auf seine
//             Armbanduhr; im Gesicht läuft die geschätzte Restzeit rückwärts
//   überzogen – rot, die Restzeit ist um, im Gesicht steht „+mm:ss“
//   Problem – rot statt gelb, hält sich panisch die Hände an den Kopf
//   Frage   – Denkblase mit großem „?“ über dem Kopf, kratzt sich am Kopf
//   fertig  – grün, reißt die Arme hoch und hüpft
//   fertig mit Problem – rot, Hände am Kopf, müde und traurig
// Fährt man mit der Maus darüber, winkt er.
//
// Das Bild wird jede Sekunde mit der neuen Zeit neu gezeichnet. Alle
// Laufbewegungen dauern deshalb genau 1 s (oder 0,5 s), damit der Neustart
// der Animation nicht auffällt. Das Auf-die-Uhr-Schauen und die Rückwärtszeit
// werden pro Sekunde entschieden, nicht animiert.

export type FigurPhase = 'bereit' | 'laeuft' | 'fertig'

export type FigurInput = {
  phase: FigurPhase
  /** Vergangene Sekunden seit Beginn der Antwort (steuert die Bewegungen) */
  elapsedSec: number
  /** Was im Gesicht steht: Restzeit, „+mm:ss“ bei Überziehung, „--:--“ oder Gesamtdauer */
  display: string
  /** Die geschätzte Restzeit ist abgelaufen */
  overtime: boolean
  problem: boolean
  asking: boolean
}

type Palette = { key: string; light: string; base: string; dark: string; deep: string }

const INK = '#22252B'
// Langeweile-Takt: alle IDLE_SLOT Sekunden ein neuer Gedanke, fünf im Kreis
const IDLE_SLOT = 7
const IDLE_CYCLE = IDLE_SLOT * 5
const HOSE = '#1C1D21'
const GELB: Palette = { key: 'gelb', light: '#FFF0A0', base: '#F7C719', dark: '#C99600', deep: '#8A6400' }
const ROT: Palette = { key: 'rot', light: '#FF9C94', base: '#E8453C', dark: '#B0231C', deep: '#741510' }
const GRUEN: Palette = { key: 'gruen', light: '#9AF0B2', base: '#2FB65B', dark: '#1D8740', deep: '#0F5527' }
const ORANGE: Palette = { key: 'orange', light: '#FFD39E', base: '#FA8C1E', dark: '#C9630A', deep: '#7F3D04' }
const GRAU: Palette = { key: 'grau', light: '#F2F3F5', base: '#BFC3C9', dark: '#8C9199', deep: '#5D6168' }

function mmss(total: number): string {
  const t = Math.max(0, Math.floor(total))
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/** Ein weißer Comic-Handschuh mit Stulpe, gedreht um `rot` Grad. */
function glove(x: number, y: number, rot: number): string {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="-7" y="7" width="14" height="7" rx="3" style="fill:url(#glove)" stroke="${INK}" stroke-width="2"/>
    <path d="M-10 6 Q-13 -6 -4 -11 Q4 -14 9 -8 Q13 -2 10 6 Q0 11 -10 6 Z" style="fill:url(#glove)" stroke="${INK}" stroke-width="2.2"/>
    <ellipse cx="-11" cy="-1" rx="4" ry="6" transform="rotate(-25 -11 -1)" style="fill:url(#glove)" stroke="${INK}" stroke-width="2"/>
    <path d="M-2 -10 L-2 -3 M3 -10 L3 -3" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
  </g>`
}

/** Eine glänzende Glocke (Halbkuppel), um ihren Fuß gedreht. */
function bell(x: number, y: number, rot: number, p: Palette): string {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <path d="M-25 6 Q-25 -24 0 -24 Q25 -24 25 6 Z" style="fill:url(#bell-${p.key})" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="0" cy="6" rx="26" ry="5.5" style="fill:${p.deep}" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="-10" cy="-10" rx="5" ry="9" transform="rotate(25 -10 -10)" style="fill:#FFFFFF" opacity=".55"/>
  </g>`
}

export function figurSvg({ phase, elapsedSec, display, overtime, problem, asking }: FigurInput): string {
  const running = phase === 'laeuft'
  const done = phase === 'fertig'
  const p = problem || (running && overtime) ? ROT : asking ? ORANGE : running ? GELB : done ? GRUEN : GRAU
  const bored = phase === 'bereit'

  const walking = running && !asking
  // Alle 6 Sekunden schaut er 3 Sekunden lang auf die Armbanduhr (nicht in Panik)
  const looking = walking && !problem && !overtime && elapsedSec % 6 >= 3
  const cheering = done && !problem && !asking
  const panic = running && problem && !asking
  const tired = done && problem
  const handsOnHead = panic || tired
  const armSwing = walking && !problem && !looking
  const canWave = !cheering && !asking && !handsOnHead

  const time = display
  const digitSize = display.length > 5 ? 17 : 21

  // Pupillen: zur Uhr nach unten links, bei einer Frage nach oben zur Denkblase
  const px = looking ? -3 : asking ? 3 : 0
  const py = looking ? 3.5 : asking ? -3.5 : 0

  const tooltip = asking
    ? 'Claude hat eine Frage an dich'
    : problem
      ? `Problem – ${display}`
      : running
        ? overtime
          ? `Dauert länger als geschätzt (${display})`
          : display === '--:--'
            ? 'Claude schätzt die Restzeit …'
            : `Noch ca. ${display}`
        : done
          ? `Fertig nach ${display}`
          : 'Wann bekomme ich endlich eine Aufgabe?'

  // ── Arme ────────────────────────────────────────────────────────────────
  const hose = (d: string) =>
    `<path d="${d}" stroke="${HOSE}" stroke-width="6" stroke-linecap="round" fill="none"/>`

  const armL = handsOnHead
    ? hose('M50 104 Q20 82 46 50') + glove(48, 48, -20)
    : cheering
      ? hose('M50 108 Q30 86 34 58') + glove(34, 50, -10)
      : looking
        ? hose('M50 114 Q28 142 54 156 L72 150') +
          `<rect x="64" y="141" width="15" height="15" rx="4" style="fill:url(#steel)" stroke="${INK}" stroke-width="2"/>` +
          `<rect x="67" y="144" width="9" height="9" rx="2" style="fill:#1A2620"/>` +
          glove(86, 148, 70)
        : bored
          ? hose('M50 114 Q28 124 40 142') + glove(46, 144, 100)
          : hose('M50 114 Q34 134 32 150') + glove(31, 158, 10)

  const armR = handsOnHead
    ? hose('M170 104 Q200 82 174 50') + glove(172, 48, 20)
    : cheering
      ? hose('M170 108 Q190 86 186 58') + glove(186, 50, 10)
      : asking
        ? hose('M170 112 Q202 94 180 66') + glove(176, 58, 25)
        : hose('M170 114 Q186 134 188 150') + glove(189, 158, -10)

  // ── Gesicht ─────────────────────────────────────────────────────────────
  const eye = (cx: number) => {
    if (tired) {
      return `<path d="M${cx - 10} 84 Q${cx} 92 ${cx + 10} 84" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M${cx - 9} 90 Q${cx} 95 ${cx + 9} 90" stroke="${INK}" stroke-width="1.5" fill="none" opacity=".5"/>`
    }
    if (bored) {
      // halb geschlossene Lider, Pupillen wandern gelangweilt hin und her
      return `<ellipse cx="${cx}" cy="84" rx="9" ry="11" style="fill:#FFFFFF" stroke="${INK}" stroke-width="2.5"/>
        <g class="pupille"><circle cx="${cx}" cy="89" r="4.3" style="fill:${INK}"/>
        <circle cx="${cx + 1.5}" cy="87.5" r="1.3" style="fill:#FFFFFF"/></g>
        <path d="M${cx - 9.6} 85 A9.6 11.6 0 0 1 ${cx + 9.6} 85 Z" style="fill:#E4DCC8" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
        <path class="zu" d="M${cx - 9.6} 85 A9.6 11.6 0 0 0 ${cx + 9.6} 85 Z" style="fill:#E4DCC8" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`
    }
    const rx = panic ? 10 : 9
    const ry = panic ? 13 : 11
    const pr = panic ? 3.2 : 4.6
    return `<ellipse cx="${cx}" cy="84" rx="${rx}" ry="${ry}" style="fill:#FFFFFF" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="${cx + px}" cy="${86 + py}" r="${pr}" style="fill:${INK}"/>
      <circle cx="${cx + px + 1.6}" cy="${84 + py}" r="1.5" style="fill:#FFFFFF"/>`
  }

  const brows = panic
    ? `<path d="M83 70 Q90 64 100 66" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
       <path d="M137 70 Q130 64 120 66" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : tired
      ? `<path d="M84 74 L100 70" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
         <path d="M136 74 L120 70" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
      : asking
        ? `<path d="M118 68 Q127 62 136 67" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`
        : ''

  const openMouth = (cy: number, rx: number, ry: number) =>
    `<ellipse cx="110" cy="${cy}" rx="${rx}" ry="${ry}" style="fill:#5A1B22" stroke="${INK}" stroke-width="2.5"/>
     <ellipse cx="110" cy="${cy + ry * 0.45}" rx="${rx * 0.6}" ry="${ry * 0.4}" style="fill:#F2899A"/>`

  const boredMouth = `<path class="mund-flach" d="M100 143 Q106 141 121 140" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g class="gaehnen"><ellipse cx="110" cy="142" rx="7" ry="9" style="fill:#5A1B22" stroke="${INK}" stroke-width="2.5"/>
    <ellipse cx="110" cy="147" rx="4.5" ry="3" style="fill:#F2899A"/></g>`

  const mouth = bored
    ? boredMouth
    : cheering
    ? `<path d="M95 137 Q110 158 125 137 Z" style="fill:#5A1B22" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
       <ellipse cx="110" cy="147" rx="6" ry="3" style="fill:#F2899A"/>`
    : panic
      ? openMouth(142, 8, 7)
      : tired
        ? `<path d="M99 146 Q110 136 121 146" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`
        : asking
          ? `<ellipse cx="112" cy="142" rx="3.5" ry="3" style="fill:#5A1B22" stroke="${INK}" stroke-width="2"/>`
          : looking
            ? `<path d="M101 143 Q110 140 119 143" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`
            : `<path d="M97 137 Q110 150 123 137" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`

  // Zifferblatt-Striche: 12 Stück, außen am Rand
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    const long = i % 3 === 0
    const r1 = long ? 40 : 43
    const r2 = 47
    const x1 = 110 + r1 * Math.sin(a)
    const y1 = 108 - r1 * Math.cos(a)
    const x2 = 110 + r2 * Math.sin(a)
    const y2 = 108 - r2 * Math.cos(a)
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#3A3D44" stroke-width="${long ? 3 : 2}" stroke-linecap="round"/>`
  }).join('')

  // ── Denkblase ───────────────────────────────────────────────────────────
  const cloud: Array<[number, number, number]> = [
    [192, -24, 21],
    [216, -38, 23],
    [242, -24, 19],
    [236, -2, 18],
    [198, -2, 18],
    [217, -16, 27],
  ]
  // Gelangweilte Gedanken: erscheinen nacheinander in derselben Wolke
  const idleThoughts = [
    `<text x="217" y="-6" style="fill:${INK};font:900 34px -apple-system, 'Helvetica Neue', Arial, sans-serif;text-anchor:middle">…</text>`,
    `<text x="218" y="3" style="fill:#1B4FD8;stroke:${INK};stroke-width:2;paint-order:stroke;font:900 46px -apple-system, 'Helvetica Neue', Arial, sans-serif;text-anchor:middle">?</text>`,
    `<text x="217" y="3" style="font:42px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;text-anchor:middle">🥱</text>`,
    `<text x="217" y="3" style="font:40px 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif;text-anchor:middle">💤</text>`,
    `<text x="217" y="-9" style="fill:${INK};font:800 17px -apple-system, 'Helvetica Neue', Arial, sans-serif;text-anchor:middle">Hallo?</text>`,
  ]
  const cloudShape = (cls: string) => `<g class="${cls}" filter="url(#soft)">
    <circle cx="170" cy="24" r="5" style="fill:url(#cloud)" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="181" cy="11" r="7.5" style="fill:url(#cloud)" stroke="${INK}" stroke-width="2.5"/>
    ${cloud.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" style="fill:#FFFFFF" stroke="${INK}" stroke-width="3"/>`).join('')}
    ${cloud.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.6}" style="fill:url(#cloud)"/>`).join('')}
  </g>`
  const idleBubble = bored
    ? `<g class="langeweile">${cloudShape('wolke-idle')}${idleThoughts
        .map((t, i) => `<g class="gedanke" style="animation-delay:${-(IDLE_CYCLE - i * IDLE_SLOT)}s">${t}</g>`)
        .join('')}</g>`
    : ''

  const bubble = asking
    ? `<g class="blase" filter="url(#soft)">
    <circle cx="170" cy="24" r="5" style="fill:url(#cloud)" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="181" cy="11" r="7.5" style="fill:url(#cloud)" stroke="${INK}" stroke-width="2.5"/>
    ${cloud.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" style="fill:#FFFFFF" stroke="${INK}" stroke-width="3"/>`).join('')}
    ${cloud.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.6}" style="fill:url(#cloud)"/>`).join('')}
    <text x="218" y="3" style="fill:#1B4FD8;stroke:${INK};stroke-width:2;paint-order:stroke;font:900 50px -apple-system, 'Helvetica Neue', Arial, sans-serif;text-anchor:middle">?</text>
  </g>`
    : ''

  const classes = [
    'fig',
    walking ? 'walk' : '',
    armSwing ? 'armswing' : '',
    cheering ? 'cheer' : '',
    asking ? 'ask' : '',
    panic ? 'panic' : '',
    bored ? 'bored' : '',
    canWave ? 'canwave' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -62 262 302" width="262" height="302">
<title>${tooltip}</title>
<defs>
  <radialGradient id="body-${p.key}" cx="35%" cy="28%" r="80%">
    <stop offset="0" stop-color="${p.light}"/><stop offset=".45" stop-color="${p.base}"/>
    <stop offset=".85" stop-color="${p.dark}"/><stop offset="1" stop-color="${p.deep}"/>
  </radialGradient>
  <linearGradient id="bell-${p.key}" x1="0" y1="0" x2=".3" y2="1">
    <stop offset="0" stop-color="${p.light}"/><stop offset=".5" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/>
  </linearGradient>
  <linearGradient id="shoe-${p.key}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${p.light}"/><stop offset=".55" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/>
  </linearGradient>
  <radialGradient id="face" cx="40%" cy="32%" r="75%">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#F5F0E3"/><stop offset="1" stop-color="#D9D1BC"/>
  </radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFE38F"/><stop offset=".5" stop-color="#E2A82A"/><stop offset="1" stop-color="#9A680B"/>
  </linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FAFBFC"/><stop offset=".5" stop-color="#BCC3CB"/><stop offset="1" stop-color="#7C858F"/>
  </linearGradient>
  <linearGradient id="lcd" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2C3D33"/><stop offset="1" stop-color="#101814"/>
  </linearGradient>
  <radialGradient id="glove" cx="35%" cy="30%" r="80%">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset=".7" stop-color="#F1EEE6"/><stop offset="1" stop-color="#CFC9BB"/>
  </radialGradient>
  <radialGradient id="cloud" cx="40%" cy="30%" r="80%">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#DCE5F2"/>
  </radialGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="150%">
    <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".28"/>
  </filter>
  <filter id="blur" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="3.5"/></filter>
</defs>
<style>
  .fig * { transform-box: view-box; }
  .legL { transform-origin: 92px 166px; } .legR { transform-origin: 128px 166px; }
  .armL { transform-origin: 50px 114px; } .armR { transform-origin: 170px 114px; }
  .blase { transform-origin: 217px -16px; }

  /* Gehen: Beine und Arme schwingen gegengleich, der Körper wippt */
  .walk .legL { animation: swing 1s ease-in-out infinite; }
  .walk .legR { animation: swing 1s ease-in-out infinite reverse; }
  .armswing .armR { animation: swing 1s ease-in-out infinite; }
  .walk .koerper { animation: bob .5s ease-in-out infinite; }
  @keyframes swing { 0%,100% { transform: rotate(16deg); } 50% { transform: rotate(-16deg); } }
  @keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }

  /* Problem: zittert vor Aufregung */
  .panic .koerper { animation: shake .25s linear infinite; }
  @keyframes shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-1.5px) rotate(-1deg); } 75% { transform: translateX(1.5px) rotate(1deg); } }

  /* Frage: die Denkblase pulsiert leicht */
  .ask .blase { animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }

  /* Fertig: hüpft vor Freude */
  .cheer .ganz { animation: hop 1.2s ease-in-out infinite; }
  @keyframes hop { 0%,60%,100% { transform: translateY(0); } 30% { transform: translateY(-10px); } }

  /* Bereit: gelangweilt. Schwankt träge, wippt mit dem Fuß, schaut hin und her,
     die Anzeige blinkt 00:00 wie ein Wecker, den niemand gestellt hat. */
  .bored .koerper { animation: sway 5s ease-in-out infinite; transform-origin: 110px 200px; }
  @keyframes sway { 0%,100% { transform: rotate(-2.5deg); } 50% { transform: rotate(2.5deg); } }
  .bored .tap { animation: tap 1.4s ease-in-out infinite; transform-origin: 122px 218px; }
  @keyframes tap { 0%,35%,100% { transform: rotate(0); } 15% { transform: rotate(-16deg); } }
  .bored .pupille { animation: look 6s ease-in-out infinite; }
  @keyframes look { 0%,20%,100% { transform: translateX(0); } 30%,45% { transform: translateX(-3.5px); } 60%,75% { transform: translateX(3.5px); } }
  .bored .armR { animation: lazy 3s ease-in-out infinite; }
  @keyframes lazy { 0%,100% { transform: rotate(4deg); } 50% { transform: rotate(-6deg); } }
  .bored .lcdtext { animation: blinkt 1.2s steps(1) infinite; }
  @keyframes blinkt { 0%,60% { opacity: 1; } 61%,100% { opacity: .15; } }

  /* Gedankenwolke: taucht jeden Takt auf und verschwindet wieder */
  .wolke-idle { opacity: 0; transform-origin: 175px 20px; animation: wolke ${IDLE_SLOT}s ease-in-out infinite; }
  @keyframes wolke { 0%,30% { opacity: 0; transform: scale(.3); } 36% { opacity: 1; transform: scale(1.05); } 40%,78% { opacity: 1; transform: scale(1); } 86%,100% { opacity: 0; transform: scale(.6); } }
  .gedanke { opacity: 0; animation: gedanke ${IDLE_CYCLE}s linear infinite; }
  @keyframes gedanke { 0%,${(30 / 5).toFixed(2)}% { opacity: 0; } ${(38 / 5).toFixed(2)}%,${(76 / 5).toFixed(2)}% { opacity: 1; } ${(84 / 5).toFixed(2)}%,100% { opacity: 0; } }

  /* Beim 🥱 gähnt er (Gedanke 3), beim 💤 fallen die Augen zu (Gedanke 4) */
  .gaehnen { opacity: 0; animation: gedanke ${IDLE_CYCLE}s linear infinite; animation-delay: ${-(IDLE_CYCLE - 2 * IDLE_SLOT)}s; }
  .mund-flach { animation: gedanke-aus ${IDLE_CYCLE}s linear infinite; animation-delay: ${-(IDLE_CYCLE - 2 * IDLE_SLOT)}s; }
  @keyframes gedanke-aus { 0%,${(30 / 5).toFixed(2)}% { opacity: 1; } ${(38 / 5).toFixed(2)}%,${(76 / 5).toFixed(2)}% { opacity: 0; } ${(84 / 5).toFixed(2)}%,100% { opacity: 1; } }
  .zu { opacity: 0; animation: gedanke ${IDLE_CYCLE}s linear infinite; animation-delay: ${-(IDLE_CYCLE - 3 * IDLE_SLOT)}s; }

  /* Maus darüber: winkt mit dem rechten Arm */
  .fig.canwave:hover .armR { animation: wave .35s ease-in-out infinite alternate; }
  @keyframes wave { from { transform: rotate(-120deg); } to { transform: rotate(-150deg); } }
</style>
<g class="${classes}">
  <ellipse cx="110" cy="228" rx="60" ry="7" style="fill:#000" opacity=".28" filter="url(#blur)"/>
  <g class="ganz">
    <g class="legL">
      <path d="M92 166 L88 206" stroke="${HOSE}" stroke-width="6" stroke-linecap="round"/>
      <path d="M68 214 Q68 200 86 200 Q100 200 100 212 Q100 218 92 218 L74 218 Q68 218 68 214 Z" style="fill:url(#shoe-${p.key})" stroke="${INK}" stroke-width="2.5"/>
      <path d="M70 217 L98 217" stroke="${p.deep}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="80" cy="205" rx="5" ry="2.5" style="fill:#FFFFFF" opacity=".55"/>
    </g>
    <g class="legR">
      <path d="M128 166 L132 206" stroke="${HOSE}" stroke-width="6" stroke-linecap="round"/>
      <g class="tap"><path d="M152 214 Q152 200 134 200 Q120 200 120 212 Q120 218 128 218 L146 218 Q152 218 152 214 Z" style="fill:url(#shoe-${p.key})" stroke="${INK}" stroke-width="2.5"/>
      <path d="M122 217 L150 217" stroke="${p.deep}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="140" cy="205" rx="5" ry="2.5" style="fill:#FFFFFF" opacity=".55"/></g>
    </g>
    <g class="koerper">
      <path d="M68 34 Q110 -4 152 34" stroke="${INK}" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="M68 34 Q110 -4 152 34" style="stroke:url(#steel)" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M80 58 L86 66 M140 58 L134 66" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
      <path d="M80 58 L86 66 M140 58 L134 66" style="stroke:url(#gold)" stroke-width="4" stroke-linecap="round"/>
      ${bell(68, 46, -30, p)}
      ${bell(152, 46, 30, p)}
      <rect x="104" y="30" width="12" height="16" rx="3" style="fill:url(#gold)" stroke="${INK}" stroke-width="2.5"/>
      <rect x="97" y="25" width="26" height="9" rx="4" style="fill:url(#gold)" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="110" cy="108" r="64" style="fill:url(#body-${p.key})" stroke="${INK}" stroke-width="3.5" filter="url(#soft)"/>
      <circle cx="110" cy="108" r="53" style="fill:${p.deep}" opacity=".55"/>
      <circle cx="110" cy="108" r="50" style="fill:url(#face)" stroke="${INK}" stroke-width="2.5"/>
      <path d="M60 92 A52 52 0 0 1 92 56" stroke="#FFFFFF" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>
      <path d="M166 120 A58 58 0 0 1 150 152" stroke="#000" stroke-width="4" fill="none" stroke-linecap="round" opacity=".15"/>
      ${ticks}
      ${brows}
      <g class="augen">${eye(94)}${eye(126)}</g>
      <rect x="73" y="99" width="74" height="28" rx="7" style="fill:url(#lcd)" stroke="${INK}" stroke-width="2.5"/>
      <rect x="77" y="101.5" width="66" height="8" rx="4" style="fill:#FFFFFF" opacity=".09"/>
      <text class="lcdtext" x="110" y="120" style="fill:${overtime ? '#FF8A80' : looking ? '#FFB86B' : '#8CFFA8'};font:700 ${digitSize}px ui-monospace, 'SF Mono', Menlo, monospace;text-anchor:middle">${time}</text>
      ${mouth}
      <g class="armL">${armL}</g>
      <g class="armR">${armR}</g>
    </g>
  </g>
  ${bubble}
  ${idleBubble}
</g>
</svg>`
}
