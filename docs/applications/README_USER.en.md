# 📗 MyKTAMap — User Guide

## 📖 The story

### Where it comes from

MyKTAMap was born from a simple need: having, **in your pocket**, a cataphile map that is **reliable, offline, and doesn't leak**. Not an app store that asks for access to your contacts to display a map. Not a website that tracks you the moment you click. Not a cloud that decides tomorrow to send you a newsletter or resell your traces.

Just a `.zip` file containing the map, opened in a browser tab, that works **without a network**, and that gives you **full control** over what you do with it.

### Who it's for

For those who go down. Parisian cataphiles, amateur cavers, prudent urban explorers, rescuers trained for underground environments, heritage researchers — in short, anyone with a **legitimate and respectful** use of these places who wants a tool that doesn't put anyone in danger (neither people nor places).

The app has **no ambition to replace** old annotated paper maps, outings guided by elders, oral transmission, collective memory. It comes **as a complement**, like a digital layer superimposed on this knowledge — not a substitute.

### The philosophy

- 🌐 **100% offline by default** — the app works without a network once the map is loaded. You can launch it on a plane, in the metro, or 30 m underground.
- 🔒 **Zero telemetry** — no third-party service is called to track you. The only outside requests are the update check and, if one of your maps is GPS-calibrated, the background of the Map view, OpenStreetMap or the IGN (on by default, can be turned off in ⚙️ Configuration): none of your map data goes out. Only when you start a search in it, the BRGM and the IGN are added for the **Subsurface** tool: they receive the place you search. The auditor can verify in `🔒 Network audit`.
- 📦 **Data ownership** — your annotations, your photos, your measurements are stored **locally**, in the browser. No one else has access to them. You can export everything at any time (**⬆️ Export → 💾 Full export**) and erase everything in 2 clicks (`💥 Reset everything`).
- 🤝 **Open code** — the license is `CC BY-NC-SA 4.0`. You can read the code, audit it. No black box, no marketing.
- ⚖️ **Discretion = respect** — a map shared carelessly is a weakened place. The app contains no maps by default; it is up to each user to load their own, and **not to distribute them** beyond the circle of trust.

### What the app is not

- ❌ **Not an underground GPS** — native geolocation doesn't work under rock. The app's "tracker" is a **pedometer + heading** that drifts quickly; you need to recalibrate regularly.
- ❌ **Not a safety guarantee** — the map gives the path, not the oxygen. You remain the sole judge of the risks (collapses, water, gas, fatigue).
- ❌ **Not a directory** — the app does not reference places. It displays what you give it, period.
- ❌ **Not a social network** — no account to create, no public profile, no one-click sharing. You choose who you send your `.zip` to, and how.

---

## 🙏 Acknowledgements

MyKTAMap would not exist without the work, knowledge and patience of many people. This project is carried by **one person** on the development side (KARMA), but it relies on **communities**, **open-source tools**, and **people** who took the time to pass things on.

### To the cataphile community

To the elders who surveyed the galleries with a pencil, map in hand, generation after generation. To the enthusiasts who compiled, digitized, cross-checked, verified. To those who pass it on — on outings, during initiations, whispering to a beginner "no, this way, not that way". MyKTAMap is just **one more tool** in this long chain. Without your maps, without your stories, without your vigilance, this app would have nothing to display.

### To the beta-testers in the field

To those who agreed to go down with an unstable `1.x.y-beta` version, to come back up with screenshots of bugs, to report UX friction, to propose features impossible to imagine from a desk. To the few comrades who tested every release underground, in the dark, in the cold, and who took the trouble to tell what was wrong. Your feedback shaped every hotfix — without you, the app would have remained a comfortable prototype from a couch.

### To the open-source tools

MyKTAMap relies entirely on **open-source bricks**. Without these projects, the app simply would not exist:

- 🍃 **[Leaflet](https://leafletjs.com/)** *(BSD 2-Clause)* — interactive map engine. Heart of the map display. Thanks to **Vladimir Agafonkin** and the many contributors of the project.
- 🔄 **[Leaflet.ImageOverlay.Rotated](https://github.com/IvanSanchez/Leaflet.ImageOverlay.Rotated)** *(BSD 2-Clause, vendored)* — plugin that projects an image as a parallelogram via 3 corners (CSS matrix transform). Used for the **2-anchor** calibration of image layers and for the projection of MyKTAMap plans **onto the Map view**. Thanks to **Iván Sánchez Ortega** for this elegant plugin.
- 📦 **[JSZip](https://stuk.github.io/jszip/)** *(MIT/GPL dual)* — reading and writing of `.zip` archives on the browser side (maps, sessions, exports, partial extraction for the HOME mini-map). Thanks to **Stuart Knightley** and contributors.
- 📤 **[jsPDF](https://github.com/parallax/jsPDF)** *(MIT)* — generation of printable PDFs (A0 → A4, portrait/landscape, miniature page Rescue Mode, embed Story Mode).
- 📸 **[html2canvas](https://html2canvas.hertzen.com/)** *(MIT, vendored)* — DOM-to-image capture (canvas → PNG). Used to embed the **Leaflet OSM map** in the **« Firefighters Briefing »** PDFs of the Rescue Mode: the full graphic stack (tiles + overlays + projected plan) is captured as a frozen image and embedded in the PDF handed to external rescue teams. Thanks to **Niklas von Hertzen** and contributors.
- 🧊 **[three.js](https://threejs.org/)** *(MIT, vendored)* — 3D engine for the browser (WebGL). Draws the **🧊 3D view**: the map in relief around your position. Loaded only the first time the view opens, then available offline. Thanks to **Ricardo Cabello (mrdoob)** and the contributors.
- 📄 **[PDF.js](https://mozilla.github.io/pdf.js/)** *(Apache 2.0, vendored)* — displays the PDFs of Story Mode and the Logbook inside the app, without sending anything elsewhere. Thanks to **Mozilla** and the contributors.
- 🎨 **[Twemoji](https://github.com/twitter/twemoji)** *(artwork CC-BY 4.0, [twemoji-colr](https://github.com/mozilla/twemoji-colr) font by Mozilla, Apache 2.0, subset)* — draws the emoji in the app's texts (messages, alerts, profile medals, export legend, 3D view labels): they look the same on iPhone, Android and PC, offline, with nothing downloaded from elsewhere. Thanks to the **Twemoji** authors and to **Mozilla** for the colour version.
- ✏️ **[Lucide](https://lucide.dev/)** *(ISC, partly [Feather](https://feathericons.com/), MIT)* — artwork of most interface icons; the underground icons are drawn for the app. Thanks to **Cole Bemis** and the Lucide contributors.
- 🎨 **Fonts** — **[Montserrat](https://github.com/JulietaUla/Montserrat)** and **[Bodoni Moda](https://github.com/indestructible-type/Bodoni)** *(SIL OFL 1.1)*, **[Permanent Marker](https://fonts.google.com/specimen/Permanent+Marker)** *(Apache 2.0)*: texts of the welcome page and engraved plaques of the 🧊 3D view, served by the app itself.
- 🌍 **[OpenStreetMap](https://www.openstreetmap.org/) & its contributors** — licensed under **[ODbL](https://opendatacommons.org/licenses/odbl/)** (free to reuse, provided the source and the license are credited). Worldwide map data displayed in the **Map view** (modal + HOME widget) **as soon as one of your maps is GPS-calibrated** (on by default, can be turned off in ⚙️ Configuration). The app shows the `© OpenStreetMap (ODbL)` attribution in the corner of every OSM map, **as the ODbL license requires**. Tile hosting: **[OSM Foundation](https://wiki.osmfoundation.org/wiki/Privacy_Policy)** (non-commercial foundation, public logs policy, no advertising tracking). Without this monumental common good — built since 2004 by **thousands of volunteers** mapping the world street by street — the Map view would not exist.
- 🌍 **[IGN – Géoplateforme](https://cartes.gouv.fr/)** (French national mapping agency) — aerial photos, map and LiDAR relief, under the **[Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf)** (French open licence: free to reuse, provided the source is credited). Shown only if you choose an IGN background; the corner of the map then names the IGN and this license.
- 🌍 **[BRGM](https://www.brgm.fr/)** (French geological survey) — boreholes, former quarries, ground movements and cavities of the Subsurface tool, under the **[Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf)** (French open licence: free to reuse, provided the source and date are credited). Requested only when you start a search; the source and license are shown with the results.
- 🧭 **Dijkstra's algorithm** (1959) — shortest path calculation for assisted itineraries. Edsger W. Dijkstra (1930-2002): thanks for this 60+ year old idea that still underpins Google Maps, OpenStreetMap routing, and every GPS in the world.
- 🌐 **[GPX 1.1 standard](https://www.topografix.com/gpx.asp)** — exchange format with TopoDroid, OsmAnd, Strava, Garmin and the outdoor ecosystem.
- 🛡️ **[Web standards](https://developer.mozilla.org/)** — Service Worker, IndexedDB, WebAuthn, FileSystemAccess API, Geolocation API. Maintained by thousands of people we will never meet and to whom we owe enormously.

> 📜 **License compliance**: vendored files (`lib/leaflet/`, `lib/leaflet-imageoverlay-rotated.js`, `lib/jszip.min.js`, `lib/jspdf.umd.min.js`, `lib/html2canvas.min.js`, `lib/three/`, `lib/pdfjs/`, `lib/bodoni-moda/`) keep their original license; the Lucide icon license is in `icon/LICENSE-lucide.txt`, the font licenses are in `fonts/`; the emoji font (`fonts/kta-emoji.woff2`, Twemoji subset) has its own next to it (`fonts/LICENSE-twemoji.txt`). For network details (when each resource is contacted), see the **[Network Audit](./NETWORK_AUDIT.md)** (also accessible from the Audit modal in the app).

### To the PWA ecosystem

To the browsers (Chromium, Firefox, Safari, their mobile forks) that implement modern web standards and allow a simple page to function like a native app without depending on a store.

### To the development assistant

A good part of the code in this version was co-written with **Claude (Anthropic)**, an AI assistant that accompanied development over dozens of sessions. It's a tool just like Leaflet or JSZip — useful, honestly documented, and one that does not replace the vision or the final decisions (always on the human side).

### To you reading this guide

For taking 10 minutes to read instead of clicking blindly. This is exactly the state of mind these places require — **taking the time, understanding before acting, respecting what we don't yet master**.

> If you want to contribute — a bug report, a suggestion, a hand with the docs — go through the repo issue tracker or the usual community channels.

---

**Library & algorithm credits** — 🍃 Leaflet (interactive mapping) · 🔄 Leaflet.ImageOverlay.Rotated (2-anchor fitting + Map view projection) · 📦 JSZip (reading/writing ZIP archives) · 📤 jsPDF (printable PDF export) · 📸 html2canvas (DOM capture for the firefighters' Briefing PDF) · 🧊 three.js (3D view) · 📄 PDF.js (PDF reading) · ✏️ Lucide (icons) · 🎨 Twemoji (emoji in texts, CC-BY 4.0) · 🌍 OpenStreetMap & contributors (ODbL data, Map view can be turned off) · 🌍 IGN – Géoplateforme (map backgrounds, Licence Ouverte 2.0) · 🌍 BRGM (subsurface data, Licence Ouverte 2.0) · 🧭 Dijkstra (shortest path for itineraries) · 🌐 GPX 1.1 (outdoor exchange).

---

## 🔴 Important warnings

### 🔐 Data confidentiality — read this first

MyKTAMap is a field mapping tool that may contain sensitive information: **precise location of entrances, shafts, passages, underground structures.**

If this data were made public, it could:

- Make it easier for unprepared people to access dangerous places
- Cause overcrowding that damages these fragile spaces
- Expose users to legal proceedings
- Endanger ill-equipped people

**Rules that must absolutely be respected:**

- Never share your maps or data files outside your trusted group
- Never publish a screenshot showing coordinates or precise locations
- Never leave the app open and visible on a device that others can access

> These places belong to their history. Their preservation depends on the discretion of those who visit them.

### ⚠️ Position tracker warning

The tracker estimates your position **without GPS**, from the phone's motion sensors (accelerometer and gyroscope). It is **experimental**:

- the error grows the further you walk;
- accuracy varies a lot with the phone and how you hold it;
- level changes (stairs, ladders, shafts) are followed only when **smart navigation** is on and the passage is drawn; otherwise, realign when you change level.

**It is a visual aid, not a reliable navigation system.** Realign it (**📍 Realignment mode**, 🧭 Tracker menu) as soon as you recognise a landmark on the map. What to carry no matter what: "🆘 In an emergency underground".

### 🚨 Public alerts (real-time broadcast)

The author can broadcast **safety alerts** to the whole community: fire, access closure, toxic gases… Never commercial messages.

- **At launch**, a current alert shows up with its instructions: **pulsing red** = critical situation, must be read; **orange** = important information; **blue** = simple announcement. If there are several, a list sorts them from most to least serious. A **red** alert always comes first: it opens on its own, right away, even if an orange or blue alert is on screen or waiting its turn; that one comes back as soon as you close the red alert.
- **Got it** puts it away: it only comes back if the author edits it or publishes a new one.
- **The 🚨 button on the home screen** (left of 📖) takes the colour of the most serious unread alert (grey if there is none), with their count when there are several. Tapping it shows every current alert again, even read ones — or **No active alert**, or **Check unavailable** when offline: a way to find out whether an old alert still stands.
- **On an installation linked to a server** (never on myktamap.fr), the 🚨 window may offer **🔔 Show alerts and news on the app icon — Turn on**: nothing happens without that tap, and your device then asks for your consent. If you refuse, the line says **Turned off in the device settings** and does not come back. It is **never a safety channel**: underground, with no network, nothing gets through.

### 🔒 Privacy & Network audit

**Your annotations, sessions, maps and personal data stay on your device: nothing is sent to a server or to a third-party service.**

The app only contacts its own site (loading, updates, alerts, connection test) and OpenStreetMap, or the IGN if you pick one of its backgrounds, which serves the background of the **Map view** — on by default, can be turned off in ⚙️ Configuration. That service therefore sees the areas you look at, but none of your map data. The **Subsurface** tool also contacts the BRGM and the IGN, but only when you start a search or ask for an elevation or a terrain section; from a map, the area sent is enlarged and rounded. Two boxes in ⚙️ Configuration each turn off their own use: **Basemaps** and **Subsurface tool**.

To check it yourself: ⚙️ Configuration (home screen) › **Privacy**:

- **📋 View the network log** — every request the app makes, live, and whether it sends data; can be copied, exported or emptied. If a request sends data, or an outside address other than OpenStreetMap, IGN (`data.geopf.fr`) or BRGM (`geoservices.brgm.fr`, `data.geoscience.fr`) shows up (every outside address is shown in red, these included), **tell the author**: Instagram **@karma_kta** or **contact@myktamap.fr**.
- **📖 What does the app do on the network?** — the list of addresses the app can contact and how to check with your browser (F12, Network tab). The full audit page describes the current state; what changed in each version is on its "version history" page.
- **🔌 The "Database: off" badge**, at the bottom of the home screen next to the version number, tells you whether the installation you use is linked to an online database. On myktamap.fr it says "off", and it will stay that way: this site has no database and no backend. An independent installation (club, team) can declare one: the badge then changes colour and text. Tap it to read its status and open the list above. On an installation linked to a database it says "connected" or "unreachable"; if that installation's connection module is missing, the app shows **"Installation unavailable"** and stays closed: try again later or let its administrator know. Signed in to an account of the installation, your actions (password, sign out) sit at the top of **👤 My profile**, and an administrator manages accounts from **⚙️ Configuration**. **Signing out erases** that account's data from the device (installation plans, sessions, photos): anything not yet sent is flagged first. On such an installation: the ℹ️ sheet of a local map offers **☁️ Publish this map**, then to **replace your local copy** with the ☁️ version (your annotations, photos and favourites follow); the **💾** on a ☁️ map's row keeps it on your device (**✅** = kept and up to date); in the tracker, **📡 Share my position on this map** shows your marker to others, only if you tick it (it is your position **on the map**, your tracker's: the app does not use GPS). The **👥 Team** button, on the left of the map, shows who is on the map, whether they are viewing or editing it, and their position on the map if they share it (📍 Centre, 👁️ Follow, 〰 trail); on the home screen, **👥 N** on a ☁️ map means others have it open (**✏️**: being edited). In the **Route** window, **🧭 Show my route to the team** makes it visible (in yellow, read-only) to those who can see the map, updated at each step, removed when you erase it and after 24 h. On a map your access only lets you view, the drawing tools are greyed out: tapping one reminds you the map is read-only. On the sign-in screen of such an installation, the badge below the card tells you whether the database responds (tap it to check again), and the 📖 and 🆘 icons open the documentation and troubleshooting.

---

## 🚀 Getting started

### 👋 First launch

After the start screen, a short **Welcome** presentation scrolls by: what the app does, how it finds your way without GPS, why nothing leaves your device. Tap **Enter** (at the top or at the bottom) to reach the home screen, or **Discover** to scroll through it. The first time, **Enter** first shows the **terms of use** to accept. At the bottom, **Discover the app in 1 minute** opens the guided tour as you enter; otherwise it stays available in **📖 Documentation**. This presentation only shows once per device (and again after “💥 Reset everything”). On a private installation (club, association), the same presentation has an **Access code** field at the top: you can read everything without the code, but you only get in with it; ask the person who runs the installation. After 5 wrong codes, the field locks for a while (10 min, then longer) and shows the time left. The **🔐 local access code** is not offered at start-up: turn it on if you wish from **⚙️ Configuration** (“🔭 Going further”). On an installation hosted somewhere other than myktamap.fr (club, association), the first screen is shorter: the installation's name and text, **Enter** (or the **Access code** field), the documentation and the languages.

### 📱 Install the application on Mobile (iPhone/Android)

MyKTAMap installs like an app, without going through the App Store or Play Store:

1. Open `myktamap.fr` in Safari (iPhone) or Chrome (Android).
2. Share button ↑ (Safari) or ⋮ menu (Chrome) → **Add to Home Screen**, then confirm.
3. Always launch the app from the icon it creates: it opens full screen, without the browser bar.

> ⚠️ **On iPhone, install the app before storing your maps**: in Safari without installing, space is small (~50 MB) and may be wiped after a long period of inactivity; once installed, the app gets about 1 GB that lasts. Android and PC offer several GB. If space runs out, a warning appears: the map stays usable, but you will have to re-select its file each time you open it.

### 📥 Install the application on PC

In Chrome, open `myktamap.fr`, click **Install** at the right of the address bar and confirm. Then launch the app from the icon created on your desktop.

### 📦 Load a map

When the app opens, the **startup screen** draws a gallery (about 4 s), then gives way to the home screen as soon as it is ready. A tap, a click or Esc skips it. If your device is set to reduce motion, it appears without animation.

The home screen offers:

- **▶️ Resume [name]** — reopens the last map you used where you left it (same place, same zoom, same level), even after closing the app; reopening a map from the list does the same. If tracking was running, the map centres on your last known position and tracking stays stopped: restart it with ▶️.
- **📚 My maps** — every map you have already opened (🌐 server or 💾 local), most recent first; maps available on the server show up there on their own. A tap reopens the map.
- **📦 Add a map** — drop your ZIP file on the area (or tap it to pick the file), then **▶️ Load this map**. The map joins your list. An **image** (`.jpg`, `.png`, `.webp`) dropped there opens the **Generator** with the image as background: you just name the map.
- **🏗️ Generate a map** — creates a map from scratch.

> 🔄 **Re-importing a regenerated map** — if your ZIP has the **same name** as a map in your list (whatever the author and version), the app asks what to do instead of overwriting it or stacking a duplicate:
> - **🔄 Update** — replaces the existing entry. Your session, notes and links between maps are kept; photos are only replaced if the new ZIP contains some.
> - **➕ Keep both** — both versions live side by side in the list.
> - **Cancel** (or ✕, Esc, tap outside) — nothing is touched. This is the default choice.

### 📡 Offline use

Once you have entered the app with a connection (**Enter**, or the access code), MyKTAMap works **entirely offline**: the app keeps everything it needs on your device.

**To prepare an outing:**

1. Open the app **before leaving**, with a connection.
2. Load your map. It is stored in the app on first load (the **💾 Store the map in the app on first load** setting in ⚙️ Configuration, on by default): you will reopen it from **📚 My maps** without re-selecting the file.
3. Browse the map for a few seconds, then you can cut the network: the app keeps working.

The **dot** next to the version number, at the bottom of the home screen, tells you whether the app is ready: **green**, everything is saved for offline use; **red**, some files are missing — tap it with a connection to save everything (a red **📥** at the top of the home screen also reminds you). **Orange**: saving in progress, or no connection to finish it; **grey**: the status can't be checked (private browsing, incognito mode, very first load).

When a new version exists and you have a connection, the app offers to update; maps you kept offline stay on the device.

---

## 🆘 In an emergency underground

🧭 **Where to start, depending on your situation:**

| Your situation | The tool | Where to find it |
|---|---|---|
| I want to **get out as fast as possible** | 🚨 Emergency exit | 🚨 button in the top bar |
| I know where I am, but I am panicking: I need **my position and heading in very large print** | 🔆 XL display | 🧭 Tracker menu, red button |
| **I no longer know where I am** | ⛑️ I'm lost | 🧭 Tracker menu, orange button |
| **Someone else is lost**, I am coordinating teams | 🚑 Rescue Mode | 🔭 Going further › 🚑 Rescue Mode |

### 🎒 The reflexes, before any tool

- **Always tell someone on the surface before going down**, with your estimated return time. That is the golden rule.
- Carry a **paper map** (or the printed map), a **physical compass** — the phone's is distorted by the ground and metal reinforcements —, an Ariadne's thread if needed, and a **headlamp with spare batteries**, plus a backup lamp.
- Underground, never rely on your phone alone: it can fail, its battery can run out, its tracker can drift.
- If you get network coverage (often near shafts and manholes), alert someone on the surface **before** your battery dies.

### 🚨 Emergency exit — find the nearest exit

To get out **right now**, without thinking: injury, low battery, lamp failure. Tap **🚨** in the top bar (on the right, next to 📖 Story Mode), or say "**sortie**" to the 🎤 voice command (available in French only; the button only appears when the app is in French).

**What the app looks for**: points marked as an open exit — **Open quarry access** (`cao`), **Open rung shaft** (`peo`), **Open service stairs** (`eso`) — as well as those tagged `entrée` and the built-in "🚪 Map entry point" tag. **Closed** variants (`caf`, `pef`, `esf`) are ignored: a point marked closed will never be suggested to you. If the map has no recognised exit, a message reminds you of these tags.

**What is shown**: the app computes the **real path** through the galleries, including from one level to another through the map's junctions. The **🚨 Emergency exit** window shows the nearest one, its distance and its level (N0, N1…), a **🧭 Plot the route** button and a **▾ Show the N other exits** fold-out, sorted by distance.

- Once the route is drawn, the **guidance banner** tells you what to do at each junction; during an emergency exit it cannot be closed, even if guidance is turned off. If you stray, its button becomes **Nearest exit from here** (see "🪧 Guidance" in the route section).
- An exit marked **Straight-line distance — route not verified** (dashed card) has no computed path: it is filed under **Unconfirmed**, and if no exit has a verified path, a red banner says so first. Beware: it may be unreachable (walls, isolated floor).
- An exit whose path goes through a **Filled to roof** or **collapsed** zone is ranked after those that avoid it, and the window says so (no other path avoids it).

**Where the computation starts**: from your current position, as soon as tracking is on or you have located yourself once since opening the map ("📍 I am here", realignment, portal, restored session); the window tells you which. If you have **never** located yourself, the app asks **Where are you?**: tap your position on the map. That tap also realigns tracking, so the route and the XL display start from the same spot.

**Where it ends**: on a multi-level plan, **🧭 Go there** from a point's popup ends the route on the **point's level**, even if you are looking at another level (point between levels: the level shown if it serves it), like **📍 I am here**.

A vibration confirms the exit found or alerts you if there is none, even when **📳 Haptic vibration** is off. Everything is computed on your device, without network.

### 🔆 XL display

You know where you are, but you are panicking and need the essentials **in very large print**: re-orient yourself, spot a nearby shaft, check your heading, read your position out to someone. In the **🧭 Tracker** menu, the red **🔆 XL display (position + heading)** button opens a full-screen view that fits without scrolling:

- 🗺️ **A mini-map** filling almost the whole screen, tightly zoomed and centred on you, in **your legend's colours**, with your route, **the map's points and your own** (on the level shown), and the same orientation as the map in "oriented map" mode.
- 🖐️ **You can drag and pinch it** to look further. As soon as you move it, it stops following you and turns back **North up**; the **🎯 Recenter** button brings it back to you and resumes following and orientation.
- 📍 **Recognise a point?** Tap it: a bubble shows its name, type and note. **📍 I am here** realigns your tracking on it, exactly like a point's bubble on the map — the way to correct a drift without leaving the screen. The map then recentres on you.
- 🧭 **A giant compass** sitting on your position, showing your heading in real time. The first time, the browser asks for access to the orientation sensors: accept, otherwise it stays frozen.
- 🪧 **The next guidance instruction in large print** ("In 40 m, turn left"), if a route is drawn and tracking is on. On a deviation, **See the options on the map** takes you back to the banner.
- 🔋 **A status line** at the top right: your battery (if **🔋 Battery level** is enabled in ⚙️ Configuration), the tracker and compass state. The map name sits under the title.
- 📋 **Your GPS coordinates, if your map is georeferenced**: the 📋 icon at the end of the status line opens a bubble that shows them **in very large print**, readable from a metre away — the ones you read out to rescuers —, with a line saying whether it is your tracked position, your last known position, or the **map's starting position, never confirmed**. Its **📋 Copy my position** button copies the coordinates alone (`48.856600, 2.352200`), ready to paste into a text message or a maps app. ⚠️ If your position was never confirmed, the bubble says so but the message does not: tell whoever you write to as well. Map not georeferenced: no icon, no coordinates are shown.

The screen follows the app's theme, does not go to sleep while open and also fits in landscape. To leave: the big **↩️ EXIT XL DISPLAY** button, always at the bottom, or **Esc** on a computer (if a bubble is open, Esc closes the bubble first).

### ⛑️ I'm lost

You no longer know where you are. In the **🧭 Tracker** menu, the orange **⛑️ I'm lost — Emergency mode** button estimates the **area where you may be**, from your last sure position, the elapsed time and what you see around you. It is a geometric aid: it does not replace the reflexes above.

#### 📚 First, the best practices

The **📚 Best practices** fold-out block, at the top of the window, recalls them:

- **🧘 Stay calm (first)** — stop, breathe. Panic makes you lose your bearings and wastes light and energy. Eat or drink a little if you have something.
- **🗺️ Orientation** — **retrace your steps** rather than trying to reach your destination. Look for the **main passages** (haulage ways, straight galleries, railway tracks) that lead to known landmarks. Take a compass bearing at each junction. **Listen**: traffic, metro, running water point to a direction.
- **🔦 Light & resources** — switch your lamp to power saving straight away, keep your backup lamp, drink a little but ration it.
- **📡 Communication** — as soon as you get a signal, alert the surface: **📋 Copy report** prepares the message.
- **📍 If you decide to wait** — settle at an **identifiable** spot (numbered shaft, named room) and mark your location so you can be found. Stay put if **no one knows you are there**.
- **⚠️ What not to do** — don't follow water (fissures lead to dangerous passages), don't try an unknown passage because it "goes up", don't trust the tracker (it drifts, especially under stress).

These general principles replace neither training nor equipment.

#### 🎯 Estimate the area

1. **📍 Last known position** — where you were sure to be: search a map point by name, or **📍 Click map**, or **🧭 Tracker position** if tracking is on.
2. **⏱️ Elapsed time** — from 1 to 90 minutes. Beyond that, the area gets too wide: better to raise the alarm.
3. **🏃 Assumed walking speed** — the area's radius is speed × time. These speeds are the same as the route's, and your choice is kept on this device.

| Choice | Speed | Radius for 10 min |
|---|---|---|
| 🤕 **Injured** — hampered progress | 2 km/h | ~333 m |
| 🐌 **Slow** — tight squeezes, exploration | 3 km/h | ~500 m |
| 🚶 **Normal** *(default)* | 5 km/h | ~833 m |
| 🏃 **Fast** — familiar route | 7 km/h | ~1167 m |

4. **🔮 Visual clues** (optional but very useful) — what you see, separated by commas: *water jug, ram marking, broken shaft*. The app looks for them in the name, description and tags of every point on the map.
5. Tap **🎯 Compute the zone**.

**On the map**:

| Element | Meaning |
|---|---|
| **Pulsing orange circle** | The search area |
| **📍 pulsing green** | Your last known position |
| **🔮 pulsing purple** | A clue found **inside the area** — the most important |
| **· grey** | A clue found **outside the area**, set aside |
| **Inner purple circle** | Your most likely position, at the centre of the clues inside the area (if there is at least one) |

If the area exceeds the map, an orange banner says so ("you could be anywhere"): reduce the time or add clues. Changing the speed recomputes the area at once.

**Example** — you left the last known shaft 20 min ago and see a "Ram" marking and a water jug: pick the shaft, 20 min, `ram, jug`. If a "Ram marking" point falls inside the area, a purple circle points it out.

**Then**:

- **📋 Copy report** — a ready-made message (map, position, time, clues, likely position, time stamp) to send by text or radio.
- **✅ Delete the zone and save my presumed position** — removes the area and places a ⚠️ point at the likely position, which you can export like any other point.
- **🗑️ Clear the zone and close** — removes everything, without creating a point.
- **👁️ Close** (or ✕, or tap outside) — closes the window but leaves the area on the map to explore; reopening ⛑️ brings back your settings.

---

## 🗺️ Using the map

### 🧭 Interface overview

**At the top**, a fixed bar:

- the **compass rose** on the left takes you back to the home screen;
- the **map name** opens **🗂️ Switch map** (see below);
- the **counters** 📍 points · 🛣️ paths · ⬛ zones · 🏛️ structures · 📸 photos open **📊 Session details**;
- on the right: **📖** Story Mode, **🌍** basemap under the map, OpenStreetMap or IGN (georeferenced map, see “🌍 Map view”), **🚨** Emergency exit, **🔋** battery.

**At the bottom**, a status bar groups what is in progress: 📐 measurement, 📏 total path distance, 🗺️ route (distance, time, pace — tap it to open the route) and the **🧭 tracker** light (ON · steps · distance while tracking; tap it to open the Tracker menu). It wraps onto a second line if everything doesn't fit; the ▾▴ button collapses it.

**On the sides**, the two side bars hold the tools. The interface is organized into **15 groups** spread over the **two side bars** — left: ⭐ Favorites, 📚 Help, ⚙️ Settings, ⬇️ Load, ⬆️ Save, 📊 Data editor, ⏪ History; right: 🔍 Search, 🧭 Tracker, 📐 Measurement, ✏️ Edit, ⬛ Floor and relief, 🛣️ Paths, ⬛ Zones, 🏛️ Structures. At the top of the right-hand bar, **≡ Filters** then the **cube button** of the 🧊 3D view:

| Group | Icon | What it's for |
|---|---|---|
| **Favorites** | ⭐ | Your favorited points, one click away |
| **Help / Documentation / Legend** | 📚 | Help, documentation, icon legend |
| **Settings** | ⚙️ | Map settings: scale, North, georeferencing, tracker, display… *(direct click)* |
| **Search** | 🔍 | Find a point, a path, a zone or a structure *(direct click)* |
| **Load / Import** | ⬇️ | Import a session or a GPX (opens the file picker directly) |
| **Export** | ⬆️ | A launcher: image (PNG / JPEG, PDF, GeoTIFF), session, map update, external export (KMZ / GPX / GeoJSON) |
| **Data editor** | 📊 | Opens the data tools window: open and edit (current map, ZIP, JSON), check and clean up, draw from the image, transform |
| **History** | ⏪ | Undo (`Ctrl+Z`) / Redo (`Ctrl+Y`) |
| **Tracker** | 🧭 | **Full-screen menu** of tiles: tracking, realignment, My position, compass, route, guidance, emergencies |
| **Measurement** | 📐 | Measure a distance or an area, **compute the total length of paths** and the **⛏️ mined volume** of a sector, clear |
| **Point editing** | ✏️ | Add your own points *(direct click — ON/OFF switch)* |
| **Floor and relief** | ⬛ | Raise or lower the floor of a gallery (backfill, unworked mass, hollow, hole opening onto the level below), junction zone |
| **Paths** | 🛣️ | Draw main and secondary galleries, paths, junctions |
| **Zones** | ⬛ | Draw filled-to-roof, collapse, water or inaccessible zones |
| **Structures** | 🏛️ | Pillars, walls and working faces |

**How it works:**

- **Only one group open at a time**; touching outside closes it.
- **While a mode is on** (measurement, adding points, path, zone, realignment), the group stays open and its icon shows the current mode. Only one mode is active at a time.
- **Opening a window on top** (Settings, Filters, Documentation…) cancels the current mode. The tracker, however, keeps running, and the form of a point you have just placed does not cancel editing.
- The Paths, Zones and Structures panels open in the centre of the screen.
- The **≡** button at the top of each bar folds it away without stopping active modes; in landscape on mobile, the bar scrolls if it overflows.

#### 📊 Session details

A click on the top counters opens the map's **dashboard**:

- at the top, **✅ Saved N s ago** (in red if saving fails);
- the totals (and the per-level breakdown on a multi-level map), then all your points, paths, zones, structures and photos;
- the other measurements: 📐 measurement, 🗺️ route and its stops, 🧭 tracking;
- **📔 Current outing**: 🏁 Close, 🧭 Refine the trail, open the logbook. If no outing is running, the **📔 Start an outing** button opens one on this map — even when “Keep a logbook of my outings” is unticked in ⚙️ Configuration (it is then the only way to record one). One outing at a time;
- **⭐ Favorites**: export this map's or all of them, import;
- **📦 Recent backups** of this map: ↻ Restore, 📆 Snapshot now, 🗑️ Clear all — every deletion asks for confirmation. Copies from **another version of this map** (re-imported or renamed) also show up, marked 📂, and are restored into the open map;
- **💾 Session memory**: your sessions live in the space the browser grants the app on your device — a share of its free space, shared with your maps, photos and backups (no more 5 MB cap since 10/10/2026; your existing sessions were moved there automatically). The gauge shows how full it is and which maps have the heaviest sessions; at 80 % the app warns you when you open a map. To free some room: export your session (**⬆️ Export → 💾 Full export**), then clear the session or photos of an old map, or remove a map you no longer need. If the browser refuses this storage (some private browsing modes), your sessions stay in the old storage capped at ~5 MB, and the gauge shows it;
- **🗑️ Clear the session**: the same clearing as the “Previous session restored” window (see 🧹 Erase and correct), at any time. On a read-only ☁️ map, the button says “Nothing to clear: this map comes from the server”;
- the **📊 Global stats** button (copyable report, CSV, PDF, and **Trip report**: you choose the period, what goes in and a note, then PDF, JSON or text to paste).

### 🗺️ Reading the map

- **Pinch** to zoom, **drag** to move around (or use the **+** / **−** buttons at the top left).
- **Twisting two fingers** turns the map (Shift + wheel on a computer); the **north** button, at the bottom left (above the compass when it is open), straightens it. A drawing tool, measurement or realignment straighten it; 🔃 Oriented map takes over while tracking. To prevent it: ⚙️ home screen Configuration › Map › **Lock map rotation**.
- **Tapping an icon** opens the point's popup; **double-tapping** zooms onto it (like the popup's “Go” button).
- Icons shrink as you zoom out to stay at the map's scale, on the plan as well as on the OSM maps (Map view and the home screen map). To keep a fixed size: home ⚙️ Configuration → Map → “📐 Scale icon size with zoom”.

#### 🌐 GPS coordinates in popups

If your map is **georeferenced**, the popup of every point (yours and the map's) shows its coordinates, for example `🌐 48.85660° N, 2.35220° E`, to about 1 m. The **📋** button copies them in `lat, lng` format, ready to paste into a maps app or a text message — handy to pass on the location of a shaft you have just added. The **Add a point** window already shows them, with the same button, before you even save. Paths, zones and structures have no single coordinate, so no GPS line. Map not georeferenced: no line.

A point that has a **precise point** (🎯, see below) gives the position of that precise point, not of its icon: the line then reads **Precise point** (a crawlway: the middle of its path). Same line, same button in the popup of a point on the **Map view** and on the home screen map.

#### 📍 Surveyed reference points

Standing above a shaft with your phone? Open its popup and tap **Record my position** (on any point, without switching to editing). **Device GPS**: the accuracy is shown live; the point is saved by itself as soon as the GPS is steady (three readings in a row within ±10 m or better, at the same spot). Under cover or between buildings, **Keep anyway** takes the best reading received. **Type it in**: paste coordinates in decimal (`lat, lon`) or in degrees, minutes, seconds (with N, S, E, W), and their accuracy in metres if you know it. The point and the map **do not move**: the position still comes from the map's calibration. The record is stored apart, in the map's list of **surveyed reference points**. **A point has only one reference point**: recording another one (or linking one to it) asks whether it replaces the old one, with the date and accuracy of both; if you say no, nothing changes. If the recorded position is more than 500 m from the georeferenced map, the app warns you before saving (“Don't save” is the default, “Save anyway” is still possible); a map that is not georeferenced has no such check. If the map is georeferenced, the point's popup then tells you when the calibration strays from your reading by more than its accuracy + 10 m, for example “Surveyed point 23 m away from the map position”; below that, nothing is shown. Manage the list in ⚙️ Settings › Georeferencing › **Surveyed reference points**: view it, remove a point, **Export (JSON)**, **Import a file** (merged with the list: the latest version of each point wins, and if there are several for the same point, the latest one stays) and **Empty** (with confirmation). “Clear the session” does not empty it. Deleting a point **keeps its reference point** (the deletion message says so): the list puts it first, under “reference points without a point” (“Point deleted”, or “Point not found” if it is not on this map), with **Link to a point** (the window steps aside, tap the right point on the map) or Remove; undoing the deletion links it again. A point that is only hidden (filter, level) is not listed there. The Generator packs it into the map (Georeferencing section, advanced mode: count, Import, Empty), and **🔄 Update the map** adds the points recorded on this device automatically (on their own, they are enough to start the update). Read-only, the list can only be viewed and exported. On an installation linked to a server, the list of a shared map is shared too: a point recorded, imported or removed reaches the members who see the map. A map without any opens as before.

#### 🔄 Switching maps

The **map name** at the top opens **🗂️ Switch map**: the current map, the recent maps, and **📚 View all my maps** to go back to the home screen. When you switch, your session is **saved automatically**. To close without doing anything: ✕, click outside or **Esc**.

### ≡ Filters

The **≡** button at the top right of the map opens **≡ Display filters**. Every checkbox acts on the map straight away:

| Section | What it filters |
|---|---|
| 🖼️ **Image layers** | The map image and its additional layers; under the **Show the base plan** box and under each layer, an **Opacity** slider (10 to 100%) to see the other level through it (for instance, fade the plan to line up level −1 on it), kept for this map on this device and used by the image export (no effect on detection or the 3D view) |
| 📊 **Data layers** | The layers shipped with the map, and **Plan annotations** (everything drawn on the map: your additions and, on a shared installation, your team's; unticking it hides them without deleting anything) |
| 🏗️ **M-LVL levels** | Multi-level maps: active level (for drawing) and visible levels — kept in sync with the Levels window |
| 🏷️ **Point tags** | The tags actually present on the map, with their count |
| 🛣️ ⬛ 🏛️ **Types** | Path, zone and structure types, including your own |

- Each section folds away, and has its **👁️ All** / **🚫 None** buttons.
- **🔄 Show all** sets everything back to visible: tags, types, layers and levels.
- The same filters apply in the **🧊 3D view**: its ≡ button opens this panel.
- At the bottom, **Active filters: …** reminds you what is filtered; the ≡ button also signals when items are hidden.
- Filters are **remembered per map**: you find them again when you come back to this map, and a message tells you so.
- What you are drawing stays visible, even if you untick its type.

*Example: to see only two kinds of shafts, 🏷️ Point tags → 🚫 None, then tick the two tags you want again.*

> 🔄 **Correcting a data layer** — a layer shipped with the map can be hidden but not edited. The **🔄 Edit** button on its row copies it into your session, where all your tools apply (for instance 🔄 Convert this object); the original hides itself (“being edited — show anyway” lets you compare). Before acting, the app tells you how much space the copy will take and how much your sessions already use. **↩️ Restore** drops your changes; **💾 Export** produces the corrected file of **that layer only**, to hand back to the map via 🏗️ Generator → “Edit a plan”, “Choose” button on the layer's row: it replaces the old content. What you drew yourself is not part of it (the app tells you how many objects are left out of the file), unless you attach it: **➕ Add drawn objects**, on the layer's row, lists your drawings on the map by family (nothing ticked in advance, “Tick all”, “Created by” filter on a connected installation); the chosen objects then go into the layer's file, and ⏪ undoes it. An added object belongs to the layer: restoring the layer removes it too, and the restore window says how many. Clearing the session restores the layers opened for editing; re-importing your session on this map puts them back in edit mode. On a connected installation, “Clear the session” lets you choose: **clear on this device only** (layers opened for editing by the team come back from the server, still being edited) or **also give the layers back to the team** (they return to their original for everyone, and edits the others have not exported on these copies are lost). On a connected installation, a layer opened for editing by another account also shows as such on your side, and restoring it restores it on every device (a copy changed since then stays, flagged as a duplicate).
>
> 🔄 **Updating the map** — to put your work into the map itself: **⬆️ Export → 🔄 Update the map**, or the button at the top of the layers in **≡ Filters**. **1.** Layers being edited are ticked: each one replaces its file. **2.** Your hand-drawn objects are grouped by tag (points, by their first tag) or by type (routes, zones, structures); for each group, choose a map layer, a **new layer** (you name it) or “Leave in the session”. **3.** The Generator opens in Edit mode, already filled with the map's current ZIP, those layers and your photos: check it, then generate (if the map's ZIP is not on the device, it asks you to drop it). With **V2 tiling**, the app warns you, then **closes the map during generation** to free memory (your session is saved): **🔄 Replace** or **☁️ Publish** reopen it in its new version, otherwise you find it again on the home screen (**Resume**). If you don't change the map's image, its tiles are **reused as they are**: generation takes a few seconds, even for a very large map, and the image loses nothing from one version to the next. If you replace it and the device cannot open it in full (not enough memory), generation is **refused with a message**: generate this map on a computer instead. **4.** Imported map: **⬇️ Download** or **🔄 Replace the map in the app** (same map: your session, calibration and photos stay attached). Map from a linked installation: **☁️ Publish the new version** if your right allows it, otherwise you download the ZIP for the person who manages the map. Site map: download, to pass on to its administrator. After a replacement or a publication, the app offers to **hand the layers back** (to the whole team on a linked installation) and to **remove the objects you put in from your session** — otherwise they show twice; an object changed after generation stays in your session, and the app says so. Same rule if you reopen by hand in the Generator (Edit mode) the ZIP of a map from a linked installation, for example the one from its ℹ️ card: the app recognises it and offers **☁️ Publish the new version** of that map (or explains who publishes); **Publish as a new map** makes a separate copy, only if you choose it. Edited ZIP, or a name shared by several maps: the app asks **Update which map?** among the maps you manage (or “None: publish as a new map”); if several maps have that name, none is preselected: choose the right one (folder, version and opening date tell them apart).

### 🗺️ Legend

**📚 Help / Documentation / Legend → Legend** shows every icon the app recognizes (even those your map doesn't use), as well as paths and zones, sorted by category.

#### 🎨 Customizing the legend

In the Legend, **✏️ Edit**. For each path, zone or structure type:

- **Rename**: your label (“Main” → “Grand gallery”) shows everywhere — legend, popups, statistics, filters.
- **🎨 Colour**: one square per row; two for zones, pillars and walls (fill and border). The colour applies at once everywhere: map, image, PDF and KMZ exports, statistics, Map view. **↺** restores the original colours. With no border chosen, a zone takes a darker shade of its fill; a recoloured *Inaccessible* zone loses its hatching.
- **👁️ Hide** removes the entry from the legend box only. To hide objects on the map, use **≡ Filters**.
- **➕ Add an entry** creates your own type (path, zone, structure, icon) with its colour, drawable right away. Shortcut: the **New type…** row of the Paths, Zones and Structures menus, which selects the new type.
- **🗑️ Delete** one of your types: if objects still use it, the app tells you how many before confirming.
- **Change the icon** of one of your icons: the image button on its row opens the device's gallery or files. The image, reduced to 64 px, replaces the icon at once on the map and travels with your session, your exports and “Update the map”. An unreadable image is refused with a message. Built-in types keep their icons.
- **Make editable**: an older map may carry tags with a short name (“shaft_north”), listed at the bottom of the icons. This button turns one into an icon of your own, with the same tag, named “Shaft north”: you can rename it and change its image; points keep their tag.

Everything is saved **per map**, and travels with your exports (session, data layer, Advanced ZIP). If objects use a type missing from the legend, a banner at the top of the Legend counts them: they show in a fallback colour until you recreate or re-import the entry.

---

## 🔍 Unified search

The **🔍** button in the side bar, or **Ctrl+K** (`Cmd+K` on Mac), opens **🔍 Unified search**. Ctrl+K again closes it.

### ⚙️ How it works

1. Type your search: results appear as you type, **grouped by category** — 📍 Points · 🛣️ Paths · ⬛ Zones · 🏛️ Structures.
2. Pick one with **↑** / **↓** then **Enter**, or tap a result.
3. The map centres on it: a circle around a point, a highlight lasting a few seconds for a path, a zone or a structure, and its popup opens.

**What is searched**: for a point, its name, identifier, tags, description and state; for a path, a zone or a structure, its name, type and level. The search covers your additions **and** the layers shipped with the map. It ignores accents and capitals (“aeration” finds “Aération”).

**Filters below the field** (reset each time you open it):

- **Category** — Points, Paths, Zones, Structures, with their count;
- **Layers** and **Tags** — for points only.

Several choices on the same row add up (one **or** the other); across rows, they combine (one **and** the other). **✕ Clear filters** removes them.

### 🌐 Pasting GPS coordinates

On a **georeferenced** map, paste coordinates in the format `48.856600, 2.352200` (copied from a maps app):

- a point exists close by → **🎯 Go to point**;
- otherwise → **➕ Create a point here**, which opens the form of a new point at that spot.

If the position falls outside the map, or the map is not georeferenced, a message says so (with a shortcut to ⚙️ Settings → 🌐 Georeferencing).

### 🔎 Multi-map search

To search for a point in **all your maps** without opening them:

- **from the home screen**: the 🔎 search bar at the top of the screen. Results (maps and points) appear from 2 characters; **Enter** or 🔎 opens the full search;
- **from the map**: in the search, the **Search across all plans** button, which keeps what you typed.

The app reads the points of each map on the spot, showing its progress. Each result carries the **name of its map**. A click opens the right map, on the right level, centred on the point (after confirmation if a map is already open); the **↩️ Back** button takes you back to where you were.

---

## 📍 Position tracker

The tracker estimates your position **without GPS**, using the phone's motion sensors (steps and direction). All its buttons are in the **🧭 Tracker** group.

### 🧭 Tracker menu

The **🧭 Tracker** button (or the 🧭 light in the bottom bar) opens a **full-screen modal of large tiles**, in three sections. Each tile closes the modal as it acts.

| Section | Tiles |
|---|---|
| **Tracking** | ▶️ / ⏹️ Start / stop · 📍 Realignment mode · 🎯 My position (re-centres the map on you) · 🔓 Suspend trace lock: the position may leave the galleries for 30 seconds, 1 minute, 10 minutes or until reactivation (open padlock in the bottom bar) |
| **Tools** | 🧭 Compass · 🗺️ Compute a route · 🪧 Itinerary guidance · 🔃 Oriented map · ▶️ Fly through the route (greyed out without a calculated route) · ⚙️ Settings (the tracker settings, further down) |
| **Emergency** (red background) | ⛑️ I'm lost · 🔆 XL display · 🚑 Rescue mode — see 🆘 In an emergency underground |

Smart navigation (trace lock), oriented map, route across multiple plans, replay and heatmap are options turned off by default → 🔭 Going further.

### ▶️ Starting tracking

1. Tap **▶️**. The very first time on the device, the app offers **getting started with the tracker** (below): **Follow the guide** or **Start right away**. After that, the first time after each reload of the app, a window reminds you that the tracker is **experimental** (it drifts) and offers **📱 Keep screen on**, ticked by default: a screen that goes to sleep means lost steps. Confirm with **Got it — Start**.
2. On a phone, allow access to the motion sensors.
3. Your icon (a blue cone) appears at the starting point and points in your walking direction (North when tracking is stopped); a trail records your path.
4. **⏹️** stops tracking.

> ⚠️ Drift builds up: **realign yourself about every 50 m** on a landmark of the map. Metal reinforcements distort the phone's compass — keep a real compass.

The voice command “démarre le tracker” (French only) follows the same path: the guide the first time, then the warning window until you have confirmed it since the app was reloaded.

### 🎓 Getting started with the tracker

Four short steps, in a panel placed at the bottom left of the map (the map stays usable):

1. **Before you go**: the reminder that the tracker is experimental, **Keep screen on**, then **Allow the sensors** (the phone may ask for your consent).
2. **The compass**: the heading shown should be the way you are facing; if not, calibrate it (**I'm facing North**, or the rose turned by hand, as in the enlarged compass).
3. **I am here**: tap the map where you are. **Choose a point** lets you open the card of a nearby point and tap **I am here**.
4. **Your steps**: step length, sensitivity and pace, the same settings as the Tracker settings (for all your plans). **Calibrate sensitivity (20 steps)** is offered, never imposed.

Each step has **Skip** and **Back**; the last button, **Start tracking**, starts tracking (without the warning again if you did step 1). The cross closes the panel without starting. Your choice (follow the guide or start right away) is remembered on the device: the offer does not come back. To run it again: **Tracker settings → Run the guide again**, or **❓ Help → Getting started with the tracker**.

### 📍 Realigning your position

As soon as you recognize a landmark:

1. Tap **📍** (the button lights up);
2. tap the spot on the map where you are.

The icon moves there, the trail restarts from there and the mode closes by itself. Another way: the **📍 I am here** button in a point's popup. On a multi-level plan, it puts you on the **point's level**, even if you are looking at another level (for a ladder or a shaft between levels: the level shown if it serves it). If the point is beside the gallery, the tracking icon goes into the gallery of its level, the same one as in the 3D view (all trace types, within 10 m), not into the rock: into the one whose wall is nearest, never across the rock; already inside a gallery, it stays where you put it. The point itself does not move. If its level has no trace at all, it goes to the nearest passable spot of the plan (within 10 m). A spot you tap on the map (reset mode, “Where are you?”) is taken as is: the icon goes exactly there, you are the one who knows where you are.

**Multi-level plan**: if a gallery, zone or structure from **another level** runs within **10 m** of the spot you tapped (or a passage between levels such as a ladder or a shaft), the app asks **Which level are you on?**: one choice per level found, with its depth when it is filled in, the level shown ticked by default. Tracking moves to the chosen level and the map shows it. **Cancel** realigns nothing: tap the map again. Nothing from another level nearby → no question, the level shown is kept. The same question comes when the app asks **Where are you?** (emergency exit, "Go there", guidance). Once your position is known, "Go there", the emergency exit and "Recompute from here" start from the **tracking level**, not the one you are looking at; "🧭 Plot the route" towards an exit on another level does take you there.

### 🧭 Compass

The **🧭** tile shows a compass rose at the top left of the map, even with the tracker stopped. Its **N** always points North, whatever the phone's orientation. Tap it to enlarge it (direction in big letters and exact angle); ✕ closes it.

**To check the sensors**, hold the phone flat, its top pointing where you walk:

| You walk towards… | The rose's N is… |
|---|---|
| North | at the top |
| East | on the left |
| South | at the bottom |
| West | on the right |

If it doesn't match, the magnetic field is disturbed (scrap metal, reinforcements): realign as soon as possible and don't trust the trail too much.

**North wrong on your device, even far from any metal?** In the enlarged compass, **Compass calibration** corrects the error, for this device only. You need to know where North is from another compass (another phone, a needle compass):

- **I'm facing North**: face the North given by the other compass, the top of the device in front of you, then tap the button. The rose then shows North.
- Or turn the rose by hand: **−90°**, **−5°** and **−1°** to the left, **+1°**, **+5°** and **+90°** to the right, until its N is right (**±1°** to finish to the degree).
- **Each screen orientation has its own calibration** (portrait, landscape and their upside-down versions): turn the device and do it again for the others. One line gives the current orientation, another the ones already calibrated.
- The calibration applies to everything that reads the heading: the compass, the tracker icon, Oriented map, the 3D view and guidance. **Reset** (after confirmation) erases every orientation. The same calibration is in the tracker settings, **Compass** section.
- Device without a compass, or sensors denied: the calibration says so and saves nothing. **Enable sensors** asks for access if it has not been asked yet; a refusal is lifted in the browser settings.

### 🧊 3D view

The map **in relief around your position**, as if you were there, lit by a headlamp.
Your level and those just above and below, 40 m around you by default (🔭 Range setting).

#### ▶️ Opening and closing

- **Open**: the **cube button** in the right-hand bar, just below **≡ Filters**.
- An indicator waits while it opens (longer the first time). It then stays available offline.
- **Greyed button**: no map open, or a map without a scale (⚙️ Settings → Map). Touching it says why.
- A browser that cannot display 3D says so when you open it.
- **At the top**, a single row: **✕**, **≡** right next to it, **🚨**, **❓** (help for the 3D view) and **⚙️**. App messages appear below this row.
- **The tracker does not move** while you move in 3D, nor does the level shown on the map.
- **Close**: ✕ (top right) or Esc. Esc first closes an open setting, card or window.
- When you close it, if tracking is on and you moved or changed level, **📍 Am I here?** offers to realign it where you stopped, level included. **Yes** also keeps the route as the 3D view left it. **No** leaves the tracker as it was and puts back the route you had before opening the 3D view, exactly as it was (if there was none, the route drawn in 3D is removed). Without the question (tracking off), the route from the 3D view is kept. This realignment is a jump: it does not turn your session into a field outing in 📔 My logbook.
- **On leaving**, the map goes where you were in 3D: centred on your position, on the 3D level, whatever your answer.

#### 🕹️ Moving

**On a phone**

- **🕹️ Joystick**: put your thumb on the left half of the screen and it appears under it.
- Slide up to move forward, down to move back, sideways to sidestep.
- Further, you go faster. Held at the edge for more than half a second, you **run**.
- Dragging on the right half turns and looks up.
- Prefer the pad: ⚙️ Settings › Display › **🕹️ Classic pad in the 3D view** (for this device).

**On a computer**

- Hold the ▲ ▼ ↶ ↷ ◀ ▶ pad, arrow keys or WASD, or drag on the scene.
- **Faster**: hold Shift, or keep ▲ pressed for more than half a second.

**What stops you**

- With the width of a body, you bump into pillars, walls and faces (custom ones included) in Structures mode, into the walls in Tunnels mode, into both in Mixed mode (in a chamber, only structures).
- In all three renderings, a **Filled to roof** zone or a **collapse** stops you too, except along a line that crosses it: there, the tunnel is dug through it and you pass. An **⛔ inaccessible** zone always stops you, even on a line.
- If you start inside one of them, you are brought back to its edge and can move on.
- A **raised floor** does not stop you by itself: you climb onto it up its slope. The view stoops when less than 1.8 m is left under the ceiling, you crawl under 1 m, and you stop where less than 0.5 m is left (you can always turn back).
- This is 3D only: the map, the route, the guidance and the tracker ignore them (the route already avoids ⛔ zones).

#### 🧭 Follow or 🕹️ Free

- **🧭 Follow** (chosen on opening when the tracker runs): the view follows your position and **turns with your phone**, like 🔃 Oriented map.
- Moving the joystick or touching a move button switches to **🕹️ Free**. Dragging on the scene only tilts your gaze up / down.
- ⚙️ › View › **Move** switches between the two. A 🧭 / 🕹️ badge at the top left always shows it.
- Tracker stopped: 🧭 is greyed and says why.
- When you stand still, the view does not redraw (battery), even if the compass shakes a little.

#### ⚙️ Settings

**⚙️** opens the view's settings, in four parts: **View**, **Graphics**, **Markers** and **Levels** (the last one only if your map has several levels or water).

- **On a phone**: a panel at the bottom of the screen (on the right if you hold the phone sideways), with one tab per part. The gallery stays visible above it: you see the effect of each setting at once.
- **On a tablet or computer**: a tile under ⚙️, the four parts one below the other.
- **ⓘ** writes what each setting does below it; touch it again to hide these explanations.
- They close with ⚙️, the cross, Esc or a touch on the view.

**View**

- **Move**: 🕹️ Free or 🧭 Follow, see above.
- **Look**: **In the gallery**, at eye level, or **From above, edit** — this is the **✏️ Edit** view (or the V key): you see yourself from above, and it handles like a map.
- ✏️ **Zoom** (from 6 to 150 m back): pinch with two fingers, mouse wheel, the = / - keys or the **+ / −** buttons at the bottom right (home **Zoom buttons** box, off by default). Zooming out, the floor (and the 🗺️ plan on the floor, if on) spreads with the view; pillars, walls and points stay drawn up to 100 m around the centre of the view, to spare the phone.
- ✏️ **Tilt** (from almost vertical to low): slide two fingers together up or down, **Shift + wheel**, PageUp / PageDown or, with the same box, the small ▲ ▼ buttons next to + / −. The ⌖ always stays.
- ✏️ Edit view, its zoom and its tilt are kept for this plan on this device: you find them again when you reopen the 3D view, even after reloading the app (on your place, with no tool chosen). A game that forbids Edit view opens at eye level without erasing this choice.
- ✏️ **Free camera**: drag one finger (or the mouse) to move the view, like a map; your place, your tracker and your figure do not move. Two fingers turning turn the view (on a computer: right-click or Ctrl + drag, ↶ ↷). **⌖** (bottom right) brings you back to your place; so do walking (joystick, pad, arrows) and going back to eye level. In Edit view, the joystick only takes the bottom left corner.
- ✏️ **Fly-over**: in Edit view, nothing blocks your place (pillars, walls, closed adits). Back at eye level, if you are inside an obstacle, you are moved out of it.
- ✏️ **Level** (multi-level plan): ▲ / ▼ on the left change the level shown by the 3D view, without taking a staircase; the map and the tracker keep theirs.
- ✏️ Point panels stay readable even zoomed out; from very far, they keep only their icon (as on the map), a single one where icons overlap (danger and favourites first), and the name comes back as you get closer. Tapping an icon opens the card, at normal size.
- **Rendering**: Mixed, Structures or Tunnels (see below). Kept for this map; default: the one chosen by the map's author in the Generator, otherwise Mixed.
- **⛏️ Height** of the galleries: the button shows the current height and opens **−** / **+**, from 1.5 to 20 m (0.1 m steps up to 5 m, then 0.5 m). On a map with several levels, each level has its own height: the button opens the **Levels: depth and height** window (the same as in ⚙️ Settings), above the view; when it closes, the scene takes the new values.
- ⛏️ It is the height **of the level shown**, the one in ⚙️ Settings › Map › 📉 Levels, which ⛏️ Mined volume also offers. On a single-level map, changing it here or in ⛏️ Mined volume changes the others; on a map with several levels, it can only be changed in ⚙️ Settings. The scene is rebuilt in place, without moving you; when you move to another level (🪜, tracking), the view takes that level's height.
- **Capture**: saves what you see as a PNG image (without the buttons), to share it or put it in a report; named `myktamap-vue3d-YYYYMMDD-HHMMSS.png`. On iPhone and iPad the share sheet opens (Save to Files, Mail, Messages…); elsewhere the file is downloaded.
- **Add-ons** (at the bottom, next to **Capture**, shown when at least one is switched on): starts a game built on the 3D view, such as **Cavale**, a free-roaming game on foot or by car through your galleries (passers-by, police, cars). Before the game, the “Blood” box shows or hides the blood. At the wheel, on a touch screen, keep your finger on the **Accelerate** button (on the right) and steer with the joystick (pull down to brake). It needs a plan with structures and at least 10 reachable POIs. One switch per add-on in ⚙️ Settings › Add-ons.

**Graphics**

- **Textures** (drop-down menu, kept on this device): five steps, each containing the one before. The change is immediate and you stay where you are; under the menu, a line says what the chosen step does.
  - **Legend colours**: no textures.
  - **Low** (default on a phone or tablet): stone, rock, concrete block, earth and rubble at their real size (see below).
  - **Medium** (default on a computer): finer textures and a detail grain when you look up close. Heavier for a phone (longer opening, more memory).
  - **High**: also adds soft shadows at the foot and top of the walls, slightly uneven rock on pillars and working faces, drawn like hand-quarried limestone (beds that run on from one pillar to the next, tool marks, a few cracks and flints), walls built stone by stone (recessed joints, set-back stones, chipped edges), **rusted metal and worn wood** (ladders, grilles, guard rails, handrails, quarry doors), **rubble at the foot of the walls** (small stones, never in the middle of the way), collapses in large jumbled blocks, backfill in packed earth with half-buried stones, floor worn and smoothed along the routes, slightly bulging ceiling with a few rare cracks, no repeating pattern, rare **calcite flows** and damp streaks on the rock, a more realistic lamp (brighter centre, soft edge, bounced light). **Water** keeps its colour, its edge blends into the floor, the bottom of a puddle shows while that of deep water fades away; **wet stone**, slightly darker, lines the water. It works in all three renderings (in Tunnels there are no pillars or working faces: only the galleries carry it). It is drawing only: measurements, the route and what stops your steps stay those of the map. It is heavy: if the view stutters, go down one step.
  - **Ultra** (never chosen for you): High, with the lamp held in your hand, a little to the right of and below your eyes: pillars, walls and stones cast their **shadow** on the floor and walls. Just below, **Lamp position**: **In hand** (default) or **Headlamp**, on your forehead, with fainter shadows because they are almost hidden behind the objects; the choice is kept on this device. In still water, the rock is softly **reflected**, mostly when you look along the surface. It is the heaviest step, for powerful devices.
- **🔭 Range**: a slider from 15 to 100 m (40 m by default) sets how far you see. The black fog, the lamp and the scenery follow. Further is heavier for the phone. Kept on this device.
- **💡 Lamp**: a slider from 20 to 230% (100% by default) sets the headlamp's strength; the stronger, the farther it reaches. Kept on this device.
- **🔦 Beam**: a slider from 40 to 160° (71° by default) sets the beam width; the wider, the more its edge fades into the dark. Kept on this device.
- **☀️ Daylight**: a low sun, always from the same side (the north-west of the map, or its top-left corner if north is not calibrated): faces turned towards it are bright, the others darker, so the relief of pillars and joints shows; a light pale haze fades the distance. Your lamp stays on at its setting (turn it down to 25% to make it discreet). Also works in ✏️ Edit (unticked: flat lighting for drawing). Kept on this device.
- **🛡️ Limit range (prevents memory crashes)**: checked by default (range up to 100 m, ✏️ Edit zoom-out up to 150 m). Uncheck it (a question warns you: on a large map, the phone may crash for lack of memory) to see **the whole map**: the 🔭 Range slider jumps straight to its new "Whole map" step, ✏️ Edit zooms out until the whole map shows, and the fog goes away. On a phone, the box is checked again each time the view opens; on a computer, it stays unchecked.

**Markers**

- **Compass**: the tile shows or hides it, for this device. At the bottom left, its **N** shows true north, from the map's north calibration, and turns with your view. Map without a calibrated north: it shows the top of the map and says so.
- **🗺️ Mini-map** (on by default): a small round map at the top right, **north up**, centred on you, with an arrow that follows where you look. It shows your level with the same filters as the map (zones that block, pillars and walls, routes, all the points shown, dangers, exits, passages to another level), your route and the next instruction (with, in magenta dots, the other route being compared or kept on screen, where it differs), and, as a faint outline, the levels just above and below. **Tap it** to enlarge it (tap again to close it); **pinch it** (or use the wheel) to see closer or further. Hidden in ✏️ Editing. During a game, the game panel moves to the left, under its gauges, to make room for it. Kept on this device.
- **🪧 Guidance**: the same switch as the 🪧 Guidance tile of the Tracker menu, on the map as in 3D (turning one off turns the other off). When off — here, in the Tracker menu or with the banner's ✕ —, the 3D view shows neither the instruction banner nor the chevrons on the ground; the route, its stops and 🏁 stay drawn. An emergency exit and the route fly-through are always shown.
- **Floor lines** (on by default): the routes drawn on the floor, the gallery edging and the intersection rings. When off, the floor stays bare in all three renderings; your route stays drawn, and the map, its filters and the mini-map do not change. Kept on this device.
- **🗂️ Cards**: ticked, touching a pillar, wall, zone or path opens its card; unticked, nothing opens (the view moves as usual, a long press still adjusts). A point always opens its own. Unticked by default on a phone, ticked on a PC; remembered on this device.
- **📍 Points up to**: a slider from 5 to 100 m (15 m by default) sets how far the point signs are shown as you walk; they fade out near the limit. At the very end, “Range” shows them as far as you can see. **Dangers**, **exits**, your teammates, markers and the route's destination always show over the whole range; during an emergency or in Rescue Mode, so do all points. No effect in ✏️ Edit. Kept on this device.

**Levels**

- **🏗️ Levels** (multi-level map): **Neighbours**, the default, also shows the levels just above and just below yours, at their real depth (📉 Levels); **All** shows every level (heavier for the phone); **Mine**, your level only. You see them through a shaft, at the end of a sloping gallery, or in ✏️ Edit, without their signs. Their own shafts and sloping galleries show too, cut halfway towards a level you do not show. You always walk on your own level and only change level through a way, a sloping gallery or ▲ ▼. Two levels that interlock (negative gap, 📉 Levels) share their volume: where either has a gallery, it is open, with no wall between them; a pillar, wall or face of the other level that rises into your height blocks you, even when it is not shown. A gallery of the upper level always has a floor, even above yours: you only go from one to the other through a lowered floor set to “All the way down”, a junction zone or a passage (▲ ▼). That floor has a thickness (in Mixed mode, also outside your galleries): 50 cm, or the floor thickness set for that level (📉 Levels), leaving at least 70 cm above your floor (less room: no upper floor above your galleries); depending on the room left, you go under it standing, stooping or crawling, as under a raised floor. In Structures mode, that floor covers the area of the upper level's image layers (the whole map if it has none): your level is closed at that height there until you add an opening. On a phone, back to Neighbours each time the view opens; on a computer, your choice stays. **🌫️ See-through levels** (on by default, a setting of this device): in ✏️ Edit, the levels below are darker than yours and the ones above see-through (you see where their galleries run, they do not hide yours or get in the way of your taps); your floor turns see-through (Textures set to "Legend colours": black where there is nothing below) or veiled (🧱 on, a level below shown) so you see underneath; it stays solid on the deepest level, in Mine with textures on, or with the 🗺️ map on the floor. You still draw and tap on your own floor. Off, the ones below keep their colours, the ones above are not shown (they would hide yours) and your floor stays solid. At eye level, the level just above and the one just below show through your ceiling and floor, where one of their galleries runs straight above or below: a veiled band shows where it runs, and you really see the gallery when you pass right under or over it. Your floor stays solid (you always walk on and tap your own); nothing towards a level that interlocks with yours. “Active only” (≡ Filters) hides all the other levels, in every case.
- **Ceiling over water** (map with water, kept for this map): **Always**, the ceiling comes down with the bottom of the water; **Flooded only**, it comes down only over a flooded zone; **Never**, it stays at its height everywhere.

- During a game, the game sets the range and the lamp (40 m and 100%, far more at the wheel in Cavale); points go back to 15 m, the beam to 71° and Daylight is off (settings greyed out), then your settings come back. Touching **🚨 Emergency exit** closes the game.

#### 🏛️ The three renderings

**🏛️🛣️ Mixed** (default)

- Pillars, walls and quarry faces raised wherever there are some.
- Traces as tunnels **only where there is no structure around** (connecting tunnels).
- A structure close to **one side only** (a pillar, a face running along the tunnel) opens that side only: the opposite wall stays, and a short wall section meets the structure at each end, with no gap.
- Between structures on **both sides** (a chamber), the trace loses its walls: the tunnel **opens up** when it enters the chamber, with no end wall and no bit of wall between two pillars.
- A structure across the trace opens it too.
- You bump into structures, and into tunnel walls where they are drawn. In a chamber, there are no walls left.
- Zones and points follow the tunnel rule in tunnels, the structure rule in chambers.

**🏛️ Structures**

- Pillars, walls and quarry faces raised to the level's gallery height (⚙️ Settings › Map › 📉 Levels, or ⛏️ Mined volume on a single-level map; otherwise 2 m).
- Filled-to-roof zones up to the ceiling, collapses in volume (60% of that height), dug along the lines that cross them; ⛔ inaccessible zones, raised and lowered floors at their height.
- **Water at its depth**: the surface stays at floor level, the bottom is dug below it according to the depth chosen in the zone's popup — Puddle 0.15 m, Knee to thigh 0.6 m, Deep 1.5 m (no depth: a puddle). You walk down a gently sloping bank (steeper in short water) and along the bottom; very short water is shallower than its depth setting. Above the water, the ceiling stays at its height. In deep water your head gradually goes under the surface: an underwater, bluish view, and the lamp reaches less far. **Flooded** water has its ceiling lowered below the surface (a sump, even when short), in wet stone; you can cross it in 3D, but the route never takes it. The **Ceiling over water** setting in the 3D view settings, kept for this plan on this device, changes this: **Always** (the ceiling comes down with the bottom of any water, you keep the height of the gallery), **Flooded only** (the default, as just described) or **Never** (no ceiling comes down: a Flooded water is filled up to the ceiling, you go through it underwater and see it as a wall of water from the bank). The Generator can set a plan's default. The surface ripples and reflects your lamp as long as water is on screen. Under a nearby level, the bottom stops before breaking through. In a **lowered floor**, the water sits at the bottom of the hollow: its surface at the hollow's floor, its bottom dug below; a slope of the lowered floor comes out of the water and makes its bank. Water that overflows the hollow is cut at its edge: the part inside sits at the bottom of the hollow, the part outside on the gallery floor, with the edge of the hollow between them. **Flooded** water that overflows the hollow is the exception: it stays a single sump, its surface at the gallery floor even inside the hollow, its ceiling comes down only once and the edge of the hollow is under water. On a sloping floor or a raised floor, water stays a sheet laid on the ground. **Slopes into water**: in the water zone's bubble, the folded line **Slopes (n)** and **Place a slope** work as for a lowered floor — tap the edge you walk in from, then where the slope reaches the bottom (**No end**: the usual bank length). With no slope placed, the gentle bank goes all around the water, as before. As soon as one slope is placed, only the slopes go down gently; all the other edges are **sheer**: in 3D you fall into the water there and get out hoisted, as over a straight edge of a lowered floor (or on foot by a slope). Chevrons pointing to the bottom show them on the map; the legend explains them. The route only takes the water's depth into account.
- Traces and route on the floor.
- Points as signs, always visible (a point surveyed inside a pillar shows against its face), smaller and paler further away, and faded out right next to you so they never block the view. The nearest point shows the first photo from its card above its sign ("1/3" if it has several); tap it to open the card and all its photos.

**🛣️ Tunnels**

- Traces become tunnels, without the structures: main 2.5 m wide, secondary 2 m, path 1.7 m, custom trace 2 m.
- Open crossroads, bends, closed dead ends, a floor stripe in the trace's colour.
- Walls of dressed stone (Textures set to "Legend colours": in the colour of their trace).
- Zones stop at the walls: where the tunnel crosses a Filled to roof zone or a collapse, its walls are made of fill or rubble and you pass; an ⛔ inaccessible zone hangs a red hatched curtain across it.
- Only points within 10 m of a trace (rooms included) are shown, against the wall.

**🧱 Textures**

- Tunnel walls: dressed stone (courses of blocks, irregular joints, relief under the lamp). The stone keeps its size whatever the tunnel height.
- Pillars and working faces: raw rock (the limestone mass left in place: bumps, shades, thin strata, cracks and tool marks, no joints); the 2nd mass is the same rock in a barely warmer shade; to tell it clearly from the 1st, set Textures to "Legend colours". A custom structure gets the rock. The hand-built pillar is in the same rock but laid in courses: 6 to 10 rows of stacked blocks, slightly offset, dark joints, each pillar different and the same every time you open it.
- Walls: concrete block, at its real size (a block is 50 cm long, whatever the wall). A wall drawn as a line is in dressed stone, in the same tone as the tunnel walls.
- Support arches: dressed stone in the same tone as the gallery walls, everywhere — voussoirs in smooth-dressed stone, piers in the same stone as the gallery walls, and rougher rubble masonry above the arch.
- **Filled to roof**: packed earth and limestone sand, mixed with angular limestone stones and blocks half buried.
- **Collapse** (sinkhole): rubble of large broken, cracked blocks, with little earth.
- **Raised floor**: you walk on packed ground a little darker than the tunnel floor (top and slopes); its straight edges show the cut of the backfill, in earth and stones. A lowered floor takes the stone of the floor.
- Filled to roof and collapse are at their real size and do not change shape. A custom zone keeps its colour.
- Textures set to "Legend colours": every structure and every zone takes back its legend colour, yours included; tunnel walls take the colour of their trace (at a crossroads, the widest trace's); floor and ceiling turn black (the 🗺️ plan on the ground stays visible on top).
- The wood, stone and backfill of accesses (below) follow this setting too.

#### ↕️ Ways through and accesses

Each way through or access has its volume, where it is.

**Ways between levels**: 🪜 changes level. A shaft does not stop you, except its rim (rung shaft, shaft without rungs); stairs can also be climbed and descended on foot.

- ![](../../icon/jes.png) **Stairs between levels**: a spiral staircase (20 cm steps around a solid newel, a metal handrail along the steps) in a 2 m round stairwell, in a recess on the side of the tunnel. Nothing of the stairwell sticks up above the level it reaches. If it arrives in the rock, a round recess is dug around it: open towards a tunnel 1 m away or less, a dead end beyond that. Where it arrives without a recess (a room, the end of a tunnel), a round rim surrounds the opening, open on the side where you step off the stairs, with a railing where it faces a room.
- ![](../../icon/jpe.png) **Rung shaft between levels**: a square stone shaft, with its ladder. On the level it goes down from, a low stone rim (40 cm) surrounds it and stops you, except on the ladder side, left open to climb down; where it faces a room, a metal railing runs along it, never against a wall. The same goes for the open rung shaft.
- ![](../../icon/jps.png) **Shaft without rungs between levels**: a rope shaft, against the wall. On the level it goes down from, a low stone rim (40 cm) closes it all around, with a railing where it faces a room; 🪜 "Go down" is still offered from the edge of the rim.
- ↕️ **Junction trace**: a sloping tunnel you walk through. The floor goes from one level's floor to the other's, from one end of the trace to the other (using the level depths if you entered them, otherwise one tunnel height and 2 m of rock per level). A ribbon in its colour runs along the middle of the floor.

Where and how a way through is drawn:

- It opens **in the floor** towards a level below, **in the ceiling** towards a level above, both for a way between three levels, with a golden frame on the floor. It goes from one level to the other at their **real depth** (📉 Levels): the stairs climb or go down to the other level's floor, the shaft crosses the rock between them. With no depths filled in, 2 m of rock separate two levels.
- Its sign has a border in the junction colour and the **↕** mark. It stays readable down to 1 m.
- It is drawn **in the tunnel** of each level, on its point's side, even when the point is placed beside it for the map's readability (tunnel within 10 m).
- A validated connection on that level gives the exact spot. Near a crossing, the nearest tunnel wins; a validated connection settles it.
- A **staircase** sits in a recess on the side of the tunnel (the side of its point), never in the middle; a validated connection sets where along the tunnel.
- You step into the staircase from the tunnel, through its landing. At the end of a dead end, it continues the tunnel.

**To the surface**: nothing stops you.

- ![](../../icon/peo.png) **Open rung shaft**: a shaft with rungs open in the ceiling, daylight at the very top. 🪜 if it serves several levels.
- ![](../../icon/eso.png) **Open service stairs**: a spiral staircase open in the ceiling, daylight at the very top. 🪜 if it serves several levels.
- ![](../../icon/pa.png) **Aeration shaft**: a small grated tube, in the ceiling only. You cannot take it.
- Daylight shows on the highest level the shaft or stairs serve. Lower down, it opens like a way between levels.

**Accesses without a way through**: none of them takes you to another level.

- ![](../../icon/esf.png) **Closed service stairs**: the volume of the open stairs, closed at the top by a dark slab.
- ![](../../icon/pef.png) **Closed rung shaft**: the volume of the open shaft, closed at the top by a dark slab.
- ![](../../icon/pb.png) **Blocked shaft**: a masonry slab flush with the ceiling.
- ![](../../icon/pc.png) **Filled shaft**: the mouth full of backfill, a scree cone on the floor, pushed against the wall on the point's side. **You bump into the cone, you walk past it**: it always leaves room for a body.
- ![](../../icon/psf.png) **Filled extraction shaft**: the same mouth full of backfill and the same cone; you walk past the cone.
- ![](../../icon/ps.png) **Extraction shaft**: a round masonry shaft, daylight at the top.
- ![](../../icon/pe.png) **Ground shaft / Basin**: a kerb and water, against the wall. You walk past it.
- ![](../../icon/cao.png) **Open quarry access**: a double door across the tunnel, leaves folded against the walls. In a tunnel wider than the door, dressed stone fills the sides up to the walls and pillars: you only get through the door.
- ![](../../icon/caf.png) **Closed quarry access**: the same door, leaves closed. **You bump into it**, and into the stone around it.
- Wood, stone and backfill follow the **Textures** setting (plain colours on "Legend colours").

**Other points with a shape**:

- ![](../../icon/chatiere.png) **Crawlway**: the tunnel narrows to a low passage in the rock, at floor level (about 0.6 m high and 0.9 m wide), with rock above and on the sides. Nothing stops you: the view goes down so you crawl through, then back up (in 🧭 Follow as in 🕹️ Free). It is 1.8 m long, unless its precise point has several points: it then follows their path, bends included, and you crawl all the way.
- ![](../../icon/plaque.png) **Plate/sign**: an inscription carved into a stone block, flat on the nearest wall, with the point's name in capitals; if the point's description starts with a date or an acronym (“1857”, “12/03/1890”, “IGC 1902”, “R. 45”), its first line is carved below, smaller. Each plate has its own wear, always the same for a given point. The plate widens for a long name, then goes onto two lines, never cutting it. The point has no sign above it: tap the plate to open its card. The name stays without the textures.
- ![](../../icon/epure.png) **Drawing/graffiti**: a light line drawn on the nearest wall, at eye level.
- ![](../../icon/portail.png) **Portal (inter-plan link)**: a door frame against the wall, **lit** when the point has a link to another plan, dark otherwise. The card of **any point linked** to another plan (portal or not) offers **🌀 Go to plan…**: the confirmation shows over the view; if you confirm, the view closes and the other plan opens. The card's link ➜ does the same.
- ![](../../icon/vehicule.png) **Vehicle**: a small hatchback (a city car about 3.2 m long: bonnet, windscreen and windows, headlights, wheels with rims; dusty when textures are on) in the tunnel, along it. **You bump into it**, as into a pillar.
- ![](../../icon/ossuaire.png) **Ossuary**: a wall of neatly stacked bones against the nearest gallery wall, at head height, with two rows of skulls. **You cannot walk through it**: you walk along it. In a chamber or in Structures rendering, it is set on the nearest pillar, wall or face, like the plaque.
- ![](../../icon/outil.png) **Quarryman's tool**: an old rusty crusher on four spoked wheels (hopper, crusher, electric motor), in the gallery, along it. **You bump into it**, as with the vehicle.
- ![](../../icon/fontis.png) **Fontis**: a black bell-shaped hole breaking through the ceiling, with a cone of rubble below, pushed against the wall on the point's side. **You bump into the cone and walk past it**: it always leaves room for a body.
- Ossuary, quarryman's tool and fontis keep the point's sign.
- Plate, datum and portal go on a tunnel wall. In a chamber or in Structures rendering, they go on the nearest pillar, wall or working face, if it is 3 m or less from the point; otherwise the point keeps its sign only. In Tunnels rendering, nothing changes.
- A point that has a **precise point** (🎯 in its popup) has its shape placed there: the plate on the wall nearest to the precise point, the vehicle or the entrance door at that spot. The sign of a point without a shape goes there too. Passages between levels keep their connections.

#### 🪜 Changing level

- Within **2 m** of a way between levels (stairs, shaft), named buttons ("▼ -1 · Crossroads shaft (ladder)") take you to the next level.
- A **staircase** can also be taken **on foot**: step onto its landing and walk around the newel, one step after another. On the way, you switch to the other level without a black screen (**"Level +1"** is shown); at the top or bottom, you leave through the landing. The newel, the walls of the stairwell, the rim and a step that is too high stop you. The map and the tracker keep their level.
- A **junction zone** (a room whose floor rises from one level to the other) is walked like the junction trace that crosses it: the floor follows the slope everywhere in the room, so do its pillars and walls, and those of both levels block you. You only leave it by a side where its floor is level with yours.
- A **junction trace** has no button: you step in and walk, the view follows the slope. Halfway, you move to the other level without a black screen (**"Level -1"** shows); at the end, you are in its tunnel. The other way round works the same. The route follows it ("walk down the slope to level -1").
- If it serves more than two, a small list opens.
- The point's card does the same: **▼ Go down** / **▲ Go up** to each of its levels, from wherever you are.
- You go down (or up) the way, the screen goes black for a moment, then you arrive through the ceiling (or floor) of the other level. **"Level -1"** shows for 2 seconds.
- You arrive at the validated connection of that level if there is one.
- If it falls beside the tunnel or inside an obstacle, you are brought back into the tunnel (6 m at most): facing the rest of your route if it goes there, otherwise facing along the tunnel, towards its longer side.
- You are never stuck: if no step is possible, a step that brings you closer to the tunnel always goes through.
- In follow mode, the level is the tracker's. When it changes, the view also goes black for a moment and shows the new level.

#### 📍 Points, Go there and guidance

- **Touching a point's sign** opens **its card**, the same as on the map (📍 I am here, 🧭 Go there, ➕ Route, favourite, photos), over the view. ✕ or Esc closes it.
- In **Edit** view, the popup of **your** points also offers **✏️ Edit** (the map's window, above the view), **📍 Move** (a banner "tap the new location": your next tap on the ground puts the icon there) and **🎯 Increase precision** (tap on the ground; crawlway: one tap per point, then ✓ Finish). ✕ or Escape gives up, ⏪ undoes. Deleting a point is done on the map. On a data layer or in read-only mode, these buttons do not appear.
- **Touching a structure, a zone or a trace** (pillar, wall, face, zone, tunnel) opens **its card**, the same as on the map: note, 🔄 Convert, level, 🗑️ Delete. On a data layer it is read-only.
- A point's sign comes first. Touching empty space does nothing.
- **🗺️ Show on the map**, at the bottom of the card: the 3D view closes, the map centres on the object, opens its card and highlights it for a few seconds.
- **🔍 Search**, at the top left of ⚙️ (in both views), or **Ctrl+K** (⌘K on Mac): the same window as on the map (points, paths, zones, structures, same filters), above the view. Choosing a result does not move you: the view stays where it is and on its level, **turns towards the object** (the precise spot of a point that has one), even far away or behind a wall, and opens its card. An object on another level: the view turns towards its position on the plan and a banner gives its level. From the card, **🧭 Go there** starts from where you are and **📍 I am here** takes you there. The map underneath does not move. Closing the window without choosing changes nothing. During a game, search is not offered.
- **⭐ Favourites**, left of 🔍 (in both views): unfolds the map's list of favourites. Tapping one works like a 🔍 result: the view turns towards it and opens its card. **⏪ Undo / Redo**, next to it, in ✏️ Edit only: unfolds **Undo** and **Redo** (greyed out when there is nothing to do), the same history as ⏪ on the map; the menu stays open to undo several times. A tap elsewhere or Esc closes the menu.
- In the 🛣️ Tunnels rendering, pillars and walls are not drawn: touching a tunnel wall opens the trace's card.
- **🧭 Go there**: in follow mode the route starts from the tracker. In free mode it starts from **where you are in 3D**, level included, without moving the tracker.
- Tracker stopped: **Where are you starting from?** offers **Here** first (the tracker is reset where you are in 3D, then the route starts there; as when closing, this jump does not count as a field outing).
- **My last position** or **Set my position**: the 3D view takes you where the tracker is put (position and level).
- **📍 I am here** in a point's card (tapped or found with 🔍) realigns the tracker on the map and takes you to the point in 3D: the view stands just in front of it, facing it, on its level. In follow mode it stays in follow mode and joins the realigned tracker.
- **Route**: drawn on the ground as a **blue strip edged in dark**, with **chevrons** showing the way, with a **post** at each stop and a **🏁** sign at the end, level by level.
- Where it crosses a **Filled to roof** zone or a **collapse**, it stays on the floor, in the tunnel dug along the line.
- The view redraws it as soon as it changes (drawn from 🚨 during the 3D view included).
- **Guidance**: the map's **banner** sits under the row of buttons, with the same instruction ("In ~20 m, turn right") and the same **✕**, which turns guidance off everywhere, map included (the 🪧 tile of the Tracker menu turns it back on). **Golden chevrons** on the ground show the way to the next manoeuvre. **Tapping the instruction** opens the **Route sheet** in front of the 3D view, which stays open.
- In **follow** mode it is your tracker's instruction. In **free** mode it is a **preview** worked out from where you are in 3D (real guidance still follows the tracker); if you stray from the route in free mode, the route is recalculated on its own from your 3D spot, without moving the tracker (when you close the view, **📍 Am I here?** decides whether it stays: see above), and in follow mode the banner offers, as on the map, **Recompute from here**, **I am here** or **Ignore**. No voice announcements.
- **⚪ Circles at intersections**: if the option is ticked for this map (⚙️ Settings › Display), the map's circles are laid on the ground in 3D too, in their colour, on the level shown.

#### ▶️ Flying through the route

To prepare a trip: the view goes along the route for you, as if you were walking it.

- Open the **🧭 Tracker** menu without leaving the 3D view: at eye level, its icon is at the top, between 🔍 and ⚙️; in ✏️ Edit, it is in the tool column on the right. Touch the **Fly through the route** tile (absent during an emergency exit and during a game). It is **greyed out** until a route is calculated, with the reason written below it. During the fly-through, its controls are at the bottom right.
- The view moves along the strip, at eye height, looking ahead. It walks down or up a sloping tunnel; at a shaft or stairs, the screen goes black and it carries on at the other level.
- **Speed**: ×1, ×2, ×4 or ×8. **Pause** and **resume** with the button left of the speeds.
- It **slows down** at the turns announced by the guidance, at level changes, at stops and near a **danger** point close to the route; the banner then gives the instruction (with “Hazard on the route” first). The instruction shows during the fly-through even if guidance is off.
- **Stop**: touch the scene, move the joystick, press a move key, Esc or the square button. You stay **where you are**, in free mode, to look around; the **Fly through the route** tile carries on from that spot (at the destination, it starts again from the start).
- **In ✏️ Edit, the fly-through is seen from above**, without leaving Edit: a **golden arrow** follows the route and the view follows it, at your zoom and tilt (you can change them during the fly-through: pinch, wheel, ▲ ▼). The level shown follows the arrow and stays on the destination's level; your spot does not move. **Touching or moving the view pauses the fly-through**: look around, then touch **Resume**; the view comes back to the arrow. Walking (joystick, pad, arrows), Esc or the square button stop it. Same speeds, same slow-downs, same announcements.
- The **▶️ Fly through the route** tile of the 🧭 Tracker menu, opened from the 3D view, starts the view's fly-through **without closing it**.
- The fly-through also stops if the route changes, if you switch views (from ✏️ Edit to eye level, or back), and as soon as an emergency opens (🚨, Rescue mode, emergency alert), wherever it comes from. Another window opened on top (≡ Filters, help) pauses it.
- The tracker does not move, and the spot you fly over is **not** shown to your team: you are not there. Once stopped, your free spot is shown “in 3D view” again, as usual.

#### 🚨 Dangers, favourites and emergency exit

- ![](../../icon/danger.png) **Danger**: a red outline and a **red halo on the floor**, visible even up close, when its sign fades out.
- **⭐ Favourite**: a point in your favourites has a **⭐** in the corner of its sign.
- **🚨 Emergency exit**: the same button as at the top of the map; its window opens over the view.
- If your position is not known, the view closes so you can point to it on the map.

#### 👥 Team (connected installation only)

- Members who share their position appear as a figure in their colour, with their name, if they are on the displayed level.
- Each one wears a **headlamp**: a glow on the head that you see passing at the end of a gallery in the dark, visible up to the set range (⚙️) but never through the rock; close to you, their lamp lights the wall a little (and lights ahead of them if they are in the 3D view themselves). In ☀️ **Daylight**, the glow stays discreet.
- Markers and shared routes too (route as yellow dashes on the floor). They are the ones the map already shows.
- Touching a member or a marker shows its name.
- If you **already share your position** (📡), the place where you move in **free** mode is shown to those who see it, marked **"in 3D view"** (and "3D" on your figure on their side).
- In follow mode or when you close the 3D view, they see your tracker's position again, which is not moved.
- Without sharing, nothing is sent. Without an installation, none of this.

#### ≡ Filters

- The same panel as on the map, opened over the view, with the same settings.
- What you hide in 3D is hidden on the map, and the other way round: point tags, path, zone and structure types, data layers, visible levels.
- A dot on ≡ signals an active filter.
- Hiding only removes the drawing: you still bump into pillars and walls, and 🪜 is still offered.
- The route stays shown, as on the map. Image layers have no effect in 3D.

#### ✏️ Drawing in edit view

- In the **✏️ Edit** view, the map tools are always there, in a column on the right below the top buttons, in the same order: **📐 Measurement**, **✏️ Add a point**, **🛣️ Paths**, **⬛ Zones**, **🏛️ Structures**. Above them: **🗺️ Plan on the ground** and **🧭 Tracker**, the map's Tracker menu (a tile that acts on the map, such as 📍 Realignment mode, closes the 3D view first). At eye level, the same menu opens from the Tracker icon at the top. **🎯 My position** does not close the 3D view: the view comes back to where your tracker is, on its level, without changing view or mode (in ✏️ Edit, your zoom and tilt are kept) — handy after wandering by hand. **▾** at the top folds the column (**◂** opens it again); the app remembers. At eye level, no drawing.
- Each button opens **the same menu as on the map**: pillars, walls, working faces, your custom types, ➕ new type, ✅ Close / Validate.
- Nothing is drawn until a tool is chosen. **Choosing a tool is enough**: a tap places a point where you touch. Dragging, pinching and the mouse wheel still move the view, without placing a point.
- **Closing a pillar, a wall or a zone**: tap the **gold circle** of the first point, or ✅ in the menu. For a thin wall, zoom in first: the circle grows with the view.
- A path or a working face ends when you **tap its last point again**, or with ✅. The tool stays chosen so you can carry on, as on the map.
- **✏️ Add a point**: touch the ground where it goes; the map's window opens over the view (name, type, photos), by finger or keyboard. The point takes **the 3D level** and appears in the scene; ⏪ undoes it.
- The object is **the map's own**: same card, same colours, ⏪ Undo. It takes **the level of the 3D view**; the map keeps its level.
- While drawing, a **line on the ground** shows the object; it stands up in relief when finished.
- **📐 Measurement**: the distance (and area) is shown in a **banner at the bottom of the view**, updated at each point, as on the map; each segment's length and the angle at each point are shown in the 3D view too, readable.
- **📏 Total distance** and **⛏️ Mined volume** are in 📐 too: their window opens over the view and counts **the 3D view's level**. The sections counted by 📏 are highlighted in magenta on the ground, as on the map (with **All levels** ticked, 📏 counts the whole map, but the 3D ground only shows its own level: the window says so); **❌ Clear highlight** clears it from both. ⛏️ draws its sector in the view, on the 3D view's level.
- **🗺️ Plan on the ground**: the plan image under the scene, where you look, to draw over the survey, at every level: the level's own image if the plan has one, otherwise the base plan.
- In 🛣️ Tunnels rendering, choosing a structure tool switches to **Mixed** (a message says so), so you can see what you draw.
- **Touching the tool again, Escape, leaving edit view or closing the 3D view** turn the tool off. A started object ends as on the map: kept if it has enough points, otherwise dropped.
- In read-only mode, the drawing tools stay greyed out, as on the map; 📐 Measurement stays allowed.
- **✋ Adjust a shape**, as on the map: press and hold a point of a pillar, zone, path or measurement, then drag; in the middle of a side, a point is added; without moving, **＋** (each touch on the ground then inserts a point, until ✓, Esc or the next point), **✂️** (inner point of a path or of a line structure: splits it in two) and **🗑️**. **Gold circles** mark the points of the touched shape. Dragging straight away moves the view, without adjusting anything; a chosen drawing tool comes first (except 📐 for the measurement).

> ⚠️ The 3D view shows the **map**, not the real tunnel. Shapes and heights come from the survey (tunnels in Tunnels and Mixed modes: fixed widths per trace type), your position from the tracker, which drifts. Do not trust it more than the map.

*They say that six feet under, the quarry is not quite the same any more.*

### ⚙️ Tracker settings

The **⚙️ Settings** tile of the Tracker menu opens the **Tracker settings** window. You can also reach it through **⚙️ Settings → Tracker → Tracker settings**, and from the 3D view without leaving it: the window opens in front.

At the top, **Run the guide again** restarts getting started with the tracker (window closed, panel on the map).

Its sections unfold when you tap their title, and each title shows the current value (for example “Steps: Sensitive · Normal · 0.70 m”). No Apply button: everything is saved as you change it. ✕, Esc or a tap outside close the window. On a phone, each field sits under its label, across the full width.

At the bottom, **Default values** (after confirmation) only resets what the window shows: step length, sensitivity and pace back to the app's values, step length suggestions back on and measured routes erased, the three settings being tested unticked (all of this for all your maps), and this map's smart navigation off with its original tolerances. The start position, the scale, North and the compass calibration do not change.

- **Steps** — these settings apply to **all your maps** on this device and travel with your profile:
  - **Step length (m)**: about 0.7 m.
  - **Sensitivity**: five levels, from **Ultra sensitive** to **Not sensitive at all** (**Sensitive** by default). The higher it is, the more a small movement counts as a step.
  - **Walking pace**: **Slow**, **Normal** (default) or **Fast**. Choose Slow if the counter runs too fast when you walk gently, Fast if you walk quickly.
  - An older setting that matches no level shows as **Custom**: it stays as it is until you pick a level.
- **Calibrate** *(all your maps)* — both calibrations close the window (and the 3D view): their panel sits on the map.
  - **Calibrate sensitivity (20 steps)**: tap Start, take 20 steps while counting them, tap I'm done. The app tells you which level counts right; you choose whether to apply it.
  - **Calibrate step length (two points)**: with tracking on, tap “I am here” on a point, walk to another point more than 50 m away, tap “I am here”. The app suggests your step length from the distance on the map.
  - **Suggest adjusting my step length** (ticked at first): over your outings, the app compares the distance between two “I am here” taps with the steps counted in between, then suggests a step length. Nothing changes without your consent. These measurements stay on the device; **Reset** erases them. If a single map differs from the others, the app asks you to check that map's scale instead.
- **Navigation** *(this map)* — **🧭 Snap position to paths** (smart navigation, see “🔭 Going further”) and its two tolerances, which are expert settings.
- **Compass** *(this device)* — the compass calibration described in “🧭 Compass”, with the heading shown live and its own **Reset**. It does not travel with your profile: the error belongs to this device's compass.
- **Being tested** *(all your maps, unticked at first)* — **New step counting** (fewer steps counted while standing still, one sensitivity for every pace; the tracker starts on the third step of a walk and catches up the first two), **Advance along the gallery** (with smart navigation, the distance no longer depends on how you hold the phone), **Adapt step length to my cadence**. **Warning**: the first time you tick one, a window reminds you they are still in development, with no field feedback yet: stay critical of what the tracker shows, and turn on 🛠️ Developer Mode and its verbose logs if you want to report a problem.

The **🧭 Tracker start position** (specific to this map) stays in **⚙️ Settings → Tracker**: enter X / Y, or use **🔍 Pick via a point** (search by name, identifier or tag) or **📍 Click on the map**.

Everything relies on the map's **scale** (⚙️ Settings → Map, 🎯 button to compute it from a real measurement): check it first.

---

## 🗺️ Computing a route

The **🗺️ Compute a route** tile of the Tracker menu computes the **shortest path** between several points, following the map's paths (yours and those shipped with the map).

1. Add your **📍 Waypoints**, in order:
   - **📍 Map click mode**: the window shrinks, tap the map to place each point, then **✓ Done**;
   - **🔍 search** for an existing point (name, identifier, tag);
   - **🧭 My position**: your current tracker position.
   The ✕ on a row removes the point.
2. **🎯 Compute route**: the route appears in cyan, with its distance and estimated time.
3. **💾 Save as route** keeps it in your session; **❌ Discard** removes it.

While a route is active, the bottom bar shows **🗺️ distance · time · pace**; tap it to reopen the window.

**🏃 Estimated walking speed** (remembered on this device):

| Pace | Speed | When |
|---|---|---|
| 🤕 **Injured** | 2 km/h | Hindered progress, rough ground |
| 🐌 **Slow** | 3 km/h | Caution, squeezes, exploration (default) |
| 🚶 **Normal** | 5 km/h | Standard pace |
| 🏃 **Fast** | 7 km/h | Brisk pace, known route |

**🛑 Pause between stops** (checkbox) adds a pause time at each intermediate stop to the estimated time.

**Route already drawn?** The window opens in navigation: **⏮️ Start**, **⏭️ End**, **🔁 Full tour**, 🎯 on each stop to view it, **🔄 Recompute route** to adjust the stops, **❌ Clear route**.

**Two lines that do not touch** are not connected, even very close: the route never goes through the wall between two parallel galleries. Only the end of a line hooks itself onto a nearby line (within a few pixels). A junction drawn without the lines touching is fixed with **🔗 Connections to check**, in the 📊 Data editor.

**Start or stop away from the galleries**: the stretch to the nearest gallery is drawn **dotted** and counted in the distance (there and back for a stop). Beyond **50 m**, the app warns you: it is not a known gallery, check the position. A map **with no paths at all** cannot have a route computed.

### 🔄 Living route

The route follows your realignments:

- **You realign on the route** (**📍 I am here** button of a point less than 8 m from the route, or arrival through a portal): the part already walked is removed, the stops passed are validated, the remaining distance updates. Nothing is recomputed: it is instant.
- **You realign elsewhere**: the app offers to **Recalculate** from your new position (the remaining stops keep your order and your avoidances), **Keep the route** as it is, or **🗑️ Delete the route**.
- **📍 I am here on a stop** **validates** it (green ✓ on the map, crossed-out row in the window), in whatever order you like. A realignment by clicking on the map never validates a stop.
- **All stops validated**: “🎉 Route complete”, the route disappears (your tracking trail stays).

Validated stops are kept with your session, even if the phone locks or the app reloads.

*In practice: plan me → curiosity X → curiosity Y → exit, walk, and tap 📍 I am here at each point reached.*

### 🪧 Guidance

As soon as a **route is drawn** and your position is known — tracker running, or simply an **📍 I am here** on a point — a **banner** at the top of the map tells you what to do:

- **“In 40 m, turn left”**, **“Continue for 120 m”**, then **“Now: turn left”**; underneath, the next instruction (“Then turn right”).
- It only speaks **at crossings**, always with a distance (never “the 3rd on the left”). Two close galleries: “take the left / right branch”. Level junction: “go up / down to level N”.
- Several crossings very close together count as **a single junction**, with a single instruction. From 4 galleries on, a **small diagram** shows the one to take (in gold); if a named point lies there, its name opens the instruction.
- **Off the trace at the start**: “Reach the trace: ~12 m”, with an arrow towards the nearest gallery.
- Distances are **approximate** (“~40 m”, rounded to 10 m): the position comes from the pedometer and drifts.

**Straying or turning back?** The banner turns orange (“Off the itinerary?” / “Turning back?”) and offers **I am here** (tap where you are), **Recompute from here** or **Ignore**. Nothing is recomputed without you.

Under the instruction, a strip shows **🏁 the destination** (with its level if it is not yours), **the remaining distance and time** (“~”, at the pace chosen in the Itinerary window), on one line, in 2D as in 3D, and shown large on the XL display. A destination that is too long is cut with “…”: the distance and time always stay readable.

**Tapping the instruction** opens the **🪧 Route sheet**: all the instructions and their distances (tap a row to see the spot). It also opens from the Route window, without the tracker, to prepare an outing.

**The banner's ✕ turns guidance off**, on the map as in the 3D view; the **🪧 Itinerary guidance** tile of the Tracker menu turns it back on, without recomputing.

**Another way avoids an obstacle?** When you get near a crossing (about fifty metres before), the app checks once whether another gallery of that crossing also leads to the destination while avoiding a **crawlway**, **water**, a **low passage**, a **Filled to roof** zone or a **collapse** that your route goes through further on (deep water always; a puddle, knee-deep water or water of unknown depth only if its box is ticked in **Avoid: water**). If so, a line is added under the instruction ("Left: avoids a crawlway, +2 min") and that other route appears **dotted**, on the map as in the 3D view. **Tap the line** (or the dotted line on the map) to take it: guidance follows it at once. Otherwise, carry on: the suggestion disappears once the crossing is behind you. Nothing is suggested during an emergency exit, in Rescue Mode or while a stop remains before the arrival.

> 🚨 During an **emergency exit**, the banner has no ✕ and shows even with guidance off; if you stray, it offers **Nearest exit from here**. The XL display repeats the instruction in large print.

### ▶️ Flying through the route on the map

To prepare a trip without leaving the map: a **golden marker** goes along the route for you, and the map follows it.

- The **▶️ Fly through the route** tile is in the **🧭 Tracker** menu (Tools section), **greyed out** until a route is calculated (the reason is written under it). It is not there during an emergency exit, Rescue mode or an emergency alert.
- The marker starts from **your position** if the tracker is on the route (tracking on, or 📍 I am here set), otherwise from the **start of the route**; the tracker itself does not move. On a map without a scale, the tile is greyed and says why (⚙️ Settings › scale). The map **zooms in close** and stays centred on it; pinch or use the wheel to change the zoom, the fly-through carries on.
- The **controls** are in the guidance banner, at the top of the map: pause or resume, **×1, ×2, ×4, ×8**, and the square button to stop. The banner gives the instruction for the spot flown over, even without the tracker and even if 🪧 Guidance is off.
- The marker **slows down** at the turns announced by the guidance, at level changes, at stops and near a **danger** point close to the route (“Hazard on the route” then comes first). Same speeds and same announcements as in the 3D view.
- **Touching or moving the map pauses the fly-through**: look around, then touch **Resume**; the map comes back to the marker and the fly-through carries on.
- On a map with several levels, the **level shown follows the marker**; at the end, the map stays on the destination's level.
- The map only turns if **🔃 Oriented map** is on: the route then points up. Otherwise north stays up.
- The fly-through stops at the destination, if the route changes or if you pick a drawing tool, and as soon as an emergency opens. A window opened over the map pauses it.
- The **tracker does not move** and nothing is shown to your team: you are not where the marker is.

To see it as if you were there: 🧊 3D view › ▶️ Flying through the route.

### 🚫 Avoidance preferences

The foldable **🚫 Avoidance preferences (optional)** section of the Route window sets what the route should **go around if possible**:

- **📍 Points to avoid**: by search, by exact identifier, or **📍 Click on the map**;
- **🏷️ Tags to avoid**: tap a tag to avoid every point that carries it;
- **⬛ Zones to avoid**: tick a zone type (your types…); water is set by depth in **Difficult passages**;
- **📏 Margin**: the distance kept around avoided points.

If no other path exists, the route goes through anyway and says so: **⚠️ Cannot avoid: …**. Your preferences are remembered per map; **🗑️ Reset all avoidances** clears them.

**Inaccessible zones ⛔**, on the other hand, are **never crossed**, unless you untick **Respect impassable areas, walls (line) and flooded levels** (useful on an incomplete survey). **Walls (line)** 🟦 and **flooded levels** follow the same rule. I'm lost and Rescue mode always respect them; the emergency exit always respects a flooded level.

**Filled to roof** and **Collapse** zones never block: the route **avoids them whenever another path exists**, even a much longer one. With no other path, it goes through anyway and the result says so (**Goes through a Filled to roof zone for 12 m: no other path avoids it**). No box to tick: it always applies, emergency exit and routes to another map included. A gallery drawn on purpose through a Filled to roof zone therefore stays passable; “Check the map” flags it so you can confirm.

**Difficult passages**: boxes unticked at first and remembered with your preferences — **Avoid: low passages < 1.5 m** (a raised floor leaving less than 1.5 m under the ceiling), **Avoid: crawlways < 1 m** (a crawlway whose clear height is under 1 m, or not set) and **Avoid: water**, with one box per depth: **Puddle**, **Knee to thigh**, **Deep** and **Unknown depth** (water whose depth is not given); you can for instance avoid deep and knee-to-thigh water but walk through puddles. Water is no longer offered among the **zones to avoid**: it is set here. Ticked, the route goes around that passage **whenever another way exists**; otherwise it goes through anyway and says so ("Goes through a crawlway (height unknown). No other way avoids it."). Even without a box, a crawlway slows the estimated time over its length (1.8 m): stooping between 1 and 1.8 m high, crawling below that or with no height; **knee to thigh** or **deep** water slows it too, and the Route window and the route sheet say so ("Deep water (over 1 m) for ~8 m"). Without its box, water **never** makes the route detour: the shortest way goes through it, only the time counts the slowdown. If it crosses **Deep** water, a small window says so after **Go there** or **Save**: **Avoid** ticks **Deep** and shows a second route around it (to compare), **Continue** keeps the route. A crawlway's **clear height** is entered in the point's window ("Clear height (m)" field, shown for a crawlway), a water zone's **depth** in its popup: **Unknown**, **Puddle** (under 0.3 m), **Knee to thigh** (0.3 to 1 m), **Deep** (over 1 m) or **Flooded** (sump: the gallery is full up to the ceiling); on the map, the water is a darker blue at each step. **Flooded** water is not a way through: the route always goes around it, like an Inaccessible zone, emergency exit and guidance included. Both follow the plan in **KMZ** and **GeoJSON** exports.

**Things to avoid and other routes from the guidance banner**: under the **✕** of the guidance banner, a second button (two arrows splitting apart) opens, on the map as in the 3D view and for the whole trip, a small window with the **Difficult passages** boxes and the **zones to avoid** of the Route window (the same settings: what you tick here is ticked there too). **Compare** computes a **second route** that respects them and shows it **dotted in magenta** where it leaves the current one (in blue; where both go through the same galleries, only the blue is drawn, on the map as in the 3D view), the map framing both, with the difference: "+120 m, +3 min — avoids 2 crawlways and deep water" (at the top of the screen, under the guidance banner; messages always go under the banner, never over it). On the move, it starts from where you are on the route. **Take this one** (or tap the dotted line) keeps it, guidance follows it, and the boxes are saved; **Keep the current one** does not change the route you follow. Either way, the other route **stays drawn** in magenta (after Take, it is the old one): you follow only one, but when you reach a junction you can see that another way exists. The button under the ✕ then stays **lit**; tapping it reopens the window, which offers **Hide the other route** or **Compare again**. A new **Go there**, clearing the route or an emergency exit also clear it. If the boxes do not change the route, or if no other way respects them, the app says so and keeps the current route. **Cancel** closes the window without changing anything; **More options** opens the Route window (points, tags, margin). Guidance turned off or position unknown: right after **Go there**, an **Avoid** pill at the top of the screen opens the same window; it goes away as soon as the banner is back. Its **✕** closes it for this route and clears the other route still drawn (guidance and route do not change); it comes back at the next **Go there**. No button and no pill for an emergency exit.

---

## 🌀 Inter-plan links

A link joins **a point on one map to a point on another map** — a “portal” between two networks that touch, or between an overview map and a detail map.

**Creating a link**: in a point's popup, **🌀 Link to another plan** → choose the target map → search for the arrival point (name, identifier or tag; no need to open the other map). The link appears in the popup of **both** points. A point can carry several.

**On the map**, a linked point keeps its icon. To make it stand out, give it the **Portal** tag (vortex icon).

**Using a link**: in the popup, 🌀 row → **➜** → confirmation. The app saves your session, opens the other map, switches to the right level and drops you on the arrival point. Your **tracker is realigned there** (you physically crossed), and a route active on that map restarts from the portal. A **↩️ Back: <map>** button takes you back to the view you came from, for 15 seconds; returns stack up. On that button, **–** shrinks it to a small chip (choice remembered) and **✕** closes it and forgets the returns.

**🌀 My links** (on the home screen) lists all your links: ➜ to go to one end, 🗑️ to delete, ⛔ if a map is missing from the device. Two views:

- **List** — with, when both maps are georeferenced, the **Alignment gap**: the distance between the two ends, which mark the same real spot. It is not a distance to walk: the smaller it is, the better your georeferencing. An absurd gap almost always comes from the georeferencing of one of the two maps. The Map view ranks these gaps from worst to best.
- **Graph** — your library as a network: one bubble per map, one line per border (thicker with more links). Tap a bubble to open the map, a line to see its links; drag the bubbles with your finger.

### 🧭 Route to another map

From the Route window (**Destination on another plan**) or a multi-map search result (🧭 button): the app picks the shortest portal, shows the route in steps and draws it on your map. Your waypoints are visited first, in order; the avoidances of each map are respected. If it is impossible, a message says why.

By default, the route crosses only one border (your map and the destination map). To go through intermediate maps (A → B → C), tick **🌀 Route across multiple plans (connected plans)** in the multi-map search, with a map open; this choice is remembered.

**Let's go** does not teleport you: you walk (stop validation and recalculation as usual), then cross at the portal with the floating **🌀 Next portal** button or the portal point's ➜. The rest is drawn on the other side. If you open the next map another way, or replace the route, the rest is dropped. The 🪧 Route sheet summarizes the following maps (“Then 🌀 portal → map: 350 m, 4 crossings”).

**Good to know**: renaming or moving a linked point updates its links; deleting a point deletes its links; links travel with the session export; those shipped with a map can be used but not edited.

---

## 🌍 Map view

The Map view lays your **georeferenced** maps over the OpenStreetMap map, with their points, paths, zones and structures, in your legend colours. It is **on by default**: the background map comes from OpenStreetMap, which therefore sees the areas you look at; no data from your maps leaves the device. To turn it off: ⚙️ Configuration → Privacy → untick **Basemaps**.

- **On the home screen**, the **🌍 Map view** widget; its **⛶** button opens the OSM mode full screen.
- **Card of a point on the home screen map**: tapping a point shows its full description, its tag and level, its GPS position and its photos (those taken or added on this device; photos shipped in a map's file only show up once that map has been opened once). **Open the map on this point** opens the map centred on it, at its level, with its card open. On a phone, it opens in a window like the card on the map (**Open cards in a window** box).
- **My position on the home screen map**: your GPS position, once, without tracking, wherever you are; far from the selected map, the bubble gives the distance. Off in incognito mode.
- **On a map**, the **🌍** button in the top bar does not open the Map view: it puts a basemap **under** the map (“Basemap under the map”, below). Rescue Mode still opens the Map view window.
- A map only shows up once it has been **opened at least once**: that is when the app reads its georeferencing.
- **Offline**: the Map view needs a network connection. OpenStreetMap's rules forbid saving its maps to read them offline; your own maps stay available.
- **Basemap**: in the Map view window bar, or at the top of the **Map plans & filters** window (**≡** button of the home screen map), the **Basemap** list picks **OpenStreetMap** (default), **IGN – aerial photos**, **IGN – map** or **IGN – LiDAR relief**. The choice is kept on the device and applies everywhere: basemap under the map, home screen map (which switches at once) and the Rescue briefing map. The IGN basemaps cover France: elsewhere, OpenStreetMap shows instead. They contact the IGN (`data.geopf.fr`), only when you choose them, and are turned off with the Map view. The window is titled “Map view — map on the chosen base map”; the basemap credit and its license (“OpenStreetMap (ODbL)”, “IGN – Géoplateforme (Licence Ouverte 2.0)” or “IGN – MNT LiDAR HD (Licence Ouverte 2.0)”, both when OpenStreetMap replaces the IGN) shows in small print at the bottom right of the map.
- **IGN – LiDAR relief**: the shape of the ground in shaded grey, measured from the sky every 50 cm, trees removed. It helps spot a sinkhole, an old working face or a collapsed entrance at the surface. ⚠️ LiDAR does not see underground: no gallery, no void, only the shape of the ground, and a hollow is not always a sinkhole. Under a building, the ground is rebuilt by calculation (wide facets). Where the IGN does not have this relief yet, OpenStreetMap shows instead. At the closest zoom, the image is enlarged and slightly blurred.
- Zooming in on a map shows more detailed images, read from the map file already on your device. Layers shipped hidden are shown and filtered like the others.

**Basemap under the map**: on a georeferenced map, the **🌍** button in the top bar opens a small panel with five commands.

- **Basemap under the map** turns it on or off. When it is on, the 🌍 button stays highlighted and the basemap credit (OpenStreetMap or IGN) shows at the bottom right, above the bottom bar. Closing the panel does not turn it off.
- **Basemap**: OpenStreetMap, IGN – aerial photos, IGN – map or IGN – LiDAR relief, as in the Map view window (it is the same choice). Outside France, OpenStreetMap replaces the IGN and its credit is added.
- **Map transparency**: at 0 %, the map hides OpenStreetMap; at 100 %, only OpenStreetMap is left. OpenStreetMap itself stays opaque. Each map remembers its own (50 % the first time). It adds to the base plan **Opacity** slider (≡ Filters): 50 % on each side leaves the plan at 25 %.
- **My location**: your GPS position, once, without tracking. Refused when you are far from the map, and in incognito mode. Nothing is saved or sent.

The background turns with the oriented map and is off every time a map opens (the transparency is remembered). Without georeferencing, the button is greyed out (hover over it to read why). If **Basemaps** is unticked in ⚙️ Configuration, or in incognito mode, the background is refused. Offline, a line in the panel says so and the background stays empty. Zoomed in very close, OpenStreetMap gets blurry: it does not exist in more detail. Image, PDF and KMZ exports do not contain the background.

**Search**: the bar in the title row looks for a map or a point among your georeferenced maps; the map flies to it. It reads your maps, without asking the Internet anything.

**📏 Measuring**: in OSM mode, the measurement tool gives a distance and an area; they do not depend on any map calibration.

**🧭 Turning the map**: in the Map view window (Rescue Mode) and on the home screen map, twist two fingers on the map (Shift + wheel on a computer); the **north** button, at the bottom left of the map, straightens it. The window always reopens north up, and so does the home screen map when you come back to it; picking another map in its list keeps the angle. On the home screen, one finger still moves the map: to scroll the page, put your finger beside it. To prevent it: ⚙️ home screen Configuration › Map › **Lock map rotation**.

**🎯 Surface coordinates**: a click on the map gives the latitude and longitude of the point right above, with a Copy button — that is what you pass on to a team arriving from the surface. Their accuracy depends on the map's alignment.

**🗺️ Legend**: in the Map view window, the **🗺️ Legend** button; on the home screen, the **🗺️** button of the banner. It is the map's legend, with your names, your colours and your own types, **read-only**: you edit it from the map (🗺️ Legend → ✏️ Edit). On the home screen, it is the legend of the map you just left, otherwise that of the displayed map you opened most recently; when several maps are displayed, a message reminds you that the others have their own.

**🗂️ Several maps at once**: the **≡** button of the banner opens a window with the display settings, the tag filter and the stack of displayed maps:

- ➕ add a map — the menu groups them by **folder** of “My maps”, and “📁 Add the whole folder” shows them all at once —, ▲▼ move it above or below, an **opacity** slider per map, ✕ remove it; ◉ marks the main map;
- on each row, 5 mini-buttons hide the image, points, paths, zones or structures of that map;
- **by label**: the labels shared by at least two of your georeferenced maps appear as chips; one click shows all their maps, a second one removes them. Beyond 3 maps, the app asks for confirmation and loads them one by one (slower on mobile).

### Subsurface tool

The **Subsurface** tool shows what the BRGM's public databases know around a place, in France: boreholes and wells, closed quarries and mines, ground movements, cavities. It works without any map.

- **Open it**: on the home screen, the **Subsurface** icon of the map banner (or under the message when no map is calibrated), or **Tools → Subsurface**. On a georeferenced map: **🌍** button → **Subsurface (BRGM data)**.
- **Search**: move the map to the place you want, pick 1, 3 or 5 km, then **Search here**. After a search, **New search** lets you aim at another area. The arrow next to the cross folds the bar to enlarge the map. The magnifier looks for a town or a GPS point. On a map: **Search around the map**. Nothing goes out before that tap, and what goes out is said in two lines below the buttons, with its size if it is large; **Details** gives the full text (sites contacted, rounding).
- **Read**: a number groups several points; tap it to separate them. Each layer can be ticked and unticked. **Nearest** and **Deepest** take you there in one tap; **List** shows every point, sorted by distance or by depth: tap a row to go to the point and open its details.
- **Copy**: in a point's details, with its position, the source, the licence and the date.
- **Save** (in the list): a file for a spreadsheet (CSV) or for a map (GeoJSON), with the ticked layers. ⚠️ It contains the area you searched. From a map, it contains the whole district, and nothing from the map.
- **Depth against the levels**: on a map whose level depths you have entered, a borehole's details say between which levels it stops. It is a rough idea: the relief is not taken into account.
- **Set the depth from a borehole**: on a georeferenced map whose depth is entered, a borehole's details say which gallery it falls in, or how many metres away it is. **Set the depth**: say whether you read the **roof** or the **floor** of the void, and at what depth. When the BRGM has described a void in this borehole, the app suggests it as a starting value, to be checked; **Ask the BRGM for its layers** looks for it if you have not opened a section here yet. The app shows each level before and after; **Confirm** shifts them all by the same number of metres, heights and gaps do not change. ⚠️ The depth the borehole reached is not that of the void: with no void described, it is read from the borehole log, to be asked from the BRGM with its reference (its record site has been closed since October 2026). If two boreholes disagree, the app shows the difference and you choose which one is used. **Undo the depth**, in the borehole's details, restores the previous depths. The borehole's place also becomes the reference point of the terrain section.
- **Terrain section**: in the band, **Terrain section** (or **Section**, next to the list). Tap the map to set A, then B; both ends can then be dragged with a finger. **Show the section** displays the ground in profile from the IGN, the boreholes within 50, 100 or 250 m at their depth, with the **layers** they went through when the BRGM has described them, and the true value of the height enlargement. The line is at least 50 m and at most 10 km long. Slide your finger over the drawing to read a value; **Image** keeps a copy. The relief comes from the IGN's **LiDAR HD** (one point every 50 cm) when it covers the whole line; otherwise the whole line comes from its older, coarser relief, **RGE ALTI**. The one used is written in the **Info** tab and in the image, as it is next to an elevation asked from the IGN. Neither shows any gallery or void. While it is being fetched, a bar moves forward as the relief and then the boreholes arrive, and counts the boreholes received.
- **The map and the section together**: the section opens next to the map, below it on an upright screen. Tap a borehole in the section: it is circled on the map. Tap it on the map: it is picked in the section, and a second tap opens its details. A dot follows your finger along the line. The boreholes of the section are placed on the map, even without a search. On a phone, the **Enlarge the section** button shows it alone; **Show on the map** shows the whole map with the borehole circled, and **Back to the section** finds it as you left it. If you move the line, the section closes: tap **Show the section** for the new one.
- **The four tabs of the section**: the drawing stays where it is, what changes is below it (beside it on a phone held sideways, section enlarged). **Reading** says what is under your finger, with **See in 3D**, **Image** and **Redo**. **Layers** is the key: tap a layer of the drawing and its name is underlined. **Settings**: map layers, distance of the boreholes, assumed layers, search around the line. **Info**: date, source, limits and list of boreholes. A site that does not answer is reported between the drawing and the tabs, whichever tab is open.
- **Quarries, cavities and ground movements on the section**: they come from a search; without one, the section says so and offers **Search around the line** (**Settings** tab). Their icon is placed on the ground, never at a depth: the BRGM does not give it. Untick a layer: it leaves both the map and the section.
- **See the section in 3D**: on a georeferenced map whose depths are entered, **See in 3D** in the section opens a block of terrain, which you can cut along line A-B, with your galleries, structures (pillars, faces, walls), areas (backfill, water, collapse…) underneath and the boreholes as columns (on the open side, only those near the section, within the distance you chose). One finger turns it, two fingers move and enlarge it; the arrow at the bottom right goes back to the starting view. Touch a gallery, a pillar or an area: its name or level, and the approximate thickness of ground above it, are shown. Types and layers hidden on the map are not drawn here either. The block opens **whole**, with half-transparent ground and heights exaggerated 2 times (written at the top right). Three tabs below, without changing the size of the block. **Section A → B**: the profile section and the slider that moves it; with the whole block, it shows line A-B; once moved, the **Open at the section** box removes or puts back the ground in front. **Appearance**: **transparency** of the ground, **heights** (×1: true proportions) and **Aerial photo** instead of the shaded relief. **Info**: gestures, limits and sources. The arrow to the right of the tabs collapses them. The app asks the IGN for the relief of a widened, rounded rectangle, never the place of your galleries: about 4 MB, written next to the button before anything is sent; a bar follows what arrives. If the BRGM did not answer, the block opens without boreholes and says so. ⚠️ Levels are laid flat, at the depth entered: thicknesses are approximate, never use them to judge how solid the ground is. If a depth, the scale or the measuring point is missing, a sentence says so instead of the button.
- **The layers of the ground**: one colour and one number per formation (French names: Calcaire grossier, Argile plastique…), from youngest to oldest in the key. Tap a layer of a borehole to read its depths and what the borehole found there (in French); the two arrows move to the next layer. A void or quarry reported by the borehole is cross-hatched. Between two boreholes, the pale layers with dashed limits are **assumed**: the **Assumed layers between boreholes** box hides them. The app can sort the formations of the Paris region; elsewhere the layers stay hatched, with their text. In a city, a section may receive up to about thirty MB.
- **Your galleries on the section**: on a georeferenced map, enter the depth of your levels (⚙️ Settings → **Map → Levels: depth and height**, or **Gallery depth and height** on a single-level map), then tap once the place on the map where it is measured (the shaft, the entrance). The section places your galleries below and says how much ground lies above. This point stays on your device and can be changed whenever you like.
- **What the section does not say**: a fault, a sinkhole or a quarry between two boreholes does not show. Tested in Paris: an assumed layer is 2 m from the real one most of the time, sometimes more than 8 m. Your galleries are flat, from the depth you entered. Never use it to judge how solid the ground is.
- **Underground**: the save button of the band keeps the area on the device; it can be read again offline.

⚠️ This data is indicative and incomplete: no point does not mean no danger. It gives no right of access and is not meant for deciding on a descent. To turn the tool off: ⚙️ Configuration → Privacy → **Subsurface tool**.

---

## 📖 Story Mode

The **📖** button in the top bar (on the right, next to 🚨) opens your **exploration notebook**, specific to each map, in two tabs.

### 📝 Free note

One note per map, **saved as you type**. It shows formatted; **✏️ Edit** opens the text, with a toolbar (bold, italic, headings, list, link, code, quote), and **👁️ Preview** goes back to the rendering. The note accepts Markdown (`**bold**`, `# Heading`, `- item`).

### 📚 PDF documents

Up to **10 PDF documents per map**: report, scanned paper map, article, topo survey…

- **📥 Import a PDF** adds one; **🗑️ Remove** deletes the one shown. The list appears as soon as there are several.
- Documents shipped with the map (📕) come first in the list. They are copied to your device the first time you open it; if you remove them, they come back the next time the map is opened.
- Warning beyond **25 MB** in total, refusal beyond **100 MB**.
- The document shows **in the window**, page after page, even **offline**: scroll, **pinch to zoom** (on a computer: Ctrl + wheel, or the **−** and **+** buttons at the bottom), the fit button goes back to the window width and the **full screen** button enlarges it to the whole screen (tap it again to go back). The number of the page you are reading shows left of the buttons.
- **Open / Save** hands the document to your device: preview, **Save to Files**, Books… If the device cannot share a file, a **Download the PDF** link replaces it. On computers and Android, **↗️ Open in a tab** also opens it in the browser's reader (search, print).
- On a device too old to show it (iPhone before iOS 26.2, out-of-date browser), or if the document does not open (password-protected…), you keep **Open / Save**; on computers and Android, the browser's reader takes its place in the window.
- Your documents can also be viewed from **📔 My logbook → 📖 Stories**, without loading the map.

**Export**: the note and the documents go with the session export and are **added** to the map on re-import (nothing is overwritten). The **anonymized** export leaves them out. Everything stays on your device.

---

## ✏️ Add points

The **✏️** button in the sidebar turns add mode on or off. When it is on, every tap on the map places a point:

1. Press **✏️** (it lights up), then tap the spot on the map
2. Fill in the **Name** (required), the **Type** and, if you like, a **Description**
3. Confirm with **✅ Add**

**The type** sets the point's icon. Types are grouped into families — 🕳️ Shafts, 🪜 Access (**green = open, red = closed**), ⚠️ Signage (including ![](../../icon/fontis.png) **Fontis**, a bell-shaped collapse of the ceiling), ⛏️ Heritage (![](../../icon/ossuaire.png) **Ossuary**, ![](../../icon/outil.png) **Quarryman's tool**), 🚨 Rescue — and the 🗺️ Legend shows them all. **— No tag (default) —** keeps the default icon. **➕ Create a new tag…** adds a type to your session: you give it a free name, spaces and accents included (e.g. “Quarryman's fountain”). It joins your 🗺️ Legend with the default icon, you can rename it and change its icon there, and it travels with your session and your exports. A name already created reuses the same type.

**⚠️ Danger type: date observed.** A point of type **Danger** carries a **📅 Date observed**, the day the hazard was seen: pre-filled with today, editable, to be cleared if you don't know it (an older Danger point stays without a date until you add one). Its popup shows "Observed on …" and reminds you that **the condition of a site is not certified: a recorded hazard may have changed since the date it was observed.** The date goes out with the session export, KMZ, GPX and GeoJSON (read back by the KMZ and GPX import), never with the anonymized export.

### ✏️ Edit or reposition a point

On **your** points, the point's popup offers:

- **✏️ Edit** — reopens the window pre-filled (name, type, description, photos), then **💾 Save**. If you rename a point, its photos follow it.
- **📌 Reposition** — a banner "Click the new position for …" appears: your next tap moves the point there. The point keeps everything else (name, type, photos, level). **Cancel** in the banner or Escape gives up.
- **🎯 Increase precision** — for a point moved away from its real spot to stay readable (signs on every wall of a junction…). A banner "tap the exact spot" appears: your next tap sets the **precise point** (the wall of the sign…), the icon does not move. **Crawlway**: tap the **start**, then each point of its path up to the **end** (at least 2 points, as many as you like to follow a bend), then **✓ Finish** (or Enter). **Remove last point** (or Backspace) undoes the last tap, without saving anything. The popup then offers **🎯 Redo the precise point** and **Remove precision**; on a crawlway, Redo picks its path up where it is (remove the last point or carry on). **✕ Cancel** or Escape gives up. **🧭 Go there**, **➕ Route** and **📍 I am here** then aim at this precise point (a crawlway: the middle of its path, measured along its length), on the map as in 3D.

On the map, a gold dotted line links the icon to a small square at the precise point (crawlway: a square at each point, linked by its path). You see it once you zoom in enough (about 100 m across a phone screen), and always while the point's popup is open. **🧭 Go there**, **➕ Route** and the guidance landmarks aim at the precise point; in 3D, the shape is placed there. KMZ, GPX and GeoJSON exports keep the icon's position; the advanced image export and the PDF draw the dotted line and the square as the map does, even from afar (**Precise points** box, ticked at first, and a legend line); the session export and the anonymized export carry the precise point. Passages between levels (stairs, shafts) have none: their connections play that role.

Everything can be undone with ⏪ (`Ctrl+Z`). To remove a point: **🗑️ Delete this point**, in its popup (see 🧹 Erase and correct).

### 📸 Photos attached to points

Up to **5 photos per point**, kept on your device only. In the add or edit window, **📸 Photos** section:

- **📷 Take photo** opens the camera (mobile); **🖼️ From gallery** lets you pick several at once.
- Each photo is **compressed** (a photo of several MB then weighs a few hundred KB) and **cleaned**: the GPS position where it was taken and the device model are removed before it enters the app. Only its **date taken** is read before cleaning and kept **beside** the photo (never in the file): full screen shows "Taken on …". Without that date (screenshot, already cleaned photo), it shows "Added on … (date taken unknown)".
- A photo the browser cannot read (damaged file, unsupported format) is **refused** with a message: it never gets in as is.
- **Remove a photo**: the red ✕ on the thumbnail marks it for deletion, the green arrow ↺ cancels. Nothing is deleted before **💾 Save**.
- **Closing without saving** deletes the photos you had just added and cancels the deletion marks.

**Viewing them**: the point's popup shows the thumbnails — a tap opens full screen (pinch or mouse wheel to zoom, swipe to go to the next one, `← →` and `Esc` on PC). The **📸** counter in the top bar opens the session details.

**Taking them with you**: tick the 📸 photos box in **⬆️ Export → Full export** or **Advanced export**, or in the conversion of the **📊 Data editor**; each photo carries its point's card (name, position, level, type: enough to ♻️ recreate a vanished point), its date taken and the date it was added. A re-imported file **adds** its photos to those on the device — a photo already there is not duplicated, and none is deleted. With **🛡️ Anonymize for public sharing**, each photo is renamed and linked to its point's anonymous code, without its card or its dates; a photo that cannot be cleaned is left out.

**📌 Photo "to assign"**: before v2.3.0, a photo was filed under its point's **name**. If several points share the same name, the app doesn't guess which one it belongs to: in the bubble of each of these points, the photo shows with a **dashed orange frame** and a **📌 Photo N: it's this point** button. Tap it in the right point's bubble. Nothing is ever deleted. Photos whose name belongs to a single point are assigned automatically, and the ones you take now follow their point even if you rename it.

**📸 My photos — and photos of a deleted point**: in the home screen's **🧰 Tools**, **📸 My photos** shows every photo on the device, map by map, grouped by point (tap = full screen). **Deleting a point does not delete its photos**: they move to the **⚠️ Without a point** group and are kept until you decide — **🔗 Attach** (to a point from the list, or **🗺️ Pick on the map** when the map is open; refused, with the number of free slots, if the point would go over 5 photos — nothing is changed then), **♻️ Recreate the point** (at its position, level, type and name; the map opens if needed), **💾 Save** (a ZIP on the device) or **🗑️ Delete** (after confirmation). **⏪ Undoing** a point deletion gives it its photos back. When a map's points cannot be read from the home screen (map missing or unreachable), its photos are **🔎 to check when the plan is opened** — never wrongly reported as without a point. When you open a map that has photos without a point, a discreet **📸 N photo(s) without a point** message offers to **View** them.

> ⚠️ Photos take up the browser's storage (from a few dozen to a few hundred MB depending on the device); a warning appears near the limit. On iPhone, the system may empty this storage when it runs out of space: export regularly. **💥 Reset everything** also deletes the photos, and deleting a photo cannot be undone.

---

## 🛣️ Draw paths

In the **🛣️ Paths** group:

- **🟩 Main road**, **🟪 Secondary road**, **🟨 Path**
- **🪜 Inter-level junction** — on a multi-level map only (see 🏗️ Multi-level mode)

Press a type and tap the map point by point. To finish the path, **tap its last point again** (or press **✅ Confirm the current path**): the tool stays on, and the next tap starts the next path of the same type. Tapping the **first** point again adds a point instead: that is how you close a loop of gallery. ⏪ right after finishing reopens the path so you can extend it. Press the type again to turn the tool off. 🪜 Junction is the exception: every tap is a point, and ✅ finishes it and turns the tool off.

### Detect galleries on the map image

The **Detect galleries** button in the **🛣️ Paths** group (also in the **📊 Data editor** and in the **Generator**) draws for you the centre line of the galleries shown on the map image, to complete a half-drawn map. It has its own window: it only looks for galleries, never for pillars.

1. **Coloured gallery** (galleries shaded grey between black walls, for example): tap **Gallery**, then the inside of a gallery on the map (several samples allowed); **Choose the area**, then two corners of a frame, or **Whole map**.
2. **White gallery between two walls** (the colour of the background): **Fill on tap**, then tap inside each gallery; it fills up to the walls and its centre line is added to the preview. Tap a filled gallery to remove it; **Ctrl+Z** (Cmd+Z on a Mac) or **Remove last** removes the most recent one, one at a time, without touching the map's history. A gallery that reaches the background or the edge of the image is refused with a message, as is an area much wider than a gallery (the background around the map): draw it by hand.
3. The preview shows one path per gallery, long and simple; a dot marks the ends joined to your network. Tap a path to remove or restore it. Choose the **Path type** (Main road at first), then **Add**: a single **Undo** removes all the paths.

Letters, reference points and label lines drawn inside a gallery are ignored: the gallery is not cut. Pillars you have already placed are walked around. What is already drawn (on the same level) is not drawn a second time, and a new path ends exactly on a point of your existing path, or on it: the route goes from one to the other. Your existing paths are never changed. Only two settings: **Simplification** (fewer points, 0.5 m at first) and **Shortest branch** (shorter dead ends, 1.5 m at first, are removed), in metres if the map has a scale, otherwise in pixels; moving them redoes the preview without reading the image again. In the **Generator**, what you add goes into a **Detected paths** layer of the generated plan, separate from **Detected structures**, already aligned with the image; running it again adds to it.

---

## ⬛ Draw zones

In the **⬛ Zones** group, closed surfaces to annotate the map:

| Type | Look | Effect on the route |
|---|---|---|
| ⬛ **Filled to roof** | dark grey | **avoided** whenever another path exists; otherwise crossed, and the result says so |
| 🟥 **Collapse** | red | like Filled to roof |
| 🟦 **Water** | blue, darker with depth | slows down by depth; **deep** avoided if the box is ticked; **flooded** (sump) never crossed |
| ⛔ **Inaccessible** | dark red / black hatching | **blocks** the way |

Press a type, place at least 3 points (dotted), then close the zone: **tap the first point again** (a circle surrounds it from the 3rd point on) or press **✅ Close the current zone**. The tool stays on: tap the next zone straight away, and press the type again to turn it off. Whatever order you draw in, water is shown underneath, then raised or lowered floors, filled-to-roof zones, collapses, and inaccessible on top of the other zones; structures (pillars, walls, quarry faces) always stay above zones. The **raised floor**, the **lowered floor** and the **junction zone** are drawn the same way, from the **⬛ Floor and relief** group (below).

### ⬛ Floor and relief — raised floor, lowered floor

The **⬛ Floor and relief** group of the right-hand bar, between point editing and paths, draws the floor of a gallery where it is not level: **⬆️ Raised floor** (backfill or unworked mass: it only fills part of the height, and you walk on it), **⬇️ Lowered floor** (a hollow, or a hole opening onto the level below) and, on a multi-level map, **🪜 Junction zone** (see 🏗️ Multi-level mode). Raised floor and lowered floor are the same object: wherever the type is named without a particular object (legend line, filter or export checkbox), it is called **Raised / lowered floor**; a map already surveyed does not change. On the map: a light veil of sand, sparse grains and a grainy edge, dashed outline — what lies underneath (pillars, galleries) stays readable; the route is not blocked (see below). **Filled to roof** (Zones group) remains the area filled up to the roof.

Its bubble is set in steps, from top to bottom; each choice applies as soon as you tap it, the bubble stays open and ⏪ undoes it:

- **⬆️ Raised / ⬇️ Lowered**: the two buttons at the top. Tapping the other one keeps the same share, on the other side of the floor.
- **Height** (raised floor) or **Depth** (lowered floor): ¼, ½ or ¾ of the gallery height, with the metres written under each button, from the level height (plan settings). There is no button to confirm any more.
- Without a value, a raised floor counts as ½; a floor drawn with **Lowered floor** starts at −½.
- **Other**: a free value, such as 0.9, or negative for a lowered floor, such as −0.4. The **±** button next to the field flips the sign (on a phone, the number keyboard has no minus sign), **✓** or the Enter key confirms. Below −1, the value is refused, and the bubble says so. On the map, the grains of a lowered floor are light, sunken, without pebbles.
- **All the way down** (lowered floor, multi-level map): tap this button, next to ¼ ½ ¾, when the lowered floor breaks through to the level below (the level reached is written under it). The floor then goes down to the floor of that level (the bubble says which one and how far), and its ceiling opens over the outline of the zone. Tapping ¼, ½ or ¾ afterwards closes the hole and puts the hollow back to that share, in a single gesture. The hole breaks through as soon as the level below is surveyed under the zone: pillars are enough, with no line or link to draw. If nothing is surveyed there, the bubble says so (“blind shaft”) and the hole stops in the rock, at the chosen level. On a map with no level below, the button does not exist and the lowered floor remains a plain hollow. Nothing changes until it is tapped; it does not exist for a raised floor and can be undone with ⏪. On the map, the zone gets a diamond pattern and a ↓ arrow followed by the level reached; when only the level below is shown, the outline of the opening is drawn there as a dotted line. In the **3D view**, you walk down the slope you placed, arrive in the gallery below and walk back up the same way; from below, you see the opening in the ceiling. Without a slope, it is a hole in the floor: you fall into it and land on the floor of the level below, free to walk there. To get out, walk up to an edge of the hole: the view offers to **climb back** and puts you on the floor of the level above, right at the edge. Stairs or a shaft (with or without rungs) placed inside the zone also work as a passage both ways, with no line to draw. A passage between levels (ladder, shaft, staircase, even climbed on foot) whose upper end falls into the hole puts you at the nearest edge, standing on the floor of the level above; if the hole has no free edge (surrounded by walls or pillars), the passage is refused and a message says so (a staircase climbed on foot then leaves you where it arrives). A pillar of the level caught in the hole, even one straddling its edge, goes down as rock to the floor below, and a pillar of the level below under the hole rises to the ceiling. A working face or a wall (line) goes down too, only on the part of it above the hole. **Route**: it only goes through there if a **junction path** links the two levels at that spot, or if stairs or a shaft are placed inside the zone (they then link the drawn galleries of the two levels). The folded line **Route through this hole** of the bubble says so in a word (“linked” or “no link”); once opened, it gives the detail, and **Suggest a link** shows the path on the map before asking you to create it; you can also draw it yourself. The setting follows the zone in **KMZ** and **GeoJSON** exports (`debouche` property), and image exports show the arrow and the dotted outline.
- **Kind**: in the bubble, **Backfill** (default) or **Unworked mass** (rock left in place, never extracted). The choice applies at once and can be undone with ⏪. It only exists for a raised floor. On the map, an unworked mass keeps the same sand, with a block pattern instead of grains; the legend adds it as soon as the plan has one, and in image exports it is slightly denser. The Spreadsheet changes it in its **Kind** column (positive level only: empty and locked otherwise), applied with the rest of the table. It follows the zone in **KMZ** and **GeoJSON** exports (`nature` property), and the GIS import reads it back.
- **Slopes (n)**: a folded line of the bubble, tap it to open it (the number of slopes is written on it). With no slope, the floor is at full height everywhere and its edges are straight. To say where you climb, press **Place a slope**, tap the **low edge** of the area (the one you climb from), then the place where the slope reaches the top: beyond it, it is flat (**No end**: the slope goes to the opposite edge). The bubble then lets you **move the end** or remove it. The other edges are straight fronts: in 3D you climb them, hoisted onto the top, and you drop to the foot going down (except where less than 0.5 m would be left under the ceiling). You can place several (you can then climb by any of them); each one is removed with its cross in the bubble. On the map, chevrons show the direction of the climb; the legend explains them. With a negative level, the slope goes down.
- On the map, the higher the level, the more grains.
- At 1 or more, the gallery is full: the bubble offers to turn the zone into **Filled to roof**.
- The **Spreadsheet** has a **comble** column, with the same choices.
- The value follows the zone in **KMZ** and **GeoJSON** exports. On **GIS import**, “ms”, “sol relevé”, “sol abaissé” and “remblai partiel” give a raised floor (lowered if the share is negative); an optional height column gives its share (0.5 or 50 %). A polygon whose type is not recognised becomes a raised floor, and the matching screen says how many.
- In the **3D view**, you walk on it: its top is flat at its height, and you climb onto it by a slope. Standing with 1.8 m or more left under the ceiling, stooping between 1 and 1.8 m, crawling between 0.5 and 1 m; under 0.5 m you can no longer pass (you can always turn back). The route ribbon, the signs and the mini-map follow. A lowered floor goes down the same way. A straight edge (with no slope) can be crossed anywhere: you climb it, pulled up onto the top, and you go down it by dropping, except where less than 0.5 m would be left under the ceiling. On a steep slope, walking slows down (down to half speed).
- **Route**: the length walked over a raised floor counts according to the space left under the roof, point by point (slopes included): standing (1.8 m or more) as usual, stooping (1 to 1.8 m) as 1.5 times the length, crawling (0.5 to 1 m) as 3 times; below 0.5 m, the way is cut. The route therefore takes another path when it is faster. The **distance shown stays the real one**; the **estimated time** in the Route window and the **remaining guidance time** count the slowdown, and the window says “Goes over a raised floor: stooping / crawling for ~X m”. The emergency exit offers the **quickest** exit to reach, not necessarily the nearest. A lowered floor changes nothing. The emergency exit follows the same rule; in a **stretcher evacuation** (Rescue mode), a raised floor leaving less than 1.8 m is avoided whenever another path exists (never blocking, except below 0.5 m).

### ⛔ "Inaccessible" zone — blocks the route

A ⛔ zone forbids the route from crossing it (recent collapse, deep water…): the calculation looks for another way, or fails and says so. It only blocks **its levels** (a zone can touch several, see « 🏗️ Multi-level mode »), and still counts even if you hide the zones layer. In the ⬛ Zones menu, the tooltip of **⛔ Inaccessible** says so.

The **Respect impassable areas, walls (line) and flooded levels** box in the Route window (ticked by default) lets you relax it. **Rescue Mode** and "I'm lost" always respect it. For "avoid if possible", use the route's **🚫 Avoidance preferences** instead.

---

## 🏛️ Structures (pillars, walls, quarry faces)

For quarries: the load-bearing elements and the progress of the workings, in the **🏛️ Structures** group. Only one matters for the route: the **wall (line)**, which cuts it like a ⛔ inaccessible zone; the others have no effect on the route. The 🧭 tracker, however, does not pass through any pillar, wall or quarry face when it moves off the tracks: a step that would cross one is ignored. This applies to the structures on its level, even hidden ones. The **support arch**, on the other hand, blocks nothing: you walk under it (route, tracker, 3D view).

| Type | Shape | Colour |
|---|---|---|
| 🟡 **1st-mass pillar** | closed surface | yellow |
| 🟠 **2nd-mass pillar** | closed surface | orange |
| **Hand-built pillar** — a small pillar built up by hand, placed with a single tap | 1 m square | yellow with a cross |
| 🔵 **Wall** (dry stone, masonry) | closed surface | blue |
| 🟦 **Wall (line)** — a wall surveyed as a stroke, often from a GIS import | line | blue stroke |
| 🟨 **1st-mass quarry face** | line | yellow stroke |
| 🟧 **2nd-mass quarry face** | line | orange stroke |
| **Support arch** — a single arch set from one wall of the gallery to the other | line | thin blue stroke striped red |

Press a type, tap the points, then press the lit type again (or **✅ Close the current structure**): a pillar or a wall (3 points minimum) closes back onto its first point, a quarry face, a wall (line) or an arch (2 points minimum) stays an open line. A pillar or a wall also closes when you tap its **first** point again; a quarry face, a wall (line) or an arch finishes when you tap its **last** point again (⏪ right after reopens it). After ✅ or that tap, the tool stays on so you can chain the next pillar or face; press the type again to finish.

A **hand-built pillar** is placed with **a single tap**: a 1 m square (at the map's scale), centred where you tap, its sides aligned with the map, on the active level. The tool stays on: each tap places another pillar, ⏪ removes the last one. Its vertices can then be adjusted like those of the other pillars. Like them, it has no effect on the route, stops the tracker, stands in the 3D view (as a column of stacked stone blocks with textures, each pillar different and the same every time you open it; as a plain block without) and counts as a pillar in the Mined volume. On the map, in the legend and in image and PDF exports it is a yellow square with a thin cross; KMZ and the Map view show it plain. Detection never offers it.

On a multi-level map, **2nd-mass** elements are automatically placed **on level −1** (the bed under the 1st mass), whatever level is shown; the others take the active level. The **Level** list of their card moves them.

A **support arch** is placed **across** the gallery, in two taps from one wall to the other: one arch = one object, repeat it for each arch. It gets in the way of neither the route, the tracker nor the 3D view, where it becomes a dressed-stone arch on two piers, from one wall to the other, its keystone at the ceiling: you walk under it. In ≡ Legend its swatch is striped as on the map; image and PDF exports keep the stripes, KMZ and the Map view keep only the blue stroke.

A **wall (line)** cuts every gallery it crosses **on its level**: the route goes elsewhere, or fails and says so. The **Respect impassable areas, walls (line) and flooded levels** box in the Route window relaxes it together with ⛔ zones; Rescue Mode and "I'm lost" always respect it. Renamed or recoloured in ≡ Legend, it keeps this role. A gallery that stops a few pixels short of another is joined to it by the route, unless a wall (line) or an impassable area lies between the two: then it stays separate on that side. A wall that arrived as a **quarry face** or as a line from an import converts to a wall (line) from its card (🧹 Erase and correct).

### Detect pillars and fronts on the map image

The **Detect pillars and fronts** button in the **🏛️ Structures** group (also in the **📊 Data editor**, next to **Check the map**) draws for you the pillars and quarry faces already shown on the map image. A banner at the bottom of the screen guides you:

1. **Colours**: tap **Mass A**, then a pillar of that colour on the map; do the same with **Mass B** (another pillar colour) and **Front** (a front line). Each tap also measures the size of the pillar tapped and the variations of its colour: tap a light pillar, a dark one and a small one, two or three taps are enough. On a line drawing (white pillars outlined in black), tap inside the pillar, even right next to its outline: the pillar is measured, not the outline. Colours and settings are remembered for this map, on this device (they go neither into the session nor into the profile export).
2. **Area**: tap two opposite corners of the frame to analyse, or choose **Whole map**. On a large map, the analysis runs at half resolution and may take a minute on a phone; **Cancel** stops it.
3. **Preview**: what was found is drawn over the map, without writing anything. Three sliders adjust the result without running the analysis again: **Colour tolerance** of the pillars (higher: accepts colours further from the samples; fronts keep the one from their sample), **Minimum size** (higher: drops small objects) and **Maximum size** (lower: drops large masses, useful when the pillars are white or light like the background and the galleries). While picking, a red crosshair shows the point read; tapping the background says so, without adding a sample. Tap an object to remove it (or put it back), choose the type of each colour (pillar or front, 1st or 2nd mass), then **Add**.

A single **Undo** in the history removes everything just added. What is already drawn on the same level is not added a second time: you can run it again on a neighbouring area without duplicates. Levels follow the hand-drawing rule (2nd mass on level −1); if the level or the filters hide what was just added, a message says so. A gallery band (or a wall drawn as a line) of the same colour as the pillars is recognised by its shape and is not placed as a pillar, even when merged with them. The line around a detected pillar marks where the pillar ends: it is not a front. If you discard that pillar (size sliders), its outline becomes a front again; fronts away from the pillars do not change. Two touching pillars come out as one, a front passing under a pillar as two pieces, and a very elongated pillar may be taken for a band: fix them afterwards (below). During detection, a rotated view is set straight. On a level other than 0, only that level's image layers shown in the ≡ filters are read: a level with no image, or whose layers are all hidden, is refused with a message (nothing is taken from another level's image). While picking or drawing the frame, tapping a pillar already drawn takes the sample without opening its sheet.

**Fixing a badly detected pillar**, once the window is closed and the drawing tools are off: a rough pillar is reworked without redrawing it, with a **long press** (long click with a mouse) on one of its corners, then drag; a long press on a side adds a corner there (see **✋ Adjust a shape**). A pillar cut into pieces by a line is put back together with **Add structures together**; a false pillar goes with **🗑️ Delete** in its popup; two pillars merged into one: delete it and redraw them, by hand or with **Fill on tap**. A missed pillar is drawn by hand. The first time you add pillars found on the map, a message reminds you of this, with a **Help** button; the banner's help button leads to the same page.

**Fill on tap** (same banner, at the colours step): for a line-drawn map, where pillars are drawn by their outline. Choose the type, sorted into two groups: **Fill a closed shape** (pillars, wall and your own area structure types) or **Follow a line** (quarry faces and line structures, below); then, for a closed shape, tap inside each outline: the area fills in the preview, and you keep going. A mistake? Tap the area to remove it (tapping it again fills it again), or use **Ctrl+Z** (Cmd+Z on a Mac) and the **Remove last** button: they remove the most recently filled area, one at a time. While the window is open, Ctrl+Z undoes nothing else. Then **Add** places them all at once; a single **Undo** in the history removes all the areas. The **Hand-built pillar**, placed with a single tap, is not in the list. A gap of 1 or 2 pixels in the line is closed on its own, and a very small pillar, even blurred, still fills if you tap its light centre; a more open outline, or an area too large for a structure, is refused with a message: draw it by hand. The limit, on a map with a scale: 80 m across on a phone, 200 m on a computer. Beyond it, the message offers **Retry up to 160 m** (400 m on a computer): a large mass then goes through; if it is still refused, the line often has a gap. An area already drawn on the same level is not added a second time. The outline runs along the middle of the line: the line is part of the pillar; two pillars separated by the same line share it.

**Fill on tap on a quarry face**: choose a type from the **Follow a line** group (1st-mass quarry face, for example), then tap the line of the face itself. The app follows it to both its ends and adds it to the preview; where another line crosses it (a junction), the following stops. To carry on beyond the junction, tap the line further on: the new piece joins the first one exactly (a gold dot marks the join), without changing it. A thin dimension line crossing the face does not stop it, and a face that touches a solid pillar stops at the pillar's edge. A quarry face already placed is not placed a second time. Tap a face in the preview to remove it, or use **Ctrl+Z** and **Remove last**, as for areas. You can mix areas and faces before **Add**: areas take the last closed type chosen, faces the last line type chosen.

**Refine outlines** (a box in the same banner, ticked at first): on a poor-quality map, the uneven line gave sawtooth pillars. With the box ticked, each outline found by **Fill on tap** or by the detection is smoothed, and a nearly rectangular pillar comes out as a true rectangle, straight sides and right angles, even when it sits at an angle; a round or irregular pillar keeps its shape, just smoothed. The smoothing follows the map's scale (about 25 cm). Untick it to get the raw outline back, to the pixel; your choice is remembered on the device. Structures already placed do not change.

**Remove strips of the pillar colour** (a box in the banner, at the colours step and in the preview, ticked at first): the detection erases what looks like a strip, a line of the pillar colour much longer than it is wide (a gallery coloured like the pillars, a wall drawn as a line), so that the pillars it touches are not welded together. Only a strip that links two pillars, or that runs out of the frame, is erased: an elongated pillar stays whole, and the neck of a dumbbell-shaped mass stays if it is thick enough (at least 0.4 times the thickness of the masses it links); narrower, it is removed and both masses are nibbled. **Untick it if your galleries are not the colour of the pillars**: the preview is recalculated at once and nothing is removed. Your choice is remembered on the device. Fill on tap and Detect galleries are not affected.

**In the Generator**, at the **Data layers** step (Advanced mode), the **Detect pillars and fronts** button does the same on the plan image **before** generating it, while editing it, or in **Update the map**. A window shows the image: eyedropper, frame or whole plan, preview and sliders as on the map; the analysis reads the image at full resolution. What you add goes into a **Detected structures** layer of the generated plan, already aligned with the image even when the white margins are trimmed. What is already in a layer of the plan is not added twice. On a very large image, a phone may run out of memory, as for tiling; if it cannot open the whole image, the app refuses with a message rather than placing structures in the wrong spot.

### Add structures together

A pillar drawn in one piece but crossed by a line of the drawing sometimes comes out as two or three pieces, split by the thickness of the line (detection or hand drawing). The **Add structures together** button of the **🏛️ Structures** group (also in the **📊 Data editor**) merges them into one:

1. Tap the **first** structure (gold outline): it keeps its name, description and identity.
2. Tap each **neighbour** to add to it (blue dashes). Tapping a selected structure again removes it.
3. **Confirm**: a single structure covers the pieces and the line that split them. **Cancel** (or Esc) leaves without changing anything.

A gap of up to **6 image pixels** is filled (adjustable from 1 to 20 in the banner, **Gap filled** field); overlapping structures are accepted too. Beyond that, the banner says "Not touching" with the gap, and nothing is changed: a gallery, much wider, is never filled. Only **area** structures (pillars, walls, your own area types) **of the same type** and **on the same level** can be added together; a front, an arch or another type is refused with the reason. A hole in the middle of the result is lost: only the outer outline remains (a circle in the middle is usually text written on the plan).

If a neighbour has a name or description different from the first one, a window tells you what will be lost before writing. A single **Undo** in the history brings back the original structures. A structure from a **layer** must first be copied into the session: **🔄 Edit** (≡ Filters, layer's row). On a read-only plan, the tool is refused.

---

## 🧹 Erase and correct

The **🛣️ Paths**, **⬛ Zones** and **🏛️ Structures** groups each have a **🧹 Erase** button with the same choices:

| Choice | Effect |
|---|---|
| **↩️ Last point** | Removes the last point placed — to fix a missed tap without starting over |
| **✂️ Last path / zone / structure** | Deletes the object being drawn, otherwise the last finished one |
| **🎯 Select … to delete** | Tap the object on the map (or near its edge) to delete it |
| **🗑️ All paths / zones / structures** | Empties the whole family |

🪜 Junctions are erased like any other path.

**One specific object**: its popup has a **🗑️ Delete** button; for a point, it is **🗑️ Delete this point**. No confirmation window: everything can be undone with ⏪ (`Ctrl+Z`).

**The whole map**: when you reopen a map, the "Previous session restored" window offers **🗑️ Clear the session** (also at any time in **📊 Session details**) (points, paths, zones, structures, measurements and tracking trail; a copy stays in 📦 Backups). Points that carry a **link to another map** (portals) are kept: to remove one, delete the point itself. On a **map shared with your organisation**, the window makes you choose (nothing is ticked in advance): **↻ Cancel what this device has not sent yet (N changes)**, only if changes are waiting to be sent (offline, for example: online, everything leaves within seconds and comes back from the server), or, depending on your rights, **Delete my additions for the whole organisation** or **Delete everything for the organisation** (number of items shown first; these two cannot be undone for the others). An item whose author is unknown is never counted in "my additions": the window says how many there are, only "Delete everything" covers them.

> ℹ️ Only **your** objects can be erased. Those of the map or of a data layer are read-only: first open their layer for editing from ≡ **Filters**, then export the corrected layer.

### ✋ Adjust a shape

A **route**, a **zone**, a **structure** or a **📐 measurement** already drawn can be corrected without redrawing it, on the map, with the drawing tools off (a 📐 measurement also while the 📐 tool is on):

- **Move a point**: press and hold (half a second) a point of the shape; a gold circle appears: drag it, the shape follows as a dotted line, then release.
- **Add a point**: press and hold anywhere on a side, even far from its middle on a large zone; a point appears there, drag it straight away.
- **Delete a point**: press and hold a point without moving: **＋** and **🗑️** appear above it (and **✂️** on an inner point of a path or of a line structure); tap **🗑️**. A line keeps at least 2 points, a surface 3: below that, a message says so and only **＋** is offered.
- **Insert points in a row**: same press and hold, then **＋**. A banner “＋ Insertion · N point(s) · ✓ Done” appears: each tap on the map adds a point between the last one placed and the next point of the shape, which is redrawn at once (on a closed shape, the first point comes after the last; at the end of a line, the line is extended). Meanwhile, no tap opens a popup or a tool. **✓ Done**, **Esc** or a tap on the next point stop the insertion; **Ctrl+Z** (or ⏪) removes one point at a time, during and after.
- **✂️ Split a path**: same press and hold on a point of a path, then **✂️**. The path becomes two paths: the first ends at that point, the second starts there (both share the point, the route still goes through). They keep the type, the level and the note. Not on an end (each piece keeps at least 2 points), nor on a link between levels; to split in the middle of a side, first add a point there. A single ⏪ joins the path back. Same gesture on a quarry face, a wall (line), a support arch or a custom line structure: two structures of the same type (never a pillar or a closed wall).

A short tap still opens the object's popup. A route released near a point of another route snaps onto it if **🧲 Snap while drawing** is on. Each gesture (and each inserted point) can be undone with ⏪ (on a measurement, only while the 📐 tool is on). Objects of a data layer only move once the layer is in **🔄 Edit**; a shared map in read-only mode cannot be changed. With a mouse, same gesture: hold the button half a second, then drag.

**The gold circles**: each point of a 📐 measurement (distance and area) carries a gold circle, to show it can be moved. Other shapes only show them while being adjusted. **In 3D**, ✏️ Edit view: same gestures, same rules, on the ground under your finger (see ✏️ Drawing in edit view).

---

## 🫧 An object's popup — note, convert, delete

A tap on **a path, a zone or a structure you drew** opens its popup:

| Item | What it's for |
|---|---|
| **Text area** | A free note — state of the passage, observation, reminder |
| **💾 Save note** | Saves the note and closes the popup |
| **🔄 Convert** | Changes the object's **type**, and if needed its **family** |
| **Level** | On a multi-level map: moves the object to another level (see 🏗️ Multi-level mode) |
| **🗑️ Delete** | Removes the object (in red, on its own row) |

An object from a data layer opens a read-only popup.

### 📍 A point's popup

A tap on a **marker** shows its name, type, note and these buttons:

| Button | What it's for |
|---|---|
| **📍 I am here** | Recalibrates tracking on this point and **confirms your position**: 🚨 Emergency exit and 🧭 Go there then start from here |
| **🧭 Go there** | Calculates a route from your position to this point. Tracking stopped: **Where are you starting from?** — **My last position** (N min ago), **Set my position** on the map, or Cancel. Then the button under the **✕** of the guidance banner (or the **Avoid** pill) compares a route that avoids what you choose |
| **➕ Route** | Adds the point as a stop on a route |
| **☆ Favorite** | Adds or removes the point from ⭐ Favorites |
| **🔊** | Reads the note aloud |
| **📋** | GPS coordinates to copy, if the map is georeferenced |
| **📸 Thumbnails** | The attached photos |
| **🌀 Links** | The inter-map links starting from this point |

On **your** points, **✏️ Edit**, **📌 Reposition**, **🎯 Increase precision** and, on a red row, **🗑️ Delete this point** are added.

### 🔄 Convert — change an object's type, or family

Typical case: on an imported survey, a **quarry face** is actually a **gallery**. The route is only calculated on paths: converting it into a path brings it into the calculation.

Only targets of the **same shape** are offered: a **line** (path, quarry face) becomes another line, a **closed surface** (zone, pillar, wall) another surface. The object keeps its geometry, its level and its note.

**Closed line**: when a GIS file is imported, a pillar or a zone often arrives as a line, sometimes without returning to its first point (a square pillar = 4 points, 3 sides). When the two ends of a line almost meet (gap smaller than 1.5 times the longest side) and the shape is compact (not the branching outline of a gallery network, which would fill the galleries), the window also offers zones and pillars / walls. The shape closes by itself: no point is added, only a last point that repeats the first one is removed. A very tight U-shaped gallery can be taken for a closed line: check before confirming, ⏪ undoes.

### 🎯 Convert several objects at once

In the conversion window, **🎯 Select several objects to convert** shows a banner:

- **tap an object** to add it (blue dotted), tap it again to remove it;
- **➕ All "type" on the visible levels** adds every object of the same type as the last one added;
- **✅ Convert (N)** opens the type choice for the whole batch; **Cancel** gives up.

The batch does not mix lines and closed surfaces (the banner refuses and explains why), but it can mix families: quarry faces and paths, all lines, become galleries together. Objects already of the right type are left as they are, and the final message counts them. A single `Ctrl+Z` undoes the whole batch.

**Closed outlines only**: this box, in the batch window, keeps only the closed lines of the selection ("4 of 6") and then offers zones and pillars. When you choose the type, the app tells how many objects will change and how many stay as they are; a single `Ctrl+Z` undoes everything.

**Join lines that touch**: an imported pillar sometimes arrives as 2 to 4 lines whose ends almost touch. This box, in the same window, makes them ONE object (zone or pillar) when together they form a loop on the same level; no point is added and a branch or a T is never joined. The app tells how many objects it will create and how many lines it uses; a single `Ctrl+Z` brings back the original lines. A line of 2 segments (a V, an L) or a line whose two ends both touch other lines (a piece of a pillar) is never closed on its own: it only goes with this joining.

**Closed outlines of a data layer**: first switch the layer to **🔄 Edit** (≡ Filters, layer's row); its objects then have a bubble and convert like yours, one by one or as a batch with **Closed outlines only**.

### ✏️ Select by area, 🗑️ delete as a batch

The same banner can also **delete** in one go, for example everything an import placed wrongly in a sector. You can also get there without going through an object: in 🛣️ Paths, ⬛ Zones or 🏛️ Structures, **🧹 Erase → ✏️ Erase by area** (or **🎯 Select** then **✏️ By area** in the bottom banner): drawing the area starts right away, and the confirmation only has the group's family ticked in advance (the others are still offered, unticked).

- **✏️ Select by area**: tap the corners of the area on the map (like a ♦️ Surface measure; **↩️ Last corner** fixes a missed tap), then **✅ Use this area**. Your current ♦️ measure is not lost: it comes back as it was.
- Only objects **entirely** inside the area are added (all their corners, or the point itself), and only those on the **visible levels** (ticked in ≡ Filters), as with a tap: showing a level is enough to take its objects, hiding it leaves them out. An object straddling the edge is not taken, and nothing is ever cut.
- **Points** join the selection too (blue dotted circle). Tap an object again to remove it; you can draw several areas.
- **🗑️ Delete (N)** opens a confirmation with one checkbox per family (📍 Points, 〰️ Paths, 🟦 Areas, 🧱 Structures) and their count: untick a family to keep it.
- The window also tells you about: the points' **photos** (they are not erased, they become “without a point” in 🧰 Tools > 📸 My photos), the **data layer objects** seen in the area (never deleted: switch the layer to **🔄 Edit** first), and **portal points** (link to another map), always kept.
- Never taken: the computed route, links between levels and measurements.
- **A single ⏪** brings back everything that was deleted. On a connected installation, the deletion goes to the team like a one-by-one deletion; the installation may also **refuse** it before the confirmation (for example too many objects of other members without the right to manage the map): a message says so and nothing is deleted.
- **🏗️ Level (N)** (map with several levels): the list of the map's levels, the same as in an object's popup, and one checkbox per family; the button says how many objects change (those already on the chosen level do not count). The whole selection changes level, points included. An area on several levels keeps the others: only its original level is replaced. **Links between levels** do not change (their levels are changed in their own sheet), nor do **data layer objects**: the window counts both. **A single ⏪** undoes everything; on a connected installation, the change goes to the team as for a single object.

**✅ Convert (N)** only counts objects of the same shape as the first one (lines or surfaces): an area that also took points or surfaces leaves them out of the conversion.

---

## ⏪ Undo / Redo

Your **last 50 actions** on the map can be undone and redone:

- **`Ctrl+Z`** (`Cmd+Z` on Mac) undoes; **`Ctrl+Y`** or **`Ctrl+Shift+Z`** redoes;
- or the **⏪ History** group, at the bottom of the sidebar: **⏪ Undo** and **⏩ Redo** (greyed out when there is nothing to do).

A message at the top of the screen says what was undone or redone ("↩ Undone: Placing point …").

**What can be undone**: adding, editing, moving and deleting points; each point placed on a path, zone or structure, closing them, deleting them (including "All"); conversions.

⏪ on the **first point** of a path, zone or structure in progress removes it without switching the tool off: nothing is left on the map, and the next tap starts a new object of the same type. Likewise, ⏩ after undoing the end of a path, zone or structure redoes it without switching the tool off.

**What cannot be undone**: deleting a photo, importing a session, position tracking, and the measurement once the 📐 tool is off.

The history is **forgotten** when you reload the page or change map, and a new action after some undos clears whatever was left to redo.

> ⌨️ On PC, **`?`** shows all shortcuts, in foldable sections: `E` Editing, `M` Measurement, `Z` Zones, `S` Structures, `T` Tracker, `P` Paths, `L` Legend, `B` Compass, `R` or `Ctrl+K` Search, `F` presentation mode, `Esc` to close; on the map, `Shift` + wheel rotates it, a long click on a vertex adjusts it and `Esc` turns off the active tool (path, zone, structure, measurement, adding a point) like its button, once the open window, bubble, panel or adjustment is closed. In the 🧊 3D view, `?` shows its keys first (arrows, WASD or ZQSD, `V`, zoom, tilt). In an open tool menu, `Tab` moves through the choices and `Enter` confirms. They do nothing while you are typing in a field. On a phone, the same sheet (from Help) starts with the touch gestures.

---

## 📐 Distance and ♦️ area measurement

In the **📐 Measurement** group:

- **📐 Distance** — tap points; the total appears at the bottom left, with the length of each segment and the angles.
- **♦️ Surface** — tap at least 3 points; the area appears in m², then in hectares beyond 10,000 m².

The two measurements coexist: switching from one to the other does not erase them, and your next tap goes to the one that is lit. Their accuracy depends on the map's scale (calibrated in ⚙️ Settings). They are kept with your session.

**❌ Erase** offers **↩️ Last point** (on the lit measurement), **🗑️ The whole distance 📐**, **🗑️ The whole surface ♦️** or **Erase everything (📐 + ♦️)**.

While the tool is on, **⏪** undoes each step of the measurement (point placed, point removed, erasing, point moved) and **⏩** redoes it; once the tool is off, ⏪ goes straight back to points, routes, zones and structures.

### 📏 Total length of paths

In the **📐 Measurement** group, **📏 Total distance** adds up the length of the paths on the map — yours and those of the data layers, even hidden ones — with one box per type and, for each, the number of paths and their length. The total updates with each box, and the counted sections are highlighted in magenta. **✓ Close (keep highlight)** leaves the highlight on the map (press 📏 again to reopen, your boxes are kept); **❌ Clear highlight** removes it. On a multi-level map, only the **level shown** counts (the window names it, and changing level recomputes); the **All levels** box, remembered for the map, counts and highlights the whole map. In the 🧊 3D view (Edit), the level shown is the 3D view's, highlighted on the ground.

### ⛏️ Mined volume (extraction)

In the **📐 Measurement** group, **⛏️ Mined volume** works out what was extracted from a sector. The volume has **its own sector**, one per plan and per level, kept on this device and found again when you reopen it: the first time, the window offers **Draw the sector** (the window hides, tap the corners along the working faces as with ♦️ Area, then **Confirm**) or, if you have a ♦️ measurement, **Use the Area measurement** (a copy: changing the measurement afterwards does not change the volume). **Redraw the sector** replaces it. While the window is open, the sector is drawn as a blue dotted line on the map (never in exports). The window gives:

- the **sector area**;
- the **pillars deducted**: area and count. Pillars, walls and closed custom structures count, yours and those of the data layers (even hidden), clipped at the sector edge. Working faces and line walls do not count;
- the **mined area** (sector minus pillars) and the **extraction ratio** (mined ÷ sector);
- the **mined volume**: mined area × **average gallery height**, typed in the window (at first the level's height, otherwise 2 m; recalculated at once). On a single-level map, it is remembered for the map; on a map with several levels, it is only used for the calculation: each level's height is set in ⚙️ Settings › Map › Levels: depth and height, and a sentence under the field says so;
- the **filled** area (“Filled to roof” zones inside the sector void) in m² and m³, and the **current void** (mined minus filled);
- if the sector has any, the **backfill** (raised floor), the **unworked mass** and the **lowered floor** (area and volume), each on its own line. A raised or lowered floor counts for its share of the height (¼, ½, ¾…), as if its edges were vertical (the slope is ignored, the window says so). **Backfill** is removed from the void but stays in the mined volume (the rock was extracted). An **unworked mass** is removed from the mined volume **and** from the void. A **lowered floor** is added to both. Where a raised floor overlaps a Filled to roof zone, only that zone counts; where an unworked mass overlaps backfill, it wins. Areas (sector, mined, rate) do not change.

Below the table (to its right on a wide screen, each side scrolling on its own), two blocks to expand: the **Backfill estimate** (cost of the chosen material — concrete, grout or inert fill — with losses, boreholes and work duration, total cost; an order of magnitude, not a quote) and **Just for fun** (mixer trucks, Olympic pools, mass, CO₂, duration); your prices and settings stay on this device, **Default values** resets them.

The window always says what the calculation covers (“the whole plan”, or the levels). On a multi-level plan, tick the levels to count (or **All**): each one counts with **its own** sector and **its own** height, the window gives the total and a **detail by level** to expand; a ticked level without a sector says so and offers **Draw** or **Use the sector of level X**. At first, it is the displayed level (in the 🧊 3D view: the view's level). The plan must be **calibrated** (scale in ⚙️ Settings): without a scale, no figure is given. These figures stay on screen: they are not exported.

---

## 🏗️ Multi-level mode (multi-storey quarries)

On a multi-level map, every point, path, zone and structure belongs to a **level**, and the route only goes from one level to another through a **junction** — never because two galleries cross on screen. Galleries are stacked in level order (level 0 above −1).

Numbering: **0** = reference level, **1, 2…** above, **−1, −2…** below.

### 🎯 The active level and the Levels modal

A **yellow pill** under the zoom buttons shows the **active level**. A tap opens the **🏗️ Levels** modal:

- **🎯 Active level (for drawing)** — everything you draw takes this level. **[ − ]** and **[ + ]** add a level below or above. Changing the active level **cancels the path in progress** and only shows that level.
- **👁️ Visible levels (filter)** — tick the levels to show (**All** / **Active only**). Unticking **0** also hides the map's main image, to look at one storey alone. The **🖼️ Show the base plan** box follows level 0 until you touch it; once ticked or unticked by hand, your choice wins (background kept under another storey, or removed even with 0 shown) and **Show all** sets it back to automatic (choice saved with the map's session; the same box also sits at the top of **Image layers**, its only place on a single-level map). A junction stays visible if either of its two levels is. When a level **interlocks** with a shown level (negative gap, 📉 Levels) without being shown itself, its pillars, walls and faces that reach into your height appear **greyed out**: on the upper level, those of the level below that rise into it; on the lower level, those of the level above that come down into it. They are the ones that block you in the 3D view. They cannot be touched (no card, no editing: show their level to work on them), follow the ticked **Structure types** and go into no export.

If the map contains elements on other levels, the list extends by itself. The same settings exist in ≡ **Filters**. For image export, **🎨 Advanced → 🏗️ Levels to export** chooses the levels independently of what is displayed.

### 🔀 Changing an object's level

An object ended up on the wrong level? In the popup of a path, a zone or a structure you drew, the **Level** list (under 🔄 Convert) moves it at once; for a point, it is the **Level** list of **✏️ Edit**, saved with the rest of the form. The object's current level is always offered, even if it is outside the map's list. If the chosen level is hidden by the filter, the object disappears from the map and a message says so: the view stays on your level. **⏪** undoes it.

A zone that touches several levels (a collapse between −1 and −2): draw it on the active level, then in its popup tick the other levels under **Also on levels** and tap **🏗️ Apply levels**. It is the same zone, with the same outline, shown on each of its levels: editing or deleting it acts everywhere, and a ⛔ zone blocks the route on each of them. Untick everything to bring it back to its single level. **⏪** undoes it.

A room whose floor rises from one level to the other (a sloping chamber): **⬛ Floor and relief → 🪜 Junction zone**, choose **from level … to level …** (the same window as for a junction), then draw the room: it is placed on both levels, with nothing to tick. Then draw a junction across it, from one level to the other: it gives the direction of the slope, and the route goes through it. As long as none crosses it, the zone's popup says so and offers **🪜 Draw the junction**: the junction trace starts with the zone's levels, you only place its points. In the popup, **From level** / **To level** and **🪜 Change the levels** edit them (**⏪** undoes). In the 3D view, the room's floor and ceiling follow the slope, and so do its pillars and the walls along the junction; without a junction, the floor stays flat. The junction zone has the colour, name and legend row of the junction trace: changing one changes the other, the **Junction** path filter hides it too, and it goes into the same exports. A zone ticked “Junction zone” in an earlier version becomes a junction zone when the map opens, losing nothing.

A junction has its own card, with its two levels (see below). No list on a layer object (🔄 Edit the layer first) or while a path is being drawn.

### 🪜 Drawing an inter-level junction

A junction links two levels at the real spot of the passage (stairs, slope, shaft, ladder):

1. **🛣️ Paths → 🪜 Inter-level junction**
2. Choose the **Start level** (your active level by default) and the **End level** (the route uses it both ways, but the first point you tap is on the start level), then **OK — Draw the junction**
3. Tap as many points as you like, then press **🪜** again to confirm

It appears in dotted magenta, with a dot at each end. **Without a junction, no route changes level.** Two staircases between the same levels = two junctions: the route takes the shorter one. It is erased like a path (🧹 Erase and correct).

**Its card**: tap a junction you drew (not while drawing) to open **🪜 Junction L0 ↔ L+1**: its **note** (💾 Save the note), the **Start (1st point)** and **End (last point)** lists with **🪜 Change the levels** (two different levels required; the route follows at once), and **🗑️ Delete**. **⏪** undoes each step. No 🔄 Convert: a junction stays a junction.

### ↕️ Stairs or shaft between levels (point)

A vertical passage **at a precise spot** (stairs, rung shaft, shaft without rungs) is placed as a point, with one of
the three types **Stairs between levels**, **Rung shaft between levels**, **Shaft without rungs between levels**
(group “↕️ Passages between levels” of the legend). The drawn junction stays for gentle slopes.

1. Place (or edit) the point and choose its type: the **↕️ Levels served** block appears
2. Tick the levels the passage connects (the point's own level is always ticked)
3. For each level, the app suggests the galleries within **5 m** (50 px on a map without scale, and it says so):
   **tick the one the passage opens onto**. Nothing is confirmed for you; a level with no nearby gallery is reported
4. Save

The point is shown on each of its levels. Its card lists its levels and connections, and draws them in dotted magenta
while it is open. **Routes only use confirmed connections.** The passage counts as **10 m per level for stairs, 20 m
for rungs**; if level depths are entered, the real depth difference is used. Guidance says “go down to level −1 **by
the ladder**”. A **shaft without rungs** is only used if you tick **🧗 Team equipped (rope)** in the Avoidances of the
route window.

🔒 These passages are **never** suggested as emergency exits nor counted as surface accesses in Rescue mode. A rung
shaft or service staircase **that reaches the surface** keeps its type (Open rung shaft, Open service staircase) and
can also tick several levels: it stays an exit.

### 📉 Level depth and height

On a map with **a single level**, this block is called **⛏️ Gallery depth and height** (button “Set the depth and height”), with two fields: the **floor** of the galleries below the surface, negative (-20 for 20 m), and their **height**. The floor is optional: leave it empty if you do not know it. Only the Subsurface tool uses it (terrain section, boreholes); routes, the 3D view and exports do not change.

Each column is explained under the table. Each level has its figures, in metres, set in **⚙️ Settings › Map › 📉 Levels: depth and height** (or at the bottom of the window of the **Lvl X** badge):

- **Floor**: its depth below the surface, in metres (negative goes down). Empty = not filled in; **None** = a level that is not a floor (an old survey stacked above, for instance).
- **Height**: the height of its galleries (otherwise 2 m). The 3D view and ⛏️ Mined volume use it.
- **Gap**: the thickness between the level's ceiling and the floor of the level above. **Negative** when the two levels interlock: −1.5 = the ceiling rises 1.5 m above the floor of the level above. Changing the gap moves this level **and the ones below it**.
- **Floor rock**: the thickness of rock under the level's floor (otherwise 2 m). It is only used where the floors do not give it, that is when the floor of this level or of the one below is not filled in: the 3D view uses it to place the level below, and a lowered floor that opens below goes through that thickness. When both floors are filled in, the field shows the gap of the level below and cannot be typed. Except when that gap is **negative** (interlocked levels): the field can be typed again and sets the thickness of the **slab** under the level's floor, where it passes over the level below in the 3D view; empty = 0.5 m.
- **Flooded**: the whole level is under water, held back by its rock faces. The route never enters it, and no shaft or stairway crosses it to go lower or higher; a start or an end placed on that level is refused with a message saying so. On the map, the level chip carries a small wave when you are on that level, so does its button in the levels window, and a message reminds you when you arrive; the map is not tinted. 📊 Check the plan tells how many galleries, POIs and links between levels it rules out. In the 3D view, the water rises to the ceiling over the whole level (under the slab of an interleaved level above, up to that slab): underwater view everywhere, bluish, the lamp reaches less far; the ceiling stays at its height, and water zones drawn on that level no longer change anything. From above, through a shaft or the hole of a lowered floor, you see the water at the bottom; climbing a stairway, your head comes out of the water as you pass the ceiling.

If two successive levels have figures that do not fit together (the floor of the upper level lower than the one below, two levels overlapping by at least the height of one of them, or a **negative gap**: the floor of a level goes below the ceiling of the one beneath), a ⚠️ warning shows under the table and the row is marked. Nothing is blocked: a negative gap can be intended. The 3D view does not separate these levels, it interlocks them (wherever either one has a gallery, it is open), at the same altitude at worst, never swapped. A forgotten negative gap makes levels blend together in 3D: check the figure.

The map creator suggests them in the Generator; what you correct here stays on your device and takes priority. **↺ Map values** goes back to the map's own. Filling in floors lengthens routes that use a shaft: their length is no longer measured flat.

### 🛠️ On the map creator's side

Multi-level mode, the level of each image layer and that of the elements in data layers are set by the map's creator in the Generator (see 🔭 Going further › 🏗️ Create or modify a map). On a map that has not enabled it, none of this appears; if enabled later, existing elements are on level 0.

---

## 📔 My outings and my data

### 💾 Automatic saving

Your annotations (points, paths, zones, structures, measurements) are saved on their own in the browser, on every change, **separately for each map**: coming back to a map you left brings back what you had left there.

When you reopen it (**▶️ Resume** on the home screen), a window sums up what was restored (“3 points · 1 path · 2 zones”) and offers **🗑️ Clear the session** (start this map from scratch) or **✓ Continue**. Esc or a click outside = Continue.

- The tracker's trail is not restored: restart tracking and reposition yourself.
- To keep a session aside, or move it to another device: **⬆️ Export → 💾 Full export** (see “⬆️ Save and share”).

### 📔 My logbook — the history of your outings

Automatic saving keeps a map's **state**; the **logbook** keeps its **history**: every time you use a map it becomes an **outing**, with its date, duration, distance covered, what you added, the trace of your movement (mini-map), the photos taken during the outing and a free note you can write whenever you like. Clearing a session does not touch outings already filed.

**Where to find it:** the **📔 My logbook** tile in the “🧰 Tools” card of the home screen, without loading a map. From a map: **📊 Session details** → **📔 Trip in progress** section, with the **📔 Start an outing**, **🏁 Close my trip** and **Refine track** buttons.

**🚶 Field trip or 🖥️ desk work?** The app tells them apart on its own:
- you **moved** (tracker, or a single **📍 I am here**) → **field trip**;
- you only **annotated without moving** → **desk work**, filed separately at the bottom of the logbook.

The logbook totals (outings, time, distance) only count field trips. The app got it wrong? Open the record → **Mark as field trip** (or **Mark as desk work**); the same 🚶 / 🖥️ buttons are in 📊 Session details. Your correction is never recalculated.

**When is an outing filed?**
- **Automatically**, when you leave the map: it is first **paused for 2 hours** (see “Resume” below), then filed if you covered **at least 50 m**, **or** worked **10 minutes** with at least one addition. Below that, nothing is kept: opening a map for 20 seconds does not clutter the logbook.
- **By hand**, with **🏁 Close my trip**: it is filed unconditionally and a new one starts. Handy to split a day into stages.

The **📔 Keep a logbook of my outings** switch is in **⚙️ Configuration** (home screen), on by default. Unticked, nothing opens on its own any more; you can still start an outing with **📔 Start an outing**.

#### 🏁 The distance when the pedometer saw nothing

With the phone in your pocket, the pedometer counts little. Each **📍 I am here** leaves a **timestamped marker**, and the app links these markers **by following the galleries** (not in a straight line): from A to C then from C to B, it counts A→C then C→B.

- During the outing, the figure is **cautious** (as the crow flies), so that “I am here” stays instant. The calculation through the galleries is done when the outing is filed: the distance **increases** at that moment. On a very large map, the app may keep the straight-line figure rather than freeze.
- **Refine track** runs this calculation whenever you want, and redraws the route in the record. On a very large map, the app warns that it will freeze for a few seconds and lets you decide.
- When you close the outing, the app asks **where you came out**: one click on the map and the last leg (after your last marker) enters the total. **Skip** if you are closing from home.
- If the pedometer measured between two markers, it is the one that counts, never both. A click on the map to correct your position, or crossing a link to another map, does not count as a journey.

The record tells you where the figure comes from:

| What it says | What it means |
|---|---|
| *of which 900 m calculated through the galleries between 6 markers* | Route rebuilt on your paths: reliable |
| *of which 900 m as the crow flies between 6 markers (not refined)* | Straight line: **underestimated**, sometimes by a lot |

> ⚠️ It is a **reconstruction**, not a survey: the app assumes the shortest route between two markers. Detours, dead ends and U-turns are underestimated. The redrawn route only appears in the record: your exports and the heatmap keep the trace actually recorded. Without any “I am here”, only the pedometer is left.

#### ⏱️ The duration of an outing

A **field trip** is counted **from start to finish**: phone in your pocket or app asleep, the time counts. Just below, the record gives the **time the app was open**: *3 h of outing for 12 min of app* means a pedometer that saw almost nothing. A **desk work** session keeps the usage time.

You forgot **🏁 Close my trip** when you came out? The app took the last moment it was active, often when the phone put it to sleep. Open the record → **✏️ Fix the end** and enter the real time: the duration is recalculated. The time the app was open does not change, and an end earlier than the start is refused.

#### 🔁 Interrupted outing: resume and merge

- **The phone closed the app** (a call, another app): if you come back to the same map within **45 minutes**, the outing **continues** instead of opening a new one. A message tells you so.
- **You open another map on the way**: your outing is **paused**. Come back to its map within **2 hours** and it resumes, counters and trace included; the time spent elsewhere counts in its duration. Tracking, however, stops when you change map: on resuming, the app offers **▶️ Restart tracking**.
- An outing you **closed yourself** is never resumed.

To join outings that were already split: **📔 My logbook → 🔗 Merge outings**, tick them (at least 2) → **Merge**. Durations, distances, steps and additions are added up; the duration runs from the start of the first to the end of the last; notes are stacked; photos and traces are combined; if a single piece was a field trip, the whole is.

> ⚠️ **Irreversible**: the original outings disappear. The app asks for confirmation.

#### 📖 The Stories tab

The logbook's second tab, **📖 Stories**, gathers the notes and PDFs of the **History Mode** of **all your maps, without loading any of them**: the note is shown formatted and can be **edited in place** (it is the same note as in the map), PDFs open (same viewer as History Mode), can be deleted (🗑️) or added (**➕ Add a PDF**). A PDF supplied in a map's ZIP appears here as soon as you have opened that map once.

**Good to know:** everything stays on your device; each outing can be deleted from its record; beyond **500 outings**, the oldest are deleted; the logbook travels with the profile export.

### 📊 Session statistics

At the top of **📊 Session details** (header of the screen, or the 📊 chip on mobile):

| Stat | Content |
|---|---|
| **Total** | Points + paths + zones + structures, with the breakdown by type |
| **Distance** | Combined length of the paths (in km beyond 1,000 m) |
| **Area** | Combined area of the zones (in ha beyond 10,000 m²) |
| **Photos** | Photos attached to points |
| **Duration** | Time elapsed since the map was opened |

On a multi-level map, a breakdown by level is added. **Copy** puts a text summary in the clipboard (for a message to your partner); **Export as TXT** downloads it.

### 👤 Profile

The **profile banner**, at the top of the home screen, shows your **avatar** (your photo, or your initial on a colour that stays the same as long as your nickname does), your **nickname** (editable) and one to three statistics. A tap opens the **👤 Profile** window: nickname, photo, **🖼️ Home wallpaper**, your **rank** and your **🏆 Achievements**.

#### 📊 Your statistics

- **Counters**: maps, sessions, favourites, session backups (10 at most per map, the oldest go), photos, and space taken by your MyKTAMap data.
- **📊 My maps**: a table, map by map, of points, paths and distance (in m or km if the map is calibrated), with a total. It fills in one map after another to spare memory. A map marked ⚠️ has not been opened yet: only its annotations are counted; open it once to complete its row.
- **📊 Breakdown by category**: pie charts across all maps (points by icon, paths, zones, structures by type). They show the original names of the types: a renaming done in a map's legend stays visible in that map's own statistics. Same rule as above: a map never opened only counts its annotations.
- **🏷️ Tag filter**, above the pie charts: one click keeps the maps carrying the tag, a second excludes them, a third resets; all the pie charts follow, and exclusion wins. The “Maps by tag” pie chart shows what you still have to tag. The filter resets each time you open the window.
- A custom type shown by an identifier (`cust-…`)? Open its map once, or tap **🔎 Find the names**: the app reads your maps without opening them one by one, after your consent; the names found are kept.
- **🎨 Home banner stats**: choose 1 to 3 stats among ⏱️ Total time, 💾 Storage and 🗺️ Plans visited, among others (by default: time and storage). The banner follows at once.

#### 📤 Exporting and importing your profile

In the Profile window, **📤 Export my profile** produces a file that carries everything to another device: map list and folders, preferences, favourites, sessions, backups, logbook, identity. You tick the sections; the estimated size is shown. The access code and the PIN are never exported.

- **History Mode PDFs**: unticked by default, because one map can carry up to 100 MB of them. Ticked, they are put back in place on import, with no duplicates if you import again.
- **Map archives**: tick the stored maps to take along (nothing is ticked by default); the export becomes a “full profile” `.zip` and the import attaches each archive to its map. Beyond about 50 MB on iPhone/iPad (500 MB elsewhere), the app asks for confirmation. If the browser deleted an archive, the export tells you which ones are missing. Maps in “re-select” mode are not listed: their ZIP is on your disk, not in the app.
- **An organisation's maps (☁️)**: neither they nor their sessions, photos, favourites or backups go into the file, and an imported profile restores none of them (the import summary says how many were ignored): you get them back by signing in to the organisation.

**📥 Import a profile** lets you choose the sections and the mode: **🔄 Merge** adds without overwriting (recommended), **♻️ Replace** first empties the ticked sections. In Merge, a map that already has its archive on the device keeps its own. Only the preferences an export produces are taken back: a file edited by hand cannot set any other setting. A reload of the app is offered at the end. On an installation that only offers its server's maps, profile import is refused (it could hide those maps); export remains possible.

---

## ⬆️ Save and share

Every export starts from the **⬆️ Export** group of the sidebar: it opens a tile launcher in four parts — **🖼️ Image**, **💾 Session**, **🗺️ Map** (🔄 Update the map, above), **🌍 External export**. Before sharing an image, a PDF or a KMZ, check that it reveals nothing sensitive (entrances, private site).

On iPhone and iPad, every exported file opens the share sheet (**Save to Files**, Mail, Messages…); elsewhere it is downloaded. When the export took a moment (archive, PDF, map image), a small **File ready** window shows up first: tap **Save** to open the share sheet.

### 📤 Exporting your session

**⬆️ Export → 💾 Session** offers two tiles:

- **💾 Full export** — the whole session in one file, to import again later: points, paths, zones, structures, measurements and tracker data (position, trail, timeline: replay works after re-import). `.json`, or `.zip` if you tick the photos. The **🛡️ Anonymize for public sharing** option replaces names with codes and removes the tracker data.
- **🎨 Advanced export** — you choose: points (by icon, including “no tag”), paths, zones and structures (by type), measurements, tracker (a counter shows what it holds). Output as a **📄 Single session file** that can be re-imported, or a **📦 Multi-file ZIP** (one per category).
- **🔎 Keep only** (at the top of both) — limits points, paths, zones and structures to a **period** (date of their last change) and, on a connected installation, to their author (**Created by**); a counter shows how many go out. On another account's ☁️ map, export is still possible but limited to **your** additions: “Created by” is set to you. Tracking, measurements and notes are exported as they are.

### 🖼️ Exporting as an image

**⬆️ Export → 🖼️ Image (PNG / JPEG)**, two modes:

- **⚡ Quick export** — everything visible (map, layers, annotations, tracker), as PNG at the original resolution. One click on **Download**.
- **🎨 Advanced export** — you tick the image layers, the data layers and your annotations (including **Precise points**, ticked at first: the map's gold dotted line and square, even from afar), and you set:
  - a **legend** placed on the map: position (one of the 4 corners, or 🎯 anywhere), style (Opaque / Semi-transparent / Watermark), size (Compact / Standard / Large), content (icons, paths, zones, tracker tag, the map's name, version, author and date); its labels can be customised;
  - the **format**: PNG, or JPEG (lighter);
  - the **resolution**: Original, ½ or ¼. The app pre-selects the largest that stays reasonable and shows the size and memory needed; on iPhone/iPad, impossible resolutions are greyed out, and when even ¼ is too large for the iPhone, a **📱 iPhone max** choice (the largest possible image) is selected by default; the size shown is the size of the image produced.
  - A preview updates live.

### 🖨️ Exporting as a printable PDF

**⬆️ Export → 🖨️ Printable PDF**: a PDF to print for the field, to send to someone without the app, or to archive.

- **Format**: A0 to A4, portrait or landscape (A4 landscape by default).
- **Content**: your annotations (including **precise points**, drawn as on the map), the map image and its layers, the data layers, a header (title and map information).
- **Quality**: Standard ×1 (A3/A4), High definition ×2 (A0/A1, heavier file), Draft ×0.5. A0/A1 at ×2 can take 30 to 60 seconds on mobile. If the image is larger than the device can produce, the resolution is reduced and the app tells you which one you get.
- **🗺️ Legend** placed in a corner (bottom-left by default), in three sizes and four styles: **Pro (white background)** for printing (default), Dark opaque, Dark semi-transparent, Subtle watermark. Its size follows the paper, not the map: text of about 6 pt on A4 (Compact), a little larger on A3 to A0, and the legend arranges itself in 1 to 4 columns to fit its corner (at most 30% of the map's width and 40% of its height in Compact); on a very busy map printed small on the page, it keeps text of at least 5 pt and may then exceed these limits. Its icons are those of the exported map; paths, zones and structures show all their types.

The PDF carries the line “Généré par MyKTAMap · CC BY-NC-SA 4.0 · myktamap.fr” and is named `<map>_<date>.pdf`.

### 🛰️ Exporting as a georeferenced GeoTIFF (GIS)

**⬆️ Export → 🖼️ Image → 🛰️ Georeferenced GeoTIFF (GIS)**: the map as a georeferenced image. Opened in **QGIS** (or any GIS), it lands in place by itself, with nothing to type again.

- **Content**: **Scan only** (the clean background, to draw over in a GIS) or **Scan + drawings** (like the image export: visible layers, points, paths, zones, structures).
- **Projection**: **Lambert 93** (the GIS reference in France, by default: sharpest image in a Lambert 93 project) or **WGS84** (latitude / longitude).
- **Resolution**: Original, ½ or ¼; the window states the size of the image produced. On a phone it is capped at 64 Mpx (for the full resolution of a large map, export from a computer); impossible choices are greyed out and a **Max** choice appears when needed.
- **The map must be calibrated** (GPS georeferencing, see “⚙️ Settings” or the KMZ export): otherwise the **Download** button stays greyed out and the window explains what to do.

The file is named `MyKTAMap_<map>_<date>_L93.tif` (or `_WGS84.tif`). A large map takes time: the button shows the progress.

The file contains its pyramids (reduced previews): the map stays readable when you zoom out in the GIS. For smooth rendering, in QGIS: Layer Properties › Symbology › Resampling “Bilinear” (or “Cubic”).

### 🌍 Exporting to another app (KMZ, GPX, GeoJSON)

**⬆️ Export → 🌍 External export** (**KMZ**, **GPX** or **GeoJSON** tile) produces:
- a **KMZ**: your map and annotations placed on the globe, for **Google Earth**, **OsmAnd**, **Locus** or **Avenza**;
- a **GPX**: points and paths, for TopoDroid, OsmAnd, Strava… and re-importable into MyKTAMap with its levels;
- a **GeoJSON**: your objects for **QGIS** or any GIS, with their type, label, name, level, note and colour.

**The map must be georeferenced**: two points whose GPS coordinates you know. The fields are pre-filled with the map's georeferencing (see “⚙️ Settings”) and are saved for this map. While you type, a **🌐 Corners preview** gives the position of the 4 corners, the scale, the rotation, and a **🔗 View center on Google Maps** link to check.

KMZ content:
- **🖼️ Map image**, with an adjustable **opacity** (60% by default) to see the satellite background through it. A very large image is reduced automatically; if that is impossible, the app asks you before exporting. For a **tiled** map, **Large images (Google Earth mobile)** (ticked by default) packs the map into a few large images — what Google Earth can display on a phone — with a **sharpness** of your choice: 1 image, 4 (default) or 16 (sharper, heavier). Unticked, the export keeps the tiles, sharp when zoomed, for Google Earth on a computer.
- **📍 Points** (by icon), **🛣️ Paths**, **⬛ Zones** and **🏛️ Structures** (by type), **🪜 Inter-level junctions**, **🗺️ Active route**, and on a multi-level map, the **🏗️ levels** to include (all by default, one folder per level).

So you can export only the shafts, or only the inaccessible zones. **Download** produces `MyKTAMap_<map>_<date>.kmz`.

> 💡 The projection is faithful on a regular map; a stretched or assembled map may drift at the edges. A **point C**, in the map's georeferencing, corrects this kind of distortion.

The **GeoJSON** uses the same boxes as the KMZ (points by icon, paths, zones and structures by type, junctions, route, levels), without the image. Choose the **projection**: **WGS84** (by default; the GeoJSON standard, for a website or a strict tool) or **Lambert 93** (the file ends in `_L93.geojson` and QGIS places it by itself).

---

## ⬇️ Load / Import

### 📥 Importing a file (session or GPX)

**⬇️ Load / Import** opens the file picker directly; the app recognises its type.

- **MyKTAMap session** (`.json`, or `.zip` with photos): it **replaces** your current session (points, tracks, zones, measurement); its photos, however, are **added** to yours, without deleting any. A preview shows what it holds; a backup of your current session is taken just before. **Import** to confirm, **Cancel** to change nothing.
- **GPX file** (TopoDroid, OsmAnd, Avenza, Strava, Garmin…): its points and paths **are added** to your session. The map must be georeferenced. A preview comes before the addition, and **Ctrl+Z** undoes it.

To change map, tap the **compass rose 🧭** (back to the home screen) or the **map title** in the top bar; your session is saved before the switch. Going back to the home screen **closes the map** to give its memory back to the device (tracking stops): **▶️ Resume** reopens it where you left it.

---

## ⚙️ My maps and settings

### 📚 Your map list

The home screen keeps every map you have loaded, from a server or from your device. Tapping the row loads the map.

| Symbol | Meaning |
|---|---|
| 🌐 | Map offered by the server |
| 💾 | ZIP map loaded from your device |
| ✅ | Map **stored in the app**: instant reload, even offline |
| 📁 | Map not stored: its ZIP must be re-selected at each load — the **💾** on its row stores it afterwards |
| 🔐 | Old “permanent access” entry: at the next re-selection, it becomes ✅ |

Storing is set in **⚙️ Configuration** (“💾 Store the map in the app on first load”, on by default).

**On each row:**
- **💾** (📁 map not stored): asks for its ZIP again, checks it is the same map and stores it, without opening it.
- **⭐** pins the map at the top of the list (click again to unpin).
- **ℹ️** opens the map's record: its information (version, author, size, mode, dates…), a local **✏️ display name** (40 characters, empty = original name), its **🏷️ Map tags** (comma-separated, 12 at most), the **Tiling for this map** for very large images that were not split, the **💾 Offline availability** of a server map, **Download the ZIP** (get back the archive kept in the app), and **🗑️ Remove from list**. Removing a map does not touch the ZIP on your disk, but deletes its stored archive, its session, its georeferencing, its photos and its backups; its history PDFs stay in 📔 My logbook → 📖 Stories, unless you tick their deletion.

**Above the list:**
- **🔎 Filter by name…** filters as you type.
- **🌐 Show site maps** hides or shows again the maps placed on the site (nothing is deleted, the choice is kept).
- As soon as a map carries a tag, **filter chips** appear: tap one or more to see only those maps.

> 🌐 A server's maps may arrive already tagged. As soon as you edit a map's tags, yours are the ones that count, even empty. To get the server's tags back, remove the map from the list: it will be rediscovered with them.

#### 📁 Sorting your maps into folders

To the right of “📚 My maps”, the **All | Folders** selector. In **Folders** mode, create your folders (➕), each with a colour shown as a dot in front of the map's name. A map is in one folder only; the others go to “Unsorted”.

- **Sorting**: **☑ Select** one or more maps then “Move to…”, or **drag** the row onto a folder (with the mouse, or with a finger after a long press).
- **⋮** on a folder: rename, colour, order, delete (its maps go back to Unsorted, no map is ever deleted).
- **📥 Keep all offline** (in ⋮, also on “Unsorted” for the maps it shows): brings the whole folder up to date on the device before going underground. Missing maps are downloaded, maps with a newer version are updated, maps already up to date are skipped (an imported, saved map is already there). One map at a time, with “3 / 7” and the current map; **⏹️ Stop** at any time. The app asks for confirmation only above an estimated 200 MB or on mobile data (when the browser can tell). If the app goes to the background or loses the network, the current map resumes when it comes back, without downloading again what is already stored. At the end, the summary lists the maps downloaded, updated, already up to date, and those that failed, with the reason.
- **🏷️ Tag rule** (in ⋮): the folder takes in by itself the maps carrying those tags. In All mode, ticked chips offer **📁 Create a folder from these tags**. Sorting by hand wins over a rule; the dot is **filled** for an explicit placement, **hollow** for a rule.
- Folders travel with your profile. A server may offer some: you can neither rename nor delete them, but you can put whatever you like in them. Importing several maps offers “Put in:”.

#### 💾 Making a server map available offline

A **stored** map already works offline. A **server** map does not: only what you displayed is kept, with no guarantee, and a large map may come back **full of holes**. In its **ℹ️** record, **💾 Offline availability** section, **⬇️ Make available offline** downloads everything (image, data, all tiles at all zoom levels) into a space that survives app updates.

| What you see | What it means |
|---|---|
| **Not downloaded** + ⬇️ | Only what you displayed is kept, with no guarantee |
| **✅ Available offline** + ↻ / 🗑️ | Everything is there; **↻ Update** replaces the download button |
| **⚠️ Incomplete download** + ⬇️ | Interrupted, or files cleared by the browser: complete it |
| **✅ Available, but some files could not be found** + ↻ | The server did not provide some files; the app lists them, the map stays usable |

When the record opens, the app checks whether the server has changed: **⚠️ Update available**, **✓ Up to date**, or **Cannot check** (offline). It never says “up to date” without having checked, and if the browser has cleaned up, it offers the download again.

### ⚙️ Configuration (home screen) — the whole app

The **⚙️** button at the top of the home screen opens **⚙️ Configuration**: the settings that apply to **all your maps**, sorted into five tabs — at the bottom of the window on a phone, on the left on a tablet, a computer and a phone held sideways. The window reopens on the last tab you viewed, as long as the app stays open.

- **Display**:
  - **Language**: Français, English, Español. It applies at once, guide and tutorial included; the flag in the 📖 Documentation window changes the language of the guide only. It can also be chosen on the unlock screen, and is kept in incognito mode;
  - **☀️ Light theme**;
  - **📱 Keep screen on** while the app is open. The tracker also offers to turn it on when it starts;
  - **❓ Help button inside windows** (on): a ❓ in the title of windows that have a help page, which opens the right page directly;
  - **🔔 Notifications**: **All**, **Essential** (default: no more messages confirming something you just did) or **Silence** (only what matters: low battery, sensor refused, errors). Server alerts and windows waiting for a decision are never muted;
  - **🪟 Anchor tool panels to their button**: the Paths, Zones and Structures panels open next to their button instead of centred (comfortable on a large screen, not recommended on a phone);
  - **Open cards in a window**: the card of a point, path, zone or structure opens in a window in the middle of the screen, like the Tracker one, with the app blurred behind, instead of a bubble on the map; it scrolls inside the window, the same buttons work there, **✕**, Esc or tapping outside closes it, and the map does not move behind. As long as you leave it alone, it follows the device: ticked on a phone (touch screen less than 900 px wide), unticked on a computer or a tablet in landscape; your choice is kept on this device.
- **Map**:
  - **📐 Scale icon size with zoom** (on by default): on the plan, and also in the Map view and the home screen OSM map;
  - **Line thickness**: a slider from ×0.75 to ×2 (×1 at first) thickens or thins paths, quarry faces, line walls, support arches and the route, on the plan, the home OSM widget and the Map view, on top of the thinning when zooming out; pillar outlines and PNG, PDF and KMZ exports do not change. A setting of this device, never exported;
  - **➕ Zoom +/− buttons on maps and in 3D**: shows the + and − buttons on the plan, the home OSM widget and the Map view, and in the edit view of the 🧊 3D view the + / − and ▲ ▼ (tilt) buttons. Off by default: zoom with your fingers (pinch), the mouse wheel or the keyboard; the 3D ⌖ stays;
  - **Lock map rotation**: two fingers and Shift + wheel no longer turn the plan map, the home OSM widget or the Map view; turning it on puts open maps back straight. Useful on slow devices. Off by default. The tracker's 🔃 Oriented map still turns, and the 🧊 3D view keeps its gestures;
  - **🧲 Snap while drawing** and its distance: a click close to an existing point snaps onto it, so that your galleries really join.
- **Options**:
  - **Replay**, **Heatmap**, **battery** and **vibration**, all off by default: see “🔭 Going further”;
  - **📔 Keep a logbook of my outings** (on, see “📔 My logbook”);
  - **💾 Store the map in the app on first load** (on);
  - **📚 Site maps**: **🚫 Don't load the site's maps on startup**, if you only use your own maps (after a reload, they disappear from the list and the statistics);
  - **Add-ons**: the modules shipped with the app, launched from the 3D view. Untick one to remove it from the list on this device.
- **Privacy**:
  - **🕵️ Incognito mode**: it opens a new window where nothing is saved (not available on an installation linked to a database, whose server records what you do);
  - **🔐 Local access code** (PIN, Face ID): see “🔭 Going further”;
  - **🔒 Privacy & Audit**: **📋 View the network log**, **📖 What does the app do on the network?** and the **Basemaps** box (see “🔴 Important warnings”) — the app sends none of your data; the only outside sites it contacts are those of the Map view's background (OpenStreetMap, or the IGN), which this box turns off, and those of the Subsurface tool, which has its own box, **Subsurface tool**.
- **System**:
  - **🛠️ Developer Mode**: verbose logs to copy when reporting a problem, plus technical tools — see “🔭 Going further”;
  - **📊 View memory state**: what the app takes up on your device, including the **local storage** gauge (about 5 MB per site depending on the browser; when full, a changed setting only lasts until the app is closed, Internet access you never chose stays off, and the gauge says what to free), with **📋 Copy the report** to report a problem;
  - **🔧 Troubleshooting**: a window that lists, from the gentlest to the most radical, **🔄 Force the update**, **🔧 Open the Kill SW tool** (SW = *Service Worker*, the part of the app that keeps it stored for offline use) and **💥 Reset everything** — see “🔧 Troubleshooting”.

### ⚙️ Settings (in map mode) — this map

The **⚙️ Settings** button in the sidebar opens the settings of the **open map**, sorted into five tabs like ⚙️ Configuration. Every block or box states its scope: **📍 this map**, **🌍 all maps**, or this device only.

#### ✓ Everything is saved as you change it

No Apply button: every field is saved at once (a green flash confirms it). An out-of-range value turns red, the message gives the bounds and the previous value stays. Close it whenever you like (**✕**, **Esc** or a tap outside): nothing is lost.

- **Map**:
  - **Scale**, with **🎯** to calibrate it (see below);
  - **🧭 North calibration**, if the top of the map is not North: an angle, or **📐 Calibrate (2 clicks)** (South then North on the map), **↺ Reset** to go back to 0. The compass always shows true North;
  - **🌐 GPS georeferencing**: its state is shown (not georeferenced, points A and B, A, B and C, B estimated) and **🌐 Open georeferencing…** opens its window. For points A and B: **🔍 Search a point** or **📍 Click on map** fills in the position on the map, then you paste the GPS coordinates in Google Maps format (`48.856600, 2.352200`). Pick them **far** from each other. **Estimate B** deduces B from A, the scale and North: an estimate, to be checked in the Map view. The **📐 Point C (optional)**, far from the A-B line, corrects a distorted map (stretched assembly) for the Map view, the exports and Rescue Mode. **💾 Save calibration** / **🗑️ Clear**. Below the points, the window shows the **accuracy at the corners** of the saved calibration: “Exact projection” for any calibration made today; “Approximate projection, ± X m” for a map calibrated earlier (the old calculation drifts by 2 to 3 m on a 1 km map, up to 20 m on 6 km). The **Recalibrate to exact projection** button fixes that map: it first tells you how far the map and its objects will move, without touching the calibration points. Nothing changes until you confirm, and saving the same calibration again does not alter it. This georeferencing is used by the Map view, the KMZ, GPX, GeoJSON and GeoTIFF exports and GPX import. Saved here, it replaces the map's own on this device, right away (OpenStreetMap background, Rescue mode) and every time the map opens, and **🔄 Update the map** writes it into the new map; a map regenerated elsewhere with another calibration does not replace it (**Clear** to go back to the map's);
  - **Surveyed reference points**: below georeferencing, opens the list of GPS positions recorded from popups (count in brackets), described in “📍 Surveyed reference points”;
  - **📉 Levels: depth and height**: the window that sets the depth of each level and the height of its galleries (on a single-level map: **⛏️ Gallery depth and height**).
- **Tracker**:
  - **🧭 Tracker start position**: X/Y, **🔍 Pick via a point** or **📍 Click on the map**. Changing the start restarts tracking from there (the current trail is cleared);
  - **Tracker settings**: opens the tracker settings window (steps, calibration, smart navigation, settings being tested), described in “⚙️ Tracker settings”. It also opens from the **⚙️ Settings** tile of the Tracker menu.
- **Display**:
  - **🎨 Background under the map** *(this map)*: black, white or neutral grey under the transparent parts of the map (default: the one the map suggests, otherwise per theme); the image export uses it;
  - **⚪ Show circles at intersections** *(this map)*;
  - **🏗️ Show every level at launch** *(this map, multi-level only)*;
  - **📱 Keep screen on** *(all maps)*;
  - **🕹️ Classic pad in the 3D view** *(this device only)*: on a phone, the ▲ ▼ ◀ ▶ ↶ ↷ buttons instead of the joystick;
  - **🎤 Voice commands (BETA)** *(all maps)*: a 🎤 button to drive the app by voice, say “help” for the list of commands; available in French only: the button only appears when the app is in French. Your voice is recognised by your browser's service (Google, Apple), Internet required; switched off, nothing is sent. An option your browser does not support stays visible, greyed out, with the reason;
  - **Enable presentation mode** (full screen with no interface; **F** key on PC; exit with **F**, **Esc** or the floating ✕).
- **Options**:
  - **🧩 Optional features** *(all maps)*: the same boxes as in ⚙️ Configuration;
  - **🕵️ Incognito mode**. The rest of your privacy is set in ⚙️ Configuration on the home screen;
  - **🏠 Set from the home screen** shows the ⚙️ Configuration settings read-only, with a button to go there (your session is kept).
- **System**:
  - **🚀 ULTRA mode** for large maps that crash the phone (see “🔭 Going further”);
  - the map's **performance mode**, read-only;
  - **↺ Default values**, at the very bottom (after confirmation): puts this map back to its original values (scale, start, circles, North) and moves tracking back to the start. The tracker settings (steps, smart navigation) are not touched: they have their own button in the Tracker settings window. The home screen settings do not change.

#### 🎯 Calibrating the scale

The app shows 100 m where you know there are 150?

1. Measure the distance with **📐**.
2. **⚙️ Settings → 🎯** next to the scale.
3. Enter the displayed distance (100) and the real distance (150): the new scale is shown.
4. **Apply**: it is saved at once.

The longer the measured distance, the more accurate the result.

---

## 📚 Help and documentation

### 🎓 Replaying the tutorial

The welcome tutorial can be replayed at any time: **📖 Documentation** → **🎓** button in the title row, next to the language selector.

### 🔎 Searching the documentation

At the top of the 📖 window, the **🔎 Search** field searches the whole text: results are highlighted, **Enter** or ↓ goes to the next one, the counter shows “i / n” and the table of contents fades the parts without a match. Accents do not matter: “reglages” finds “Réglages”. The search in the **❓ Help** window (📚 group) looks through the titles and content of the help pages.

### 🤖 AI Help

In **📖 Documentation**, the **🤖** button (title row) downloads a `.md` file describing everything the app does: this guide, an FAQ and instructions for the AI.

1. **📥 Download the context (.md)**.
2. Open the conversational AI of your choice (ChatGPT, Claude, Gemini, Le Chat…) and attach the file at the start of the conversation.
3. Ask your questions: *“How do I add a point?”*, *“My map crashes, why?”*.

The file only contains the documentation, none of your data: you can share it. The AI itself may be paid, depending on the service.

---

## 🔧 Troubleshooting

### 💥 The app stops abruptly

On a phone, the system closes apps that use too much memory. At the next launch, a red window **“WARNING — ABRUPT SHUTDOWN DETECTED”** explains it. To keep it from happening again:
- close other apps and unneeded tabs;
- turn on **🚀 ULTRA mode** for this map (**⚙️ Settings → System**);
- export your session regularly;
- if it keeps happening on the same map, the map must be **split when it is generated**: ask its creator.

### ⚠️ A map does not load

A **“⚠️ Plan not found”** window means its data is no longer reachable: browser cleared or storage full, list imported from another device without the ZIPs, browser change, map removed from the server. Three choices:
- **🔄 Retry** (server map temporarily unreachable);
- **📁 Re-select the ZIP** (local map): if it was stored, it is stored again;
- **🗑️ Remove from list**, if you no longer have the map.

A ZIP refused when loading is probably incomplete or damaged: ask its creator for it again. A map may also have been **revoked** by its author: see “🔭 Going further → 🛡️ Revoked plans”.

### 🔍 The map image is blurry

On a very large map that was not split, the app shrinks the image so it fits in memory. For a sharp image, the map must be split when it is generated: ask its creator.

### 🧭 The tracker drifts too fast

Reposition yourself often (**📍 I am here**), check the scale (🎯 above) and the step length (**🧭 Tracker → ⚙️ Settings → Steps**).

### 🔘 A mode stays active

Tap the active button (in green) again to turn it off.

### 🔑 The password is refused

On first launch, MyKTAMap presents the app, then lets you **Enter**: no code is asked. Only an installation with its own password (association, club) asks for one, in the **Access code** field at the top of the presentation: **that password** is the one you need, and a pro licence does not replace it. If the installation changes it, the app asks for it again at the next start; offline, your access stays valid.

### 🔄 The app does not update, or stays stuck

In this order, keeping your data:
1. **⚙️ Configuration → 🔧 Troubleshooting → 🔄 Force the update**: downloads the app again without touching your maps, sessions, preferences or codes. A connection is needed.
2. If the app stays stuck (blank page, unformatted home screen): check your connection (turn off your VPN, change network), then **⚙️ Configuration → 🔧 Troubleshooting → 🔧 Open the Kill SW tool**.
3. If the app does not even open: open the **rescue page** in a private tab of the browser (not the installed app): **https://myktamap.fr/killsw.html** (its address is also shown at the bottom of the 🔧 Troubleshooting window). It clears the app's cache **without touching your data** (maps, sessions, photos) and offers **🚀 Reload the app**.

These tools delete **no** data (stored maps, sessions, photos, logbook, preferences). As a precaution, **📤 Export my profile** first.

**The app asks for the terms of use every time it opens**, or shows “Data not saved”: your browser refuses to save the site's data. In Chrome: padlock left of the address › **Site settings** › allow **Cookies and site data** (or Settings › Site settings); or free up space on the device. Then reopen the app. As long as it is refused, the app stays usable, but nothing is kept from one opening to the next.

### 💥 Reset everything

**⚙️ Configuration → 🔧 Troubleshooting → 💥 Reset everything** puts the app back as on a first launch. **Irreversible**: it deletes your map list and their archives, your sessions and their backups, the photos, the logbook and history PDFs, your profile (rank, achievements, avatar, wallpaper), Rescue Mode scenarios, your preferences, your PIN, and the app itself (to be downloaded again).

- The first window offers **📤 Export my profile first**.
- If your installation has its own password, it warns you that it will be **asked again at restart**: make sure you know it before confirming. Otherwise, the app will show the **Welcome** screen again.
- Two confirmations are required. Do it **with a connection**: if you are offline, a red window warns you that the app will be unusable until the network is back.

Not to be confused with **↺ Default values** in ⚙️ Settings, which only touches the settings of the open map.

### ✉️ Problem not solved

Write to **contact@myktamap.fr**: what you were doing, your phone and browser, and a screenshot if possible (the **📊 View memory state** report helps too).

---

## 🔭 Going further

This chapter gathers what you don't need every day: the **features that are off by default** (turn them on if they help you), the **Rescue Mode**, the tools **for map creators**, then **hosting and administration** (server, pro license, revoked maps, diagnostic logs).

### 🧩 Optional features

Four secondary features are **off by default**, to keep the app light. You turn them on in the home screen's **⚙️ Configuration**, **Options** tab, or in **⚙️ Settings** once a map is open: it is the same setting, and it applies to **every map**.

| Option | What it adds |
|---|---|
| **🎬 Tracker replay** | The 🎬 tile in the 🧭 Tracker menu: replay your tracking session |
| **🔥 Heatmap** | The 🔥 tile in the 🧭 Tracker menu: a map of how often each place is walked through |
| **🔋 Battery level** | The remaining charge at the top of the screen, and an alert at 20%, 10% and 5% |
| **📳 Haptic vibration** | A short vibration that confirms some actions |

> ⚡ Replay and Heatmap appear or disappear the next time you open the 🧭 Tracker menu. The battery setting takes effect at the **next launch** of the app.

#### ⛔ "Sensor refused"

If battery or vibration is **greyed out** with "Sensor refused by iOS" or "by this device", **your system does not give that sensor to web pages**. Apple provides neither vibration nor battery level to a website, even one installed as an app.

#### 🎬 Tracker replay

The **🎬** tile in the **🧭 Tracker** menu opens a full-screen window that **replays your tracking session**: the yellow marker walks your route again and the trail grows as it goes.

- **Controls**: time slider, ⏮️ ▶️ ⏸️ ⏭️, speed from 0.5× to 10×. On ▶️, the window shrinks to the bottom of the screen so you can see the map (the **⛶** button switches back).
- **Keyboard**: Space = play / pause · ← → = back / forward one second · Esc = close.
- **📤 Export CSV**: a time-stamped table of positions (start, every step, every recalibration, and the level on a multi-level map), readable in a spreadsheet.
- A recalibration is a jump: no line is drawn between the old and the new position.
- The replayed session is **not kept**: it starts from zero when you reload the app or change map.

#### 🔥 Heatmap

The **🔥 Heatmap** tile in the **🧭 Tracker** menu colours the map by how often places are visited: **red = busy, blue = rarely explored**. The scale adapts to the map by itself.

- **Sources** (combinable): the tracker route, your session points, paths, zones and structures, and the map's data. Recalibrations, starts and pauses longer than 5 min produce no heat.
- **Radius** and **Intensity** are adjusted live: if everything is pale, raise the intensity; if everything is red, lower it.
- On a **multi-level map**, a **🏗️ Levels to include** row lets you keep only some of them (visible levels are pre-ticked): handy for comparing two floors.
- Uses: spotting the routes that are really used, or the under-mapped sectors to revisit in the field.

The heatmap is **purely visual**: it changes neither the map, nor your annotations, nor the exports. Close the window to hide it.

> 🚑 The **Rescue Mode** keeps its own activity heatmap, whether this option is ticked or not.

#### 🔋 Battery level

The indicator appears at the top of the screen (`⚡ 78%` while charging, `🪫 23%` while discharging, colour depending on level) and in the **XL emergency display**.

| Level | Alert |
|---|---|
| 20% | Message: consider Performance ULTRA mode to save power |
| 10% | Message: enable ULTRA and consider stopping the tracker, whose sensors are power-hungry |
| 5% | Red window **🪫 Critical battery**: save your session, note your position, consider heading back up |

Each alert shows **only once** per discharge; they reset when you put the phone back on charge.

Only **Chrome, Edge and Samsung Internet** give the battery level to web pages. On **Safari (iPhone, iPad, Mac)** and **Firefox**, the indicator stays hidden, including in the XL emergency display.

#### 📳 Haptic vibration

A short vibration confirms actions: itinerary step reached, recalibration, step validated, Rescue Mode alerts (team running late, missing members).

> 🚨 **Survival alerts always vibrate**, even with the option off: emergency exit found or not found, critical alert broadcast.

On iPhone, the option is greyed out (see "Sensor refused" above).

### 🧭 Smart navigation

The tracker estimates your position from **your steps and the compass**, which **drifts** over time. If your map contains **gallery paths**, smart navigation continuously snaps your position **onto the nearest gallery**.

**Turning it on**: **🧭 Tracker** → **⚙️ Settings** → **Navigation** → **🧭 Snap position to paths**. **Off by default**, and set **for each map**: it depends on how good that map's paths are.

- As you walk, your position follows the gallery; at a **junction**, the app picks the branch that matches your walking direction.
- On a map with several levels, crossing a drawn passage between two levels (junction) changes the level shown by itself; a message says so.
- If you leave the drawn galleries, the tracker goes back to classic mode, then snaps again as soon as you come back near a path.
- On a map without paths, the option has no effect.
- Two expert settings come with it: the **lateral tolerance** (distance from the path before letting go) and the **heading weight** at junctions. If something goes wrong, put them back to their defaults.

> 💡 **Manual recalibration (📍)** remains your best ally: as soon as you recognise a landmark, recalibrate, and smart navigation starts again from a sound base.

### 🗺️ "Oriented map" — the map turns with you

In the 🧭 Tracker menu, the **🔃 Oriented map** tile makes **the map rotate** while tracking, so that your walking direction always points to the top of the screen, like a car GPS.

- **Off by default**; your choice is remembered on this device.
- The map only turns **while tracking** and straightens up when the tracker stops.
- It **follows you**: if you move it by hand, a **🎯 Recenter** button brings you back to your position.
- Text stays readable: measurements and point cards do not turn with the map.
- The map straightens up as soon as you pick a tool that needs clicks (measure, drawing, recalibration) or open a full-screen mode.

⚠️ The rotation follows your compass: **near large metal masses** (rails, reinforcement bars), it can become approximate, like the rest of the tracker.

### 🔐 Local access code (PIN / Face ID)

Lock the app at every startup with a 4 to 6 digit code, or **Face ID / Touch ID / fingerprint / Windows Hello** if your device supports it. Everything stays on the device: nothing is sent over the Internet, and **no recovery is possible if you forget it**.

> ⚠️ **This is a usage barrier, not encryption.** It prevents opening the app normally, but your photos and sessions remain readable in the browser by someone who knows how.

**Turning it on**: from the home screen, **⚙️ Configuration** → **🔐 Local access code** → **🔐 Enable access code**. Choose your code, confirm it, then accept biometrics if offered. **Write your code down** somewhere safe.

**At startup**, the lock screen follows the splash screen: biometrics start on their own (you can cancel and type your code instead), otherwise you type your code. To lock it again, close the app completely (or reload the page): the code is asked for at the next opening.

**Changing or disabling**: same section, **✏️ Change code** or **🔓 Disable**, after confirming with biometrics or the current code.

**5 wrong codes in a row** lock the app **temporarily**: 10 min, then 1 h, 6 h and 24 h with each new series. A countdown is shown and the keypad comes back by itself when the delay is over; a correct code resets everything. Failed biometric attempts do not count. A forgotten code cannot be recovered: only clearing the site's data in the browser settings lifts the lock, and it erases everything (maps, sessions, logbook).

### 🚑 Rescue mode — coordinating a search

> **Who it's for**: whoever organizes the search for a person missing underground, and the teams who go down to look for them.
>
> **When**: someone else is lost. If *you* are the one who's lost, use ⛑️ I'm lost.
>
> **Prerequisites**: the **same map** on every phone, available **offline** — there is no network underground.
>
> **Connected installation**: teams are linked to **accounts** (leader ★), the operation is **triggered** (alert on every phone, “Join my post”) and the board is shared step by step — what is ticked underground is sent when the network returns. Phone and radio remain the official channel.
>
> **Prepare it in advance**: set up one or two scenarios on your usual maps before any incident. On the day, the app has to be ready in 30 seconds.

To open it: **🧭 Tracker** menu → at the bottom, on a red background, **🚑 Rescue mode — Search plans (teams + zones)**.

#### 🧭 How it's organized

Three roles, each on their own phone:

| Role | Who | What they do |
|---|---|---|
| 👤 **Surface operator** | the command post, on the surface | prepares the scenario, follows every team, logs everything, gathers the reports |
| 🚨 **Field team** | each team that goes down | follows its route step by step, notes what it sees |
| 🚑 **Free rescuer** | a reinforcement with no assigned team | takes timestamped notes, without a route |

The cycle: **prepare** the scenario → **hand it over** to the teams before going down → **follow** the operation → **close** it and write the report.

#### 🧰 1. Preparing a scenario

##### 📝 Creating a scenario

- **➕ New scenario**: a name, the time of the incident and context notes (optional).
- **From ⛑️ I'm lost**: the **🚑 Start a rescue plan (teams + zones)** button creates a ready-made scenario — last known position, uncertainty zone (circle on the map), incident time and inferred notes. You must first have set a last known position there.
- **🗐 Duplicate** clones a scenario so you can test another hypothesis ("went east" / "went south") without touching the original.
- **10 scenarios per map** at most: beyond that, the oldest one is deleted. Never a scenario in progress, the one you have open, the most recent one, or a finished operation whose report has not yet left the phone.

A scenario is edited in three blocks: **📝 Incident context**, **🚨 Teams**, **📤 Export this scenario**. In the context block, **🔍 Analysis tools → 🔥 Show the activity heatmap** shows where activity has been recorded (tracking, points, paths): if the missing person used MyKTAMap and sent you their session, you can see where they went.

##### 👥 Teams

**➕ Add a team**, then on its card:

- **Name** (leave empty: Alpha, Bravo, Charlie…) and **🎨 Colour**, from 10 fixed colours;
- **👥 Members** (separated by commas), **👤 Leader**, **Headcount** — the headcount is what lets you count who is back at the return. Left empty, it equals the number of named members (or, on a connected installation, of linked accounts if there are more); the line below says where the figure comes from and warns if your entry is lower. Enter it when people go down without an account or a name;
- **Mandatory return**: a time set by the leader (light autonomy, shift change); it takes precedence over the estimated duration for late alerts;
- reference **Level** on a multi-level map (or "No level" if the team changes floors);
- **📍 Surface GPS** (optional, see § 4).

**🧹 Split into sectors** divides all the plan's galleries into sectors of similar length, each in one piece (a sector can go from one level to another through a shaft), and creates a "Sector N" team for each: its zone, the nearest **open access** as entry and exit, and a **full sweep** route already computed. Choose the number of sectors (6 by default); existing teams are not touched. The summary gives the sectors' length, the galleries connected to no access, and warns you if the plan has only one tagged open access (every team starts from it) or none (set the entries by hand).

On a multi-level map, **🏗️ Auto: 1 team per level** creates one team for each level that contains something. Teams can be collapsed (▾/▸, "▸ Collapse all") to keep the list readable.

##### 🗺️ Route, zone and itinerary

- **🗺️ Route**: tap **Entry**, **➕ Add an intermediate step**, then **Exit**. For each point: your map's **⭐ favorites** in one tap, the search, or **📍 Click on the map** (the point snaps to the nearest POI — point of interest of the map). Tapping a POI takes it as the point, without opening its card. Same entry and same exit = loop. From the app's search, the 📌 button assigns a point to a team in two taps.
- **⬛ Define zone**: either a **polygon** (one tap per vertex, double-tap to close), or a **selection of paths** (tap each gallery, tap again to remove it). The other teams' zones are shown dotted so you can align the boundaries. A gallery from the map is found identically on every phone that has this map; a path added by hand on a single device exists only on that device. On a multi-level map, the zone applies **to the level where you drew it** — tick "Zone on all levels" to extend it.
- **✨ Zone POIs** adds every point in the zone as steps, from nearest to farthest from the entry. If the zone holds several types of points, a window lists them with their count: untick those not to take as steps (for example plaques by the hundred). Your choice applies to every team of the scenario.
- **🧹 Route**: **Shortest path through the stops** (the classic calculation below), **Full sweep of the zone** — a circuit that goes along **every** gallery of the zone, dead ends included (there and back) —, or **Backbone** — every gallery except dead ends, for a quick reconnaissance before the search. The shortest path skips loops: with it, a third of a sector's galleries can stay unvisited. In a sweep, your steps stay, put back in the order the circuit reaches them; during **🧭 Follow my route**, a detour makes you **rejoin the circuit** where you were, without shortening it.
- **🗺️ Calc. route** computes the path through the galleries, from entry to exit via the steps, with distance and duration. It **avoids the other teams' steps and zones**; if it can't, it says so. It also lists **the steps more than 25 m from a gallery**: fix them before going down. Finally, it warns you when galleries on another level run under the zone without any route going down to them.
- **⏱️ Estimated durations** (settings specific to the scenario, sent along with it): **approach speed** outside the zone (3 km/h by default), **search speed** inside the zone (1.5 km/h), **pause per step** (0) and **red alert after** (30 min late).
- **🗺️ Show on map** displays the zones, entries, exits and routes of every team, each in its own colour.

##### 📊 Checking coverage

The **📊 Coverage** block gives, per level: the length of galleries, the share **in a zone**, the share **on a route** and the length assigned to two teams. Only the "on a route" share will actually be searched: 86 % of galleries in a zone can mean only 24 % on a route. It also lists the POIs inside a team's zone but off its route, and those visited by several teams. **🗺️ Highlight galleries off every route** shows them in red on the displayed level, to prepare the next phase. It is a reading aid: nothing is assigned automatically.

##### 📋 Several phases

An operation can run in phases, with a debrief between each — for example, phase 1: one team sweeps the main passages; phase 2: several teams search the chambers that were reported. If you don't need them, ignore them: a scenario always has one phase, and the phase buttons only appear once there are two.

In **📋 Phases**, **➕ Add a phase**: a name, then tick the **participating teams**. Teams are defined once for the whole scenario; the same team can take part in several phases. ✏️ renames or changes the teams; 🗑️ deletes, except the last phase, the active phase or a phase that has already started. During the operation, an amber badge at the top of the views shows the active phase and its rank.

#### 📤 2. Handing over before going down

- **📤 Export .mkmsec.json**: send this file to each team (messaging app, email, cable). On their phone, the team opens 🚑 Rescue mode → **📥 Import a plan**, checks the preview, then **✓ Import this scenario** — or, quicker, drops the file on **📦 Add a map** on the home screen: the app opens the right map, shows the preview, then offers to launch as “Team”. The import keeps the link with the command post: that is what will let the operator accept the team's report. If the scenario is already on the phone, choose **Replace** (recommended: keeps the link, but erases the operation entries already made on that phone) rather than **Import as a copy** (the report from that copy will be refused). The preview warns you if the file comes from another map or another version of the map.
- ⚠️ **After an app update, re-import the scenario on every phone before the operation**: otherwise the command post may fail to merge the reports.
- **Offline**: at launch, the app warns you if the map is not fully available offline on the device; download it from **ℹ️ Map info** before going down. The surface map (Map view) needs a network: note the exit coordinates before going down.
- **📄 PDF export (1 page/team)**: one sheet per team, to print or keep on the phone — context, members, leader and headcount, mandatory return, mission, map of the zone (at the map's full resolution: gallery names stay readable even on a large map), steps, **route sheet** junction by junction (level changes included, if the route has been computed) and an "Observations" box to fill in with a pen.
- **🌍 Geolocated KMZ export**: the scenario for Google Earth, OsmAnd or Avenza — one folder per team (points, zone, route) over the map as background. Missing routes are computed before the export, and MyKTAMap reads this KMZ back along with the scenario. The map must be calibrated with two GPS points (**⚙️ Settings › GPS georeferencing**, or **⬆️ Export → KMZ**).

#### 🔦 3. In the field

##### 🚀 Launching and choosing your role

**🚀 Launch the rescue plan** (banner at the top of the scenario), then choose your role: 👤 Surface operator, 🚨 Field team (and which one), or 🚑 Free rescuer. You can change role later without losing what has been entered.

In the team role, you are **placed at your team's entry** — automatically if your position had not been confirmed yet, otherwise the app offers it ("Place me at the entry" / "Keep my position"). A single message sums up the launch.

Closing the window removes nothing: your zone and your route stay on the map (a team sees its own, the operator sees all of them), even after a reload. At the bottom of the screen, the **🚑 Rescue · Alpha · 3/8 ›** badge reminds you that the operation is running; tapping it takes you back to the steps to validate. **⏸️ Pause** freezes the timer, **▶️ Resume** restarts it: paused time is not counted.

##### 🚨 Team side

The view shows your route step by step (Entry, 1…N, Exit — the same number everywhere). At each step, **📝 observations** (saved automatically) and a **status**:

| Status | When |
|---|---|
| • Pending | not dealt with yet |
| 🟢 All clear | nothing to report |
| 🟡 Suspicious | unusual traces, noise or smell |
| ⬛ Blocked | passage impassable (collapse, water) |
| 🔵 Clue | object or trace found |
| 🟠 Help requested | people or equipment needed |
| 🟣 Forced turnaround | route abandoned, early return |
| 🚨 **Casualty found** | absolute emergency: flashing red card on the operator's side |
| ⚪ Passed, not reported | set by the app when you move on to the next step without choosing a status — a skipped step is not a searched step |

- **📸 Photo**: up to 5 per step, camera or gallery; tap a thumbnail to enlarge it.
- **Validating a step resets your position onto it** (with All clear, Suspicious, Clue, Help requested or Casualty found): without asking under 30 m, with a question beyond that. Never with Blocked or Forced turnaround: you didn't get there.
- **🧭 Follow my route (step-by-step guidance)** turns the route into a guided itinerary: the "In 40 m, turn left" banner, the route sheet and the 🔆 XL display lead you from step to step, and 🧭 tracking starts. Validated steps are ticked off; if you stray, **Recalculate** sets off again towards the next unfinished step, still avoiding the other teams' zones. When you reach a step, a message and a vibration alert you, and the 🚑 badge opens that step. The team's route must have been computed.
- Three shortcuts if something goes wrong: **🚪 Emergency exit**, **🔆 XL display**, **⛑️ I'm lost**.
- **▶️ Departure** records your departure time (otherwise, the launch time); **✅ Back** stops the clock when you come up.

##### 👤 Operator side

- At the top: **"X deployed · Y underground · Z missing at return"**. At launch, the app flags teams with no headcount: when they come back, nobody would be counted.
- One card per team: progress, latest status, latest observation. **🚨 Casualty found** → flashing red card; **🟠 Help requested** → orange; finished team → greyed out. **👁️ Details** shows all its steps.
- **Late teams**: each team has an expected return time (departure + estimated duration, or its mandatory return). Past that time, its card turns **orange**; after the margin, **red**. Late teams move to the top, the badge at the bottom changes colour, and a message and a vibration alert you.
- **✅ Back**: the app asks **how many came back up** (nothing is prefilled: count them). Below the headcount, the red alert **"N PERSON(S) MISSING"** stays on screen, badge included, until the count is corrected (**Correct the count**).
- **📢 General recall** (or **📢 Recall** for one team) marks the teams still underground as recalled, with the time. ⚠️ **The app does not alert anyone** — there is no network underground: pass the order on yourself, by radio or by voice.
- **🚨 Take over**: a team radios in? You switch to its view, on its first unfinished step, to enter things on its behalf; **👤 Back to Operator** brings you back. In that case, Follow my route, Emergency exit, XL display and I'm lost are missing: they would act on your own phone.
- **📜 Log**: everything is recorded there with the time — launch, statuses, casualty, departures, returns, recalls, imports, phases — plus your own notes (radio call, decision). It is printed as an appendix to the report.
- **Editing during the operation**: a team added as reinforcement, or whose entry, exit or steps you change, gets its steps immediately. What has been entered stays on the same step. Removing a step that already has entries asks for confirmation, and is refused if it reports Help requested or Casualty found: change its status first. Put back within the same phase, the step gets its entries back.

The 🚑 **free rescuer** has neither route nor steps: they add notes, each with a status and the time. Their report is imported like a team's, and their notes join the log.

##### 🚑 Casualty found

A step set to **Casualty found** gives a position: the step's position, level included. **📍 Refine on the map** adjusts it. A **red ✚** marks it on the map, for everyone; the operator sees it in a banner at the top of their view, and the report prints it first.

**🚑 Evacuate** opens the Emergency exit from the casualty: the map's exits and the teams' access points, ranked by actual distance ("Access No. 3 (Charlie, Delta) — to be opened from the surface" if it is closed). Before the calculation, the **stretcher options**: zones to avoid (water ticked by default; Filled to roof and collapse are always avoided when another path exists) and, as a last resort, passing through inaccessible zones. If no path avoids these zones, the window says so.

#### 🚒 4. External rescue services

- **🚒 Firefighter briefing** (in every Rescue mode banner) produces a PDF for the fire service, to print or send to them before they arrive — they don't need to install anything:
  - **SURFACE ACCESS POINTS**: the map framed on the teams' access points, a numbered marker per access, and a table No. · access (entry, exit or both) · teams · GPS and clickable map link. It says which access must be opened from the surface. **Name your entries** ("Manhole on X street"), otherwise the table says "Unnamed access";
  - **LOCATION ON THE MAP**: coordinates of the map's centre, OpenStreetMap and Google Maps links;
  - **TEAMS ON SITE**: members, leader, headcount, mandatory return, surface GPS;
  - **CRITICAL POIs**: the map's access points with their level, open ones first, then closed ones (which firefighters and the relevant services can open).
  
  You choose the layers of the PDF's OSM map; the text sections are always included. The basemap credit is written under the image. If the Map view is turned off (⚙️ Configuration) or in incognito mode, the PDF map has no basemap: the map frame and the teams on a white background, without any request to OpenStreetMap or the IGN.
- **📍 Surface GPS** (team card): the position of the command post, the meeting point or any surface location linked to the team, as "latitude, longitude" (e.g. 48.856600, 2.352200). It appears in the briefing with a map link.
- **🚪 Plan entry point**: this tag (🚨 Rescue category of the POI editor) marks the main entrances; they appear in the critical POIs and on the Map view.
- **🌍 Map view**, available in the scenario banner and in all three views, shows the map on OpenStreetMap to the rescuers who arrive. The map must be georeferenced.

#### 📦 5. Closing and writing the report

##### 🏁 Closing a phase

In the operator view, **✓ Phase ended** (shown as soon as there are 2 phases). When every team in the phase has validated its exit, the button turns green and a message alerts you; the decision remains yours. Enter the **debrief** (teams back, points found, zones to explore first), then **✓ End the phase**: the phase is archived, nothing is erased, and its planned route is kept. If there is a next phase, the app offers to start it: its teams' steps are rebuilt from their **current** route — so you can adjust it during the debrief. Otherwise, it offers to stop the plan. **➕ Add a phase** is also available during the operation.

##### 📥 Importing the teams' reports

1. Back on the surface, each team taps **📤 Report** → a **.mkmsec.report.json** file, and sends it to the operator.
2. The operator, with the plan launched, taps **📥 Import team report**: the preview shows the team, the number of steps and photos, and the conflicts with what has already been entered.
3. **✓ Import and merge**: observations are appended with the date (nothing is lost), the most serious status is kept (if equal, the most recent; a casualty is never downgraded), photos are added without duplicates. The team's card shows "📥 imported".

The import is refused if the team did not exist in the operator's scenario at launch, if the file comes from another scenario, or if it is an operator's global report. A report about a phase that is already closed is filed in that phase's history, and the app tells you so. A Help requested or Casualty found report on a step you had removed puts the point back into the team's route and shows in red; otherwise, it appears under "Reports outside the route" in the report.

**Undoing an import**: a backup is made just before; restore it from **📊 Session details → 📦 Recent backups** ("Before importing team report …").

##### 📄 Final report

**📤 Report** (each view, and the scenario banner) generates the current state at any time, in three formats: **Printable PDF** (photos in an appendix), a **.mkmsec.report.json** file (photos if "📸 Include photos" is ticked), or **Copy text** for a quick message. The operator gets every team, a team gets its route, the free rescuer gets their notes.

The operator's PDF opens with the casualties, then covers each phase (planned route, steps, debrief), the reports outside the route, a "SURFACE BRIEFING" page with the map of access points, and the log as an appendix.

**⏹️ End the plan** stops the operation; the banner switches to **📦 PLAN ENDED** with **📤 View the historical report** and **🚀 Relaunch**. ⚠️ Relaunching erases the previous operation, including photos and received reports: export its report first.


### 🏗️ Create or edit a map

The **🏗️ Generate a map** button on the home screen opens the **Generator** (**📦 Create / Edit a map**), which produces a map's ZIP archive.

#### 🧙 The Generator

- **🧙 Wizard**: the Generator moves **step by step** (name, image, layers…). Optional steps are skipped in one click (**⏭️ Skip**), and a **✅ Summary before generation** shows what is filled in, skipped or missing, with useful warnings (for example: without GPS georeferencing, no Map view and no KMZ / GPX export). **🗒️ Show all** instead shows the whole form at once; your choice is remembered.
- **🚀 Simple / ⚙️ Advanced**: Simple mode keeps to the essentials (image, name, version, V2 — the image cut into tiles, see “🧱 Convert to V2 tiles” —, multi-level) and loads the default icons; Advanced mode gives access to every option.
- **📂 Load a file** accepts a **MyKTAMap ZIP** (to edit it), a **KMZ** or a **GPX** exported by MyKTAMap (the GPX gives a blank background georeferenced automatically), a **GIS export** (`.geojson`, `.kml`) or a **GeoTIFF**. Otherwise, fill in the form to create a map from scratch.

When you're ready, **📦 Generate ZIP** downloads the archive.

#### 📄 New map

- **Information**: name, version, author, **🏷️ labels** (comma-separated, 12 at most). They travel inside the ZIP and are **suggested** to whoever imports it, without replacing the labels that person has already set.
- **Main image** (required): its dimensions are read automatically, with a red warning beyond 10,000 px per side or 30 MB.
- **Tracker start position**: centred on the map automatically; **🎯 Recenter the start position** puts it back in the centre.
- **Image layers** (legends, annotations) and **data layers**: up to 10 of each. The **Additions** layer is always included.
- **🧊 Default 3D rendering**: Mixed (suggested), Structures or Tunnels — the rendering the 🧊 3D view opens with for this map; anyone can then pick their own with the Rendering setting, kept for them.
- **Tracking parameters**: scale and **North** orientation (0 if the top of the map is North; anyone can correct it in their Settings).
- **Icons & tags**: **↺ Load defaults** pre-fills the standard icons, **+ Add a tag** creates a type of your own. The `default` and `track` tags are mandatory.
- **🏷️ Map legend**: renames, hidden entries and added entries apply to everyone who opens the map; each person can then change it for themselves.
- **🌐 GPS georeferencing** (optional): two points A and B, plus a point C for a distorted map. Without it, no Map view and no KMZ / GPX export. Below the fields, the **accuracy at the corners** of the calibration appears as soon as A, B and the image are there: “Exact projection” for a new calibration or an imported GeoTIFF; “Approximate projection, ± X m” for the original calibration of a map calibrated earlier, kept as long as you do not change its points (⚙️ Settings → Georeferencing offers to recalibrate it).
- **📖 History PDF** (optional): one or more PDFs, at the top of the list in History Mode. When editing, the map's existing ones are kept.

#### 📂 Edit an existing map

Load the map's ZIP in **📂 Load a file**: the form fills in with its configuration. Change what you want (tags, icons, layers, start position…) then **📦 Generate ZIP**. From an open map, **⬆️ Export → 🔄 Update the map** opens this mode already filled with your corrected layers and your drawings.

If the map has **photos attached to its points** on your device, the **📸 Include attached photos** box (ticked by default) packs them into the ZIP. Whoever opens that map finds the photos in the points' popups. Unticked, the ZIP is lighter, without photos.

#### 🎨 Blank image

To draw a map **without a source image**, choose **Blank image** instead of **From an image** in **🖼️ Main images**:

- **width** and **height** from 500 to 12,000 px — on iPhone / iPad, 16 Mpx at most (about 4,096 × 4,096), a larger background is generated on a computer (taken from the map when you reload a ZIP: to make an existing map's background transparent, pick **🫥 transparent** and regenerate);
- **background colour**: white, grey, black, sepia, or **🫥 transparent** (in the Map view the background map shows through; in map mode, the background chosen in Settings);
- **🎨 Suggested background** (optional): the background shown under transparent parts in map mode — anyone can change it in ⚙️ Settings › Display;
- **🎨 Generate the blank image** installs it as the main image.

Finish the form and generate the ZIP as usual, then draw pillars, working faces, paths and points with the map tools.

> 💡 Example: in a quarry with no paper map, a 4,000 × 4,000 px black background, filled in as you explore, with the tracker as a guide.

#### 📦 Reuse another map's layers and photos

In **📊 Data layers**, **📦 Choose a data-layer ZIP…** imports someone else's annotations in one go: points, paths, zones, structures and photos. That ZIP comes from **📊 Data editor → conversion → Session to data layer**, with the 📸 photos box ticked to include them.

- The layers are created automatically; a green message gives the details.
- On an **existing** map, your layers are **kept**: those from the ZIP are added alongside without ever overwriting them, and the photos are merged.
- Generate the ZIP: when the map is opened, everyone finds the photos in the points' popups.

#### 🗺️ Start from a GeoTIFF

If you georeferenced your map in **QGIS**, export it as a **GeoTIFF** (`.tif`): the image and its georeferencing travel in the same file. Choose it as the map image, in the Generator or from the home screen: the app fills in the **GPS georeferencing**, works out the **scale** and the **extent**, then converts the image for the next steps. There is nothing to type again.

> ✅ **Accepted**: LZW, Deflate or no compression · 8 bits per channel · grey, RGB or RGBA · striped image · north up, no rotation · Lambert 93, Web Mercator or WGS84.
>
> ❌ **Refused**, with a message saying what to change in the export: BigTIFF, separate channels, palette / CMYK / YCbCr, georeferencing that distorts the image (stretched or sheared; a merely rotated image is accepted), other coordinate system.

#### 🗺️ Convert a GIS file (QGIS…)

Drop your export **on the "📦 Add a map" area of the home screen** or into the Generator: the app opens **🗺️ Convert from GIS**. Formats: `.geojson`, `.json`, `.kml`, `.kmz`. Points, paths and zones are carried over.

- **No image needed**: the app creates a blank background aligned on the file's coordinates. You can replace it with a real image later.
- **Your naming is respected**: a matching screen asks you which column holds the type, then what each value corresponds to (`CANALISATION`, `galerie_tech`…). Obvious values are pre-filled, and each one can target any family: a polygon can be a zone, a pillar, a wall or a working face.
- **One level per floor**: if the file has a level column, choose it in "Level column". A preview shows the distribution, "One colour per level" gives each floor its own tint, and the 🏷️ button renames and recolours the levels. Everything you set there is kept in the generated map. If the screen shows "Legend reset", reopen 🏷️ before generating.
- **You only give the width**: the height is calculated so that nothing overflows. Beyond a certain size, a warning appears, without blocking.

> 📐 **Coordinates**: WGS84 (EPSG:4326) or **Lambert 93** (EPSG:2154, converted automatically; a banner asks you to check the resulting position). Any other projection is refused, with the steps to follow: in QGIS, *Export → Save Features As…*, CRS **EPSG:4326**.

Good to know: holes in polygons are ignored; beyond 20,000 objects a warning is shown, and beyond 60,000 the import is refused (filter your layer in QGIS). Shapefile and GeoPackage are not read: re-export as GeoJSON.

> ⚠️ A map created from a GPX or GIS file with an earlier version of the app has a **wrong scale**, and therefore wrong distances: regenerate it from the original file. Maps made from an image are not affected.

#### 🧱 Convert to V2 tiles

The **🧱 Convert to V2 tiles (recommended)** box cuts the image into **tiles**: the app then only loads the pieces on screen. It is **recommended for every map**: without it, **Map view** does not open and the map does not appear on the home OpenStreetMap map. On a heavy map (image over 50 MB or over 8,000 px), it also greatly reduces memory use.

1. Choose a main image, or load the ZIP of the map to convert.
2. Tick it and read the warning: the conversion is heavy.
3. **📦 Generate ZIP**: a progress bar follows the cutting (1 to 5 min). The downloaded ZIP has a `_v2` suffix.
4. Import that ZIP: the map opens in V2 (purple `V2` badge).

- The **white margins** of a scanned map are trimmed automatically. A plan you edit keeps its framing: its layers stay in place. For a new plan with layers, a GPS calibration or image layer calibrations entered, the Generator asks whether they were entered on the original image: **Shift them** puts them all back in place together, **Leave them** does not touch them.
- A **transparent PNG / WebP** image keeps its transparency: in the Map view, the map shows through your plan. For a V2 map generated before this treatment, regenerate it once to benefit.
- On a map that is **already V2**, the box is pre-ticked and the tiles are rebuilt; unticking it turns the map back into a single image.
- Drawbacks: a slight flash when the zoom level changes, and a black border when zooming very far out.

> 💻 **Do the conversion on a computer.** On a phone, the browser runs out of memory and almost certainly crashes on a large image. The V2 ZIP generated on a PC then opens effortlessly on mobile.

#### 📦 Import several maps at once

In the **🧰 Tools** section of the home screen, **📦 Import several maps** adds as many ZIP archives as you like to your list, **without opening any of them**.

1. **Choose** your files.
2. **Review** what will happen, line by line: added, already there, refused (and why), with the total size and the space left.
3. **Start**: the maps go in one by one, then a summary is shown.

- **Map already in your list**: one choice for the whole batch, leave it as it is (default), replace it or keep both.
- **📁 File into:** choose the "My maps" folder that receives the batch ("Unfiled" by default).
- **💾 Store the maps in the app** (ticked by default, like the "Store the map in the app on first load" setting): the app keeps the files, and each map then opens **without selecting its ZIP again**. Unticked, nothing is copied and the ZIP will be asked for the first time you open each map.
- **Space is checked beforehand**: if the batch does not fit, the import does not start and the app tells you how much is missing. If space runs out along the way, the import stops at once and keeps the maps already added.

### 🚀 Optimize your map

A light map loads faster, moves more smoothly and **crashes far less on mobile**. The tips below go from the most to the least effective.

#### 🖼️ The main image

It is what uses the most memory.

| Longest side | Behaviour |
|---|---|
| up to 4,000 px | ✅ Fine everywhere |
| 4,000 to 8,000 px | ⚠️ Fine on computer, limited zoom-out on mobile |
| 8,000 to 16,000 px | ⚠️ Possible crashes on mobile: convert to V2 tiles |
| beyond | ❌ Almost certain crash on mobile |

- **Resize** a huge image to 6,000 - 8,000 px per side (GIMP, Photoshop, [Squoosh](https://squoosh.app/)): a little less detail at maximum zoom, much more stability.
- **Format**: JPEG at 80 - 90% quality for a scan or a map with gradients (often 5 to 10 times lighter than a PNG, with no visible difference); WebP, lighter still; PNG only for transparency or sharp flat colours.

#### 🗂️ Layers, paths and points

- **Image layers**: each one adds memory, even when hidden. A single one is ideal; two or three of 2 MB at most remain acceptable. Rather merge legend and landmarks into the main image.
- **Paths**: beyond about fifty, moving the map can slow down. For a very large network, draw the galleries **directly into the image** and keep the path layer **hidden**: the itinerary still uses it.
- **Points**: beyond a few hundred shown at once, rendering slows down on mobile. Spread them over several data layers (shafts, passages…) that anyone can hide.

#### ✂️ Image splitting

A very large image is **cut into tiles** when it loads, so as not to saturate memory. The setting lives in the map's **ℹ️ Info**, row **🖼️ Tiling for this map**, and only appears for a map **that has not been converted to V2** (a V2 map is already cut). It is remembered for that map.

| Choice | Effect |
|---|---|
| **Auto** (default) | Cuts as soon as the image exceeds 4,096 × 4,096 px or 60 MB. ✅ The right choice in almost every case. |
| **Off** | The whole image at once, native quality on a computer. ⚠️ Can crash a phone on a very large map; a message warns you. |

#### 🚀 Performance ULTRA mode

If a large map still crashes or lags, open **⚙️ Settings** → **System**. **🚀 ULTRA mode (enables everything)** lightens everything that is not the image: paths, points, calculations. This setting applies **to the open map only**, on this device.

| Option | Effect | Trade-off |
|---|---|---|
| 🪜 **Decimate paths when zooming out** | Simplifies paths seen from afar | Less smooth paths when zoomed out |
| ⚡ **Disable zoom/pan animations** | Instant transitions | Reload required |
| 🎯 **Disable intersection circles** | No circles at junctions beyond 50 paths (instead of 500) | Junctions less visible |
| 🚫 **Disable popups on data layers** | No popup when clicking data-layer points | Use 🔍 Search instead |
| 🐢 **Slow auto-save (30s)** | Saves every 30 s | Up to 30 s lost if the app crashes |
| 🛡️ **Limit zoom-out on mobile** | Caps zoom-out on phones. **Ticked by default** | No full overview on mobile; reload required |

- ULTRA ticks everything; unticking it unticks everything. On top of the options above, it only draws the paths and points near the screen (slight pop-in when moving the map) and locks map rotation with two fingers or Shift + wheel on this map (and in the Map view opened from it), without changing the home screen option; the tracker's 🔃 Oriented map still turns. You can also enable only some options, for example **🐢** for a good gain with no visible loss.
- **Your session points are always shown**, whatever the options.
- When optimizations are active, a message reminds you when the map opens: a lightened display is not a bug.
- **Lighten the rotated map (large maps)** (same group, outside ULTRA, ticked by default): on a large map, while you rotate the map with two fingers, only the points and paths on screen are drawn, which keeps the phone from running out of memory; everything comes back once the map points north again. Points stay tappable. Untick it if you prefer to see everything while rotating.
- On a multi-level map, **🏗️ Show every level at launch** (⚙️ Settings → **Display**, outside ULTRA, ticked by default) can be unticked to open only levels -1, 0 and +1.

#### 📱 On mobile

- On iPhone, the app **installed on the home screen** handles large maps better than Safari; Android Chrome is generally more tolerant than iOS.
- iOS can close the app without warning to recover memory; the app tells you when it restarts. During heavy annotation work, **export your session** (📤 Export) every quarter of an hour.
- To diagnose a crash, see **🐛 Detailed logs** below.

#### ✅ In short

- Image in **JPEG at quality 85**, 8,000 px per side at most.
- One or two image layers at most.
- Large network: galleries **drawn into the image**, path layer hidden for the itinerary.
- Points spread over a few data layers.
- Large map: **converted to V2 tiles**; weak device: **🚀 ULTRA**.

### 📊 Plan data editor

the **📊 Data editor** button of the left bar (just under Export) on the map, or **📊 Data editor** on the home screen, opens a table to **view, edit and export** a map's points, paths, zones and structures.

#### 📂 Opening

- **🗺️ Current plan**: the data layers of the open map (absent from the home screen, where no map is loaded).
- **📦 Import a ZIP**: the layers of a complete map.
- **📄 Import a JSON file**: a data or session file.
- **🔄 Convert session ↔ layers**: turns your session into a **data layer** to integrate into a map (see “🏗️ Create or modify a map”). Same choice by category and by icon; **Basic** granularity (one file per category) or **Fine** (one file per type). The tracker is never converted: a drift frozen into a map would mislead its future users. The other way round exists too: **Data layer to session** turns a layer back into a session file to import. To fix a layer of the open map, **🔄 Edit** on its row in **≡ Filters** is enough.
- **🔗 Merge layers**: combines several data layers (`.json` or `.zip`, from several sessions) into a single set per category. A preview gives the totals and flags duplicate point identifiers (kept as they are).
- **🔁 Realign data onto another scan**: moves your data files from one scan to another scan of the same map (recropped, larger, smaller). **Open the target map first**, then choose your `.json` files:
  - **By names and identifiers** (the safest, selected by default): if both versions come from the same Generator, objects that kept the same internal identifier serve first as landmarks (points, and vertices of tracks, zones and structures that kept their vertex count); then points with the same name in your files and on the open map serve as landmarks (case, accents and punctuation ignored; unique names of at least 4 characters). The app works out the scale, rotation and offset, sets aside namesakes that do not fit and reports the quality (“73 landmarks, median gap 0 px, 90% under 1 px”). Landmarks come first from the **plan's layers** (the ZIP data); your session is used only if the layers give fewer than three, and its objects still at the same position as in your file (an unconverted copy, imported earlier) are ignored. The report says where the landmarks come from, with the scale and rotation found. If most landmarks are at the same position as in your file, the app warns you (file already in this frame, or an unconverted copy) and offers to discard them. If the scan is stretched, it offers an affine transformation.
  - **Clicked landmarks** (when names are not enough): pick a point of your file in the list, then click its position on the map; at least three landmarks, far apart. Each one's gap is shown: a bad click stands out in red and is left out of the calculation.
  - **Resolutions** (last resort): only if both scans have exactly the same framing. If their proportions differ by more than 2%, the app refuses: names or landmarks are needed.
  - **👁️ Preview on the map**: your realigned data is drawn dashed over the map before downloading; the preview disappears when the tool closes. You then get `_conv.json` files.
  - From the home screen (no map open), only resolutions and landmarks typed by hand are available. Inter-map links, georeferencing and scale have to be redone on the new map.
- **Regenerate in high resolution** (map open): your map traced over a low-resolution scan becomes a **new map** two, three or four times larger, on which you keep drawing; the open map does not change. Choose the enlargement (the final size is shown; an enlargement your device cannot draw is greyed out, with the reason — a computer goes further than a phone; beyond 16.8 Mpx, V2 tiling is ticked so the map opens on a phone), then the background of the new image: **plain** (one colour) or **data rendering** (paths, zones and structures painted into the image, without the icons). In both cases your data stays on top and editable. **Keep the old scan as an image layer** puts it underneath, at the same scale, with its transparency adjustable in Filters; **Include the session objects** also takes what you drew or edited without having added it to the map yet. Everything is scaled: points, paths, zones, structures, precise points, GPS calibration, scale, tracker start. The Generator opens already filled in, named “(HD)” (editable): check, generate, then **Download** or **Add to my maps and open it**. Photos and links follow; your favourites, session and settings stay with the original map. The original map must be kept on the device (otherwise, open it from its ZIP file).
- **Realign part of the map** (map open and georeferenced): for a map that joins two networks through a junction that is wrong on the image, when a single calibration cannot fit both halves. **First, georeference the map on the network that is right, alone** (map Settings, Georeferencing); without calibration, the card is greyed out. Then: **Draw the sector outline** to move (tap the map vertex by vertex, **Finish**); **Add a landmark**: tap where it is today on the map, then type its true GPS position (“lat, lon” in decimal, or degrees minutes seconds with N, S, E, W). Two landmarks are enough; with three or more, the remaining gap of each one is shown in metres. The sector is **moved and turned, never enlarged or shrunk**. Vertices inside the outline move, those outside stay: a gallery across the outline stretches and stays connected, you fix it afterwards with the Paths or Front tool. Points, paths, zones and structures of your session move, including on hidden levels (the window says how many); those of a map layer only after “Open these layers for editing” — otherwise, when you apply, a confirmation says how many will stay in place. **Preview** shows the result dashed, **Apply** writes it in place, and Undo (Ctrl+Z) puts everything back at once. The background image does not move.
- **🔗 Connections to check** (map open): lists the places where two lines of the network do not touch, up to 6 m apart on the same level, when joining them would connect two parts of the network that are separate today (the shortest per pair of parts). Tap a row: the window folds away, the map shows the spot (both points circled) and a banner at the bottom takes you from one to the next (**◀ Previous · 3 / 12 · Next ▶**). **🔗 Connect** snaps the vertex onto the other line, which gains a vertex there: the junction is exact, the route and the 3D view follow, and **Ctrl+Z** undoes it. A line from a data layer of the map is first opened for editing (same question as **🔄 Edit**). **Ignore** remembers an intended gap on this map (a wall, a walled-up gallery): it does not come back unless you redraw the spot; **Show ignored again (N)** brings them all back.
- **Check the map** (map open): lists the data errors that mislead routes and the emergency exit, sorted by severity then by check: a **line cut by an inaccessible zone or a wall (line)** (with the length inside the zone; "at the edge" when it only enters by a few centimetres, often a drawing to redo), a **level passage** (stairs, shaft) **without a confirmed connection** on one of its levels, or whose connection no longer touches any gallery, a **junction line** that connects a level to itself or whose end touches no gallery. Under **To review**, a **lowered floor that opens below with no junction path** (the route does not go through it: the zone's bubble suggests a link) and a **path crossing a Filled to roof or collapsed zone**: not an error (the route avoids it if it can, otherwise goes through), but confirm the gallery or correct the zone. Also under **To review**: a **gallery end cut off by an inaccessible zone or a wall** (a few steps from another gallery, but the obstacle lies between: the route stops there; **Sealed passage** if intended), **duplicate objects** (same type, same level, same shape to the centimetre; "identical" when nothing else tells them apart, such as a pillar detected twice), a **gap between two galleries** that do not touch (the Connections to check: **Connect** in the banner; there, **Seen, normal** means **Ignore**), a **zone or pillar whose outline crosses itself** or has no area, an **object on an unknown level** (missing from the level selector, or an unreadable level after an import). Under **For information**: **interlocked levels** (a negative gap between two levels, with the levels and the gap: intended, or to be fixed in the map settings), a **flooded level** (what the route rules out: galleries and POIs of the level, links between levels that reach or cross it), an **object outside the map image**, a **type missing from the legend** (fallback colour), **duplicate vertices**. **Links to a map missing** from the device are not listed: the foot of the window counts them and **See the links** opens the link manager. Tap a row: the map goes to the right level, shows the spot (the object highlighted, the obstacle outlined) and opens its details; the bottom banner moves from one to the next (**Previous** · 1 / 4 · **Next**), **Obstacle details** opens those of the zone or wall (**Details of the other copy** for a duplicate object). **Seen, normal** remembers an intended case on this device, for this map: it does not come back, even if you edit the object; **Seen, normal (N)** lists them, **Restore** brings one back. For a **deliberately sealed passage** (line cut by an inaccessible zone or a wall), tap **Sealed passage** instead: it is written on the zone or wall and travels with the map (sync, exports, other devices); the check no longer reports it, the route still does not go through; **Sealed passages (N)**, at the bottom of the list, shows them and **Remove** brings one back. When the fix is safe, it takes one gesture from the banner: **Keep one copy** (duplicate objects identical in every way; the oldest stays), **Delete the outline** (outline with no area; one that crosses itself is left to fix by hand), **Remove duplicate vertices**. In the list, a button does a whole check at once (**Keep one copy of each (N)**…). A deletion asks for confirmation with the number of objects; a single **Ctrl+Z** (⏪) undoes the whole gesture. An object from a data layer first moves into your session (same question as **🔄 Edit**); when one copy is drawn here and the other comes from a data layer, the copy in your session goes and the layer stays as it is (the banner says so). A read-only data layer or a map opened read-only are never fixed (the banner says why). On a map shared by an installation, the deletion leaves a trace that goes to the other devices, and the installation may refuse it (beyond a certain number of other members' objects without the "manage" right): a message says so, nothing is deleted. While drawing, a message also warns you when a line you draw (or an inaccessible zone, a wall) cuts a gallery. **When the map opens**, once the screen has settled, the app looks for **blocking** issues on its own: their number shows as a badge on the **📊 Data editor** button of the left bar and on **Check the map**, and a message warns you **once**; it does not come back while that number stays the same (**Seen, normal** cases do not count). Nothing when there are none; during an emergency (🚨, Rescue Mode) or on a read-only map, the badge only. The **Generator** runs the same search on the map it has just produced and warns you if it finds any; when the updated map then reopens, the message does not come back (the badge does).
- **Detect pillars and fronts** (map open): the same tool as the button in the 🏛️ Structures group, described in the Structures section.
- **Detect galleries** (map open): the same tool as the button in the 🛣️ Paths group, described in the Draw paths section.
- **🧹 Deduplicate data**: removes consecutive identical vertices from paths, zones, structures and measurements, invisible but making files heavier. You get a `_dedup.json` file and a count of what was removed; points are never touched.

If the source contains several datasets, a selector lets you choose.

#### ✏️ Editing

- **Click a cell** to edit it (except the identifier). **Tab**: next cell · **Enter**: next row · **Esc**: cancel.
- A coordinate outside the map turns **red**.
- The **Tags** cell opens a picker with icon previews; you can create a tag there.
- For paths, zones and structures, the **note**, **type** and **level** can be edited, but not the **geometry**: redraw it on the map. A type missing from the legend turns **red**.
- On a **multi-level** map, the **level** column is always there (0 when the object has no level yet) and is picked from a list of the map's levels.
- For points: search across all columns, sort by clicking the header, multiple selection (checkbox + Shift+click), **+ Add row**, **📋 Duplicate**, **🗑️ Delete**, **📍 View on map**.

#### 💾 Saving

| What you edit | **💾 Save** |
|---|---|
| **Map data** | Downloads the edited `.json` file. To apply it, re-import it in the **Generator**: the editor never changes the displayed map. |
| **Your session** | Downloads the file, or applies it right away with **✏️ Apply to the current session** (points, paths, zones and structures): only the cells you changed are applied, an untouched row changes nothing even if the file is old; a type or level change works as from the object's sheet; a row removed from the table is deleted from the session; an object deleted since the export is not recreated, unless you changed its row. A type missing from the legend is refused, with the row number. **⏪** undoes the whole operation at once. On a map shared by an installation, removing objects requires the right to delete them for everyone, and a confirmation. |

If you close with unsaved changes, the app offers to save, quit without saving, or keep editing.

### 🖥️ Hosting the app on your server

To install MyKTAMap on your own machine (PC, Raspberry Pi, NAS, club server) and serve it on your local network.

#### 🐳 With Docker

```bash
docker run -d --name myktamap -p 8443:8443 ghcr.io/karmakta91/myktamap:latest
```

Then open **`https://localhost:8443/`**. The browser reports an **unrecognised certificate** (the image creates one when it starts): accept it via **"Advanced settings" → "Continue"**, then reload the page so the app works offline.

If port `8443` is already taken on your machine, change the left-hand part: `-p 9443:8443`. Updates are not automatic: you decide when to fetch the new image.

The image serves exactly the same app as the official site, from your own hardware; nothing is sent anywhere else.

> 📖 Installing Docker, keeping your maps across restarts, using your own certificate or a local domain name, updating, fixing common errors: it is all in the guide **[`docs/applications/DOCKER_INSTALL.en.md`](DOCKER_INSTALL.en.md)**.

#### 🗂️ Offering the server's maps

If your server hosts maps in `data/` (for example `data/test1/`, `data/test2/`), a `data/index.json` file makes them appear automatically in **My maps**, marked "discovered", loadable in one click:

```json
{
  "plans": [
    { "id": "test1", "path": "data/test1", "name": "Plan Test 1", "version": "V1" },
    { "id": "test2", "path": "data/test2", "name": "Plan Test 2", "version": "V1" }
  ]
}
```

The short form `{ "plans": ["test1", "test2"] }` also works; the detailed form shows the names straight away.

Even simpler: drop the map's ZIP as is (without unzipping it) and declare it with `"zip"` instead of `"path"`, for example `{ "id": "test3", "zip": "data/test3.zip", "name": "Test map 3" }`. The app downloads it when opened, keeps it on the device for offline use (according to **Store the map in the app**), and only downloads it again if it has changed. On the map's row, 💾 keeps it without opening it, ✅ shows it is kept and up to date.

> 📖 Instance subtitle, map tags, an access password of your own, read-only mode (import and Generator hidden), links between maps: your instance’s `confadmin.html` page builds this file for you — how-to in the guide **[Hosting an instance with your maps](SELFHOST.md)** (in French).

### 💼 Pro edition

The pro edition is installed by **the person who manages your installation**: they put the licence on the server, there is nothing to do on your side. Your profile then shows ✓ Pro edition active, and the startup screen "Professional edition". The app no longer offers to import a licence yourself: a licence imported on a device did not turn on any pro feature.

A licence is **signed by the author** and issued for one address and a set period. If it expires, or if the server refuses it, the app **stays closed** on the "Installation licence invalid" screen — never reopened in community mode: tell the person who manages the installation (the **💼 Discover or renew the pro licence** link on this screen presents the licence). What is kept on the device is not erased.

> ⚖️ The license is **personal**: sharing it with an unauthorised third party breaches the contract made with the author.
### 🛡️ Revoked maps

When a map has been spread outside its circle of trust (forum, public social network…), its author can **revoke** it: the app then refuses to open it, for everyone.

- **When you import a revoked map**, a red **⛔ Map revoked** window appears with the reason and the date. The map is not opened: tap **Got it, delete this map** to remove it from your list.
- **If a map already in your list is revoked later**, the app removes it at the next startup and an orange window tells you (name, reason, date); tap **Got it**.

There is nothing else to do.

> 🔒 The app downloads the public list of revoked maps and compares it **on your device**: nobody knows which maps you own. Offline, the last known list applies.

### 🐛 Detailed logs

In the home screen's **⚙️ Configuration** → **🛠️ Developer Mode** (no password: a confirmation tells what it does), **🐛 Verbose logs** adds information to the browser console (tracker sensors, image splitting). Useful to report a problem. Off by default.

**To send your logs** to whoever is helping you: **⚙️ Configuration** → **🛠️ Developer Mode** → turn on **🐛 Verbose logs**, do again what goes wrong, then **Show logs** → **Copy** or **Export (.txt)**, and paste the text into your message or attach the file. The window keeps the last 300 lines, even after a crash. Read them before sending: they may mention map or file names.

**Page that freezes** (no touch, click or key responds any more): with verbose logs on, the app notes every second whether it still responds and what you touched (no map name). Reload the page, then **Export (.txt)**: the file includes this record of the last three sessions.

**Frames per second in 3D**, in the same place: a small line at the top left of the 3D view gives the smoothness (frames per second) and the sharpness of the drawing, which the app lowers by itself when the device struggles. Useful if the view stutters. Off by default. Below it, the **Measure 3D** button: walk for a minute in the view, tap it, wait less than a minute without touching anything, then **Copy the report** to send it to whoever is helping you. It says what each setting costs on your device; it contains neither your map nor your position, and your settings are put back afterwards.

Developer Mode also contains **🔧 View cache state (Service Worker)**: the file-by-file detail of what the offline dot sums up.

### 📖 All the documentation online

This guide, and everything around it, can also be read on **[doc.myktamap.fr](https://doc.myktamap.fr/)** (mostly in French): installing your own copy (with or without Docker), understanding what the app sends over the network, security and keys in the pro edition, and how each version is checked before it reaches you.

---

*MyKTAMap — User Guide*
*These places are fragile. Discretion is a form of respect.*
