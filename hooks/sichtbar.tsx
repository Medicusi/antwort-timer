// Unsichtbarer Baustein im Panel: meldet dem Hooks-Modul, sobald du den
// fertigen Wecker siehst, also das Panel gezeichnet ist und das App-Fenster
// den Fokus hat. Wird das Panel neu gezeigt (du kommst in den Chat zurück),
// startet der Baustein neu und meldet sich erneut.
import type { ClientModule } from 'claude-code'

type Props = { phase: string; endedAt: number }
type State = { sent: string }

const Sichtbar: ClientModule<Props, State> = (props, surface) => {
  const { Box } = surface.elements
  const key = `${props.phase}:${props.endedAt}`
  if (props.phase === 'fertig' && surface.isWindowFocused && surface.state?.sent !== key) {
    surface.post({ gesehen: props.endedAt })
    surface.setState({ sent: key })
  }
  return <Box width={1} height={1} />
}

export default Sichtbar
