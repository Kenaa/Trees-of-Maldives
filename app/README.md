# Last Trees of Maldives

A public register of the trees still standing in Malé City, and the ones that are gone. It is an app that installs from the browser, works without a signal, and reads in English and Dhivehi.

This folder is a complete rebuild. The site at the top of the repository is the old one, and it stays as it is until this one is launched.

![The app in light: the map, a tree, the register in Dhivehi, and the form](docs/light.jpg)

![The app in dark: the map in Dhivehi, the register, the form and the About page](docs/dark.jpg)

## Run it

You need Node 22 or newer.

```sh
cd app
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm run typecheck` | Checks the types |
| `npm test` | Checks the rules, the sending and the Google script |
| `npm run e2e` | Checks every page in a real browser: both languages, both looks, offline, and the dashboard |
| `npm run build` | Makes the finished site in `dist/` |

Settings for a build:

| Name | What it is |
| --- | --- |
| `VITE_SUBMIT_URL` | The address of the Google script that receives records. Without it the app keeps records on the phone and says that sending is not switched on. |
| `BASE_PATH` | Where the site lives. `/Trees-of-Maldives/` unless you set it. Use `/` for a domain of its own. |
| `SITE_URL` | The full address, for the site map and shared links. |

## How it fits together

```
phone → google/Code.gs → private Sheet and Drive → you approve → a commit to public/data → the site
```

| Folder | What is in it |
| --- | --- |
| `src/pages` | One file for each page |
| `src/components` | The parts the pages share |
| `src/lib` | The register, the form's rules, the photographs and the records waiting to be sent |
| `src/i18n` | Every word, in English and Dhivehi |
| `public/data/trees.json` | The register. The Google script writes it, so please correct records in the Sheet and not here. |
| `public/map` | The street map, cut from open data so that it works offline. `tools/build-map.py` makes it. |
| `google` | The script and dashboard that run in Google, and [how to set them up](google/README.md) |

## The look

- Simple, with one green. Only trees are green in the dark.
- In the dark, all words are white and buttons are white with dark words.
- Everything starts and ends on the same two lines, 16 pixels from the edges.
- Faruma is the only font used for Dhivehi. It has no bold, so headings are larger and not heavier.

The browser tests check the white text, the font and the bottom bar, so a change that breaks them does not get through.

## Before launch

- Ask the President's Office for permission to use Faruma on a website. See [the note](src/fonts/NOTICE.md).
- Have a native speaker read the Dhivehi.
- Set up the [Google part](google/README.md) and send a real record through it.

## Credits

The map uses © OpenStreetMap contributors, supplied by Overture Maps. English is set in Wix Madefor (SIL Open Font Licence).
