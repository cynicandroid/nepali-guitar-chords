# Nepali Guitar Chords & Tabs

[GNU GPL v3 or later](LICENSE.md) · [Full license text](LICENSE)

Welcome to the **Nepali Guitar Chords & Tabs Collection**! A collection of guitar chords and tabs for Nepali, Hindi, and English songs. The web app lets you search the collection and use it while you practice.

## The web app

Search by song title, genre, or capo, or filter by Nepali, Hindi, or English. Browse the song list alphabetically; on mobile, the letter selector stays at the side and follows the section you’re reading.

Open a chart to transpose its chords. The displayed key and Circle of Fifths update with the transposition. Auto-scroll has an adjustable start delay and speed, can be paused or resumed from the scroll controls, and highlights the upcoming song lines as you play.

Settings lets you choose the light or dark theme, default song text size and scroll speed, set the scroll delay, and show or hide the Metronome and Drum Beat Sampler controls on song pages. Enable “Let me edit songs” to show an edit icon on song pages. Select it to open Add/Update Song with the song loaded for editing; changes are saved as a copy in this browser. Song pages also include strumming playback, favorites, and recently opened songs. The Tools page has background Tanpura and Tabla players. You can keep the screen awake, use fullscreen mode, and share a link to a song. Browser back navigation returns to the previous song or page; at the end of the app history, it asks before exiting.

You can install the app on supported browsers. It keeps the app and practice audio available offline; Tanpura samples can be downloaded separately, and song-list updates require a connection. Songs added or updated through Add/Update Song can be downloaded as Markdown and saved locally in the browser.

## Run it locally

Install Python 3.9 or later, then run this from the project folder:

```bash
python3 server.py
```

On Windows, you can use `py server.py`. Open <http://localhost:8000> in your browser. If you have [Just](https://github.com/casey/just), `just serve` starts the same server.

The app needs to be served over HTTP; opening `index.html` directly won’t load its JavaScript modules or song data. For a public deployment, use HTTPS so service workers and installation can work.

## Reference charts

These charts are also available in the app’s help section:

- [Chord reference chart](Guitar%20Tabs/guitar-chord-chart.png)
- [Standard chords diagram](Guitar%20Tabs/guitar-chords.jpg)
- [Circle of Fifths](Guitar%20Tabs/circle-of-fifths.webp)

## Credits

- The chord chart is TrueFire’s [Ultimate Guitar Chord Chart](https://truefire.com/guitar-chord-charts/).
- The standard chords diagram has Reddit branding and an Adobe Stock watermark. Its original source and license haven’t been identified.
- The source and license for the Circle of Fifths image weren’t recorded.

## Song charts

The individual charts are in [`songs/`](songs/). After adding or editing `.docx` charts in `Guitar Tabs/`, or placing a downloaded song `.md` file in `songs/`, regenerate the song data with:

```bash
just generate
```

This runs `convert.py` and then imports downloaded Markdown charts into `songs.json`. To import downloaded charts without regenerating the `.docx` charts, run `just import-personal-songs`.

The web app uses a service worker to cache its app files and practice audio. When changing files listed in the precache in `sw.js`, update `CACHE_NAME` so users can receive the new version.
