export type TimerPhase = 'bereit' | 'laeuft' | 'fertig'
export type TimerState = {
  phase: TimerPhase
  startedAt: number
  endedAt: number
  /** Wann die Antwort laut Claudes Schätzung fertig ist (0 = noch keine Schätzung) */
  estimateEnd: number
  /** Ein Problem: der letzte Werkzeugaufruf schlug fehl, oder die Antwort endete mit einem Fehler. */
  problem: boolean
  /** Claude wartet auf eine Antwort von dir (Frage, Plan-Freigabe, Antwort endet mit „?“). */
  asking: boolean
  /** Wann der fertige Wecker zurück auf „Bereit“ springt (0 = noch nicht geplant, du hast ihn noch nicht gesehen) */
  resetAt: number
}

/** Wie viel dieser Chat verbraucht: Größe des Verlaufs, der bei jeder Nachricht mitgeht, und das 5-Stunden-Limit */
export type Verbrauch = {
  /** Tokens, über die die letzte Antwort lief (0 = noch keine Messung) */
  tokens: number
  /** Anteil am Kontextfenster des Modells, 0–100 */
  percent: number
  /** Ausgeschöpfter Anteil des 5-Stunden-Limits, 0–100 (-1 = unbekannt) */
  fiveHour: number
}

declare module 'claude-code' {
  interface PluginState {
    'antwort-timer': { timer: Shaped<TimerState>; now: number; verbrauch: Shaped<Verbrauch> }
  }
}
