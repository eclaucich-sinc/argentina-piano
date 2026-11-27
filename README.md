# Piano Argentino

The map of Argentina as a piano: the 23 provinces and the Islas Malvinas are the 24 keys.
CABA is marked on the map but is not a key.
Press play on a song and watch the map light up and get painted as the music goes.

## Run it

Open `index.html` in a browser. There's no build step and nothing to install.
(Or serve the folder with `python3 -m http.server` and go to http://localhost:8000.)

- **Click** a province or a key on the keyboard to play it. **Drag** across the map for a glissando.
- **Songs:** pick one from the list. Press `Space` to play or pause.
- **MIDI:** load or drag-and-drop any `.mid` file to play it on the map. Drums are ignored.
- **Paint:** while a song plays, provinces keep a tint proportional to how often they were played,
  so you end up with a heatmap of the song. "Most played provinces" lists the winners.

## How notes map to provinces

Keys are sorted by latitude, from south to north, and given consecutive semitones:

| Note | Key | Note | Key |
|---|---|---|---|
| F3 | Tierra del Fuego | E4 | Entre Ríos |
| F♯3 | Islas Malvinas | F4 | San Juan |
| G3 | Santa Cruz | F♯4 | Santa Fe |
| G♯3 | Chubut | G4 | La Rioja |
| A3 | Río Negro | G♯4 | Corrientes |
| A♯3 | Neuquén | A4 | Santiago del Estero |
| B3 | La Pampa | A♯4 | Catamarca |
| **C4** | **Buenos Aires** (middle C) | B4 | Tucumán |
| C♯4 | Mendoza | C5 | Misiones |
| D4 | San Luis | C♯5 | Chaco |
| D♯4 | Córdoba | D5 | Formosa |
| | | D♯5 | Salta |
| | | E5 | Jujuy |

Notes outside F3–E5 still sound at their real pitch. They light up the province with the
same note name in the nearest octave.

## Adding a song

Songs live in [js/songs.js](js/songs.js) and use a small text notation:

```
E4:1 E4 F4 G4 | G4 F4 E4 D4 | C4+E4+G4:2 r:2
```

- `note:beats` sets a note and its length. The length carries over to the following notes until you change it.
- `a+b+c` is a chord, `r` is a rest, and `|` is a bar line (ignored).
- `T140` changes the tempo from that point on.

Each song has a `bpm` and one or more `voices` that play together.

## Files

- `index.html`, `css/style.css`: page and styles
- `js/app.js`: map and keyboard rendering, interaction, visuals
- `js/audio.js`: Web Audio synth (piano, music box, synth) and song scheduler
- `js/midi.js`: small Standard MIDI File parser
- `js/songs.js`: built-in songs (public domain)
- `js/map-data.js`: generated SVG paths (`PROVINCES` = the 24 keys, `CABA` = the marker). Rebuild with
  `python3 tools/build_map.py ne_10m_admin_1_states_provinces.geojson > js/map-data.js`
  using [Natural Earth admin-1](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_1_states_provinces.geojson).
