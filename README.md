# SayPlay

Say "Play music" and your playlist plays. Paste YouTube links, add music files you own, and control everything by voice.

**Open it online:** https://odoema.github.io/sayplay/ (Chrome or Edge)

**Install on Windows:** download [SayPlay-Windows.zip](https://odoema.github.io/sayplay/SayPlay-Windows.zip), extract it, then double-click **Install SayPlay**. You can also open the online version and use the browser's install button.

## Voice commands

| Say | What happens |
|---|---|
| play music, play | Starts or carries on |
| stop, pause | Stops |
| next song, previous song | Changes song |
| louder, quieter | Changes volume (tap the microphone first, or say "volume up" and "volume down") |
| shuffle music | Plays in random order |
| play number 3 | Plays the third item |
| play *song name* | Finds it in your playlist (tap the microphone first) |

The first microphone tap turns on **Keep listening**, so later commands need no tap.

## If it mishears you

- **Teach it my voice** has you say each command twice and remembers how the speech service writes it.
- After a tap, if a command is not understood, press the button for what you meant. SayPlay remembers that too.
- While a song plays, the music dips when you start speaking.
- **Check microphone** shows which microphone is in use and how well it hears you.

## Without internet

YouTube links need internet: SayPlay plays them in YouTube's own player and does not download them. Music files you add are kept in your browser on your device and play offline. Use **Offline** beside a YouTube link to choose your own file for that song; SayPlay switches to it when the internet drops.

Voice normally needs internet too. Where the browser supports it, **Get offline voice** downloads a language pack so commands work without it.

## Privacy

Playlists and files stay in your browser. Speech is turned into text by the browser's speech service (Google or Microsoft), except when the offline voice pack is in use.

## Files

- `docs/` is the app, published with GitHub Pages
- `windows/` holds the Windows installer and launcher
- `build-windows.sh` rebuilds the Windows download after a change
