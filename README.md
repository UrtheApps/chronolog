# Chronolog

An Android app for watching all of Star Trek in the order it happens: 961 episodes and 14 movies, split into 139 stops.

- **Progress** shows the percentage watched overall and for each series, plus what to watch next. The chart plots every stop as a star on one course, which lights up as you go.
- **Series** opens each season and lists every episode to tick off. The arrow on each row opens a short, spoiler-free synopsis.
- **Timeline** lists every stop in story order, with notes where the order departs from how it aired.

It works offline, asks for no permissions and has no accounts or ads. Progress is stored on the phone and included in Android's own backup when that is turned on.

## Install

1. Open the **Actions** tab, pick the latest **Build APK** run and download `chronolog-apk`.
2. Unzip it, copy `app-debug.apk` to the phone and open it. Android asks you to allow installs from that app the first time.

Needs Android 8.0 or later.

## Build it yourself

Open the folder in Android Studio, or run `./gradlew assembleDebug`. The APK lands in `app/build/outputs/apk/debug/`.

## How it is put together

The screens are HTML, CSS and JavaScript bundled in the app (`app/src/main/assets/`) and shown by one small Java activity, which also stores progress. There are no third-party libraries. The Chakra Petch font is bundled under the SIL Open Font License (`assets/fonts/OFL.txt`).

| File | What it holds |
| --- | --- |
| `data/titles.json` | Every series, season, episode and movie |
| `data/timeline.json` | The watch order, with notes |
| `data/synopses.json` | One short synopsis for every episode and movie, written for this app |
| `tools/build_catalog.py` | Checks these files and writes `catalog.js` for the app |
| `tools/model.test.js` | Tests for the percentages and watch order |

## Add a new season

1. Add the season to `data/titles.json` a stop to `data/timeline.json` and synopses to `data/synopses.json`.
2. Run `python3 tools/build_catalog.py`. It stops with a message if a title is missing from the timeline, listed twice or has no synopsis.
3. Update the totals in `tools/model.test.js`, then run `node --test tools/model.test.js`.
4. Raise `versionCode` in `app/build.gradle` and push.

Episode ids such as `DS9-3-14` are how progress is saved, so don't change existing ones.

## Good to know

- Feature-length episodes that count as two, such as *Emissary*, are one row and count as two episodes in the percentages.
- `app/debug.keystore` is a shared debug key, so new builds install over old ones without losing progress. Replace it with a private key before publishing the app anywhere.

Stardates and episode numbers come from Memory Alpha; in-universe years come from Wikipedia's Timeline of Star Trek.

The interface is an original design. This is an unofficial fan project. It is not affiliated with or endorsed by the owners of Star Trek.
