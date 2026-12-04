# Talk: Voice Translator

Speak in one language and hear it in another. Talk is a phone-first web app you can install on your home screen like a regular app. You don't need an account or an API key.

**▶ Open it:** https://gcodemastertech-cmd.github.io/talk-translator/

## Features

- **Push to talk.** Hold the orb and speak. Your words appear live, and when you let go the translation shows up and is spoken right away. It translates in the background while you talk, so the result is usually ready the moment you release.
- **Never talks over you.** Pressing the mic stops any playback, and nothing is spoken while the button is held.
- **Hear it out loud.** Translations play back in a native voice, with a **Slow** button for tricky phrases.
- **Conversation mode.** Set the phone between two people. Each person holds their own mic and has their own language, and the top half shows upside-down so the other person can read it.
- **36 languages** to search, with native names and a one-tap swap.
- **Phrasebook.** Star any translation to save it. Recent translations stay on the device and replay with a tap.
- Copy and share buttons, adjustable voice speed, and a typing mode.
- **Installable.** The app shell is cached so it opens even with a bad signal.

## Which browser?

Voice input uses the browser's own speech recognition:

- ✅ **Chrome** (Android) and **Safari** (iPhone) work.
- ❌ **Brave** blocks speech recognition. Talk detects Brave and offers a one-tap **Open in Chrome** button.
- On iPhone, if the home-screen icon won't hear you, open the link in Safari itself.

**Tip:** after pressing the mic, wait for the short buzz (or "Go ahead") before you start talking. The first half-second is the phone switching the mic on.

## Install on your phone

- **Android (Chrome):** open the link, tap ⋮ → **Add to Home screen** / **Install app**.
- **iPhone (Safari):** open the link, tap **Share** → **Add to Home Screen**.

## How it works

| Part | Uses |
|---|---|
| Speech → text | Your browser's built-in speech recognition (Chrome, Edge, Safari) |
| Translation | [MyMemory](https://mymemory.translated.net/) free API |
| Text → speech | Your device's built-in voices |
| Storage | `localStorage`, so your history never leaves the phone |

The free translation limit is about 5,000 characters a day. Add your email in **Settings** to raise it to about 50,000. If a language won't speak out loud, install that voice in your phone's text-to-speech settings.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Microphone access needs `https://` or `localhost`.

## Files

```
index.html            app layout
style.css             look & animations
app.js                speech, translation, history, conversation mode
sw.js                 offline app shell
manifest.webmanifest  install info
icons/                app icons
```
