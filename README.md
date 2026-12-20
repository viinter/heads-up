# Heads Up

A forehead guessing party game that runs in any phone browser (Firefox included).

## Put it online with GitHub Pages (free, about 10 minutes, works from a phone)

1. Unzip `heads-up.zip`. You should have 8 files: `index.html`, `app.js`, `decks.js`, `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` and this `README.md`.
2. Go to **github.com** and sign up for a free account (or sign in).
3. Tap **+** (top right) → **New repository**. Call it `heads-up`, leave it **Public**, and tap **Create repository**.
4. On the new repository page, tap **uploading an existing file**. Select all the files from step 1 at once, then tap **Commit changes**.
5. Go to the repository's **Settings** → **Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**, then tap **Save**.
6. Wait a minute or two, then open **https://YOUR-USERNAME.github.io/heads-up/** in Firefox.

If a menu or tab is missing on your phone, switch your browser to "Desktop site" and try again.

## Put it on your home screen

Open the address in your browser and use **Add to Home screen** (Firefox: ⋮ menu → Add to Home screen; iPhone Safari: Share → Add to Home Screen). It then opens like an app and works without internet once it's loaded.

## Tilt controls

Tilt needs the page to be served over https, which GitHub Pages does.

- **iPhone:** the first time you start a round, iOS asks to allow motion access. Tap **Allow**.
- If down and up are the wrong way round on a phone, turn on **Swap tilt directions** in Settings on that phone.
- Turn off your phone's rotation lock so the word turns sideways with the phone.
- Tapping the right side (got it) or left side (pass) always works too.

## Two ways to play

Use the switch in the top corner of the home screen:

- **Heads Up:** the guesser holds the phone on their forehead and friends give clues. Tilt or tap to score.
- **Articulate:** the describer holds the phone so only they can see it and describes each word. Tap **Got it** or **Pass**.

Any deck works in either mode. Turn on **Challenge rounds** in Settings for a random rule each round.

## Adding or changing decks

All the built-in words are in `decks.js`. On GitHub, open the file, tap the pencil icon to edit, and follow the notes at the top of the file. Commit the change and the game updates within a few minutes. Open it twice to pick up the new version, because it keeps an offline copy.

## Backing up your own lists

In **Your lists**, tap **Export** for:
- a **backup link**: open it on any phone to add all your lists there
- a **backup file**: bring it back with **Import file**
- **code for decks.js**: paste it just before the last line of decks.js to build your lists into the game for everyone

## Sharing your own lists

In **Your lists**, tap **Share** on a list. Send the link to friends: when they open it, the list is added to their phone. Lists and played words are saved on each phone separately.
