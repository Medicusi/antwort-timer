# antwort-timer

Ein Comic-Wecker neben dem Chat in Claude Code. Er zählt Claudes geschätzte Restzeit herunter und wechselt die Farbe: gelb, wenn Claude arbeitet, orange bei einer Frage an dich, rot bei einem Problem und grün, wenn alles fertig ist. Wenn er nichts zu tun hat, langweilt er sich. Darunter zeigt ein Balken in Farbe, wie viel der Chat verbraucht.

## Installieren

In einem Terminal mit Claude Code:

```
/plugin install antwort-timer --marketplace Medicusi/antwort-timer
```

Frage „Add marketplace?“ mit `y` bestätigen, dann einen Bereich wählen (Enter = für dich).

Aus einer Shell:

```
claude plugin install antwort-timer --marketplace Medicusi/antwort-timer
```

In der Desktop-App: neben dem Eingabefeld auf **+** klicken, dann **Plugins**, unter **Add marketplace** `Medicusi/antwort-timer` eintragen und danach **Add plugin** wählen.

## Benutzen

Der Wecker geht bei jedem Chat von selbst auf. Mit `/wecker` holst du ihn wieder nach vorn.
