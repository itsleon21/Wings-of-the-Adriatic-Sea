# Wings of the Adriatic

[中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

![Wings of the Adriatic](public/images/adriatic-launcher-poster.jpg)

[Download for Intel Mac · 0.45.3](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Surf-Preview-0.45.3-macOS-x86_64.dmg) · [Download trailer · 1080p / 1:44](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/download/v0.45.3/Adriatic-On-Golden-Wings-1080p.mp4) · [Release notes and checksums](https://github.com/itsleon21/Wings-of-the-Adriatic-Sea/releases/tag/v0.45.3)

A single-player seaplane adventure across sunlit, Adriatic-inspired islands.

[Play online](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site) · [Introduction](https://eagle-of-the-adriatic-playtest.zola.chatgpt.site/about.html?lang=en)

Public demo — no registration or sign-in required.


## Flight gallery

![Red Wing at dawn](docs/screenshots/v0453/dawn.jpg) | ![Coral Islands](docs/screenshots/v0453/coral.jpg)
:---: | :---:
![Windmill Town](docs/screenshots/v0453/windmills.jpg) | ![A roll by the Garden Hotel](docs/screenshots/v0453/hotel.jpg)
![M.5 over the shallows](docs/screenshots/v0453/m5.jpg) | ![MC.72 at Lighthouse Island](docs/screenshots/v0453/lighthouse.jpg)

![Into the sunset](docs/screenshots/v0453/sunset.jpg)

## Experience

- Seven destinations, from Lighthouse Island to the Garden Hotel and the abandoned naval port.
- Air Gazette has four flights with two photographs each. Press P to frame a shot, C to compose and Enter to save. Resume from the second stop after saving the first. Each first completion earns 250 credits and 10 sightseeing reputation.
- In free flight press M to plot up to five waypoints, see your track and estimate flight time.
- Red Wing One, M5, and Macchi MC.72, each with a distinct flying style.
- A tour of every island, island commissions, aerobatics, and photography.
- Race the Supermarine S.6, Gloster VI, and Macchi MC.72. Choose Practice, Standard, or Expert opponents in the racing hangar, fly through the five main gates, and review sector times.
- A 35-minute day/night cycle, four weather conditions, volumetric clouds, and moving waves.

## Run locally

Requires Node.js 22.12 or newer. Chrome with hardware acceleration is recommended.

```sh
npm ci
npm run dev
```

Open the printed address. To validate and build:

```sh
npm test
npm run build
npm run preview
```

Static output: `dist/`. Introduction: `about.html`.

## Controls

W / S pitch, A / D turn, Q / E yaw, Shift / Ctrl throttle.
C camera, M chart, F moor, J journal, P photo, L landing guidance, Esc pause, H full guide.
Space + A / D rolls Red Wing One and MC.72. MC.72: X loop, Z Immelmann. I inverts pitch.

Progress is saved in your browser. Performance is game-tuned; the tribute race is not a historical event recreation.

Three.js · TypeScript · Vite · Blender

[Asset credits](docs/ASSET_MANIFEST.md) · [Aircraft references](docs/RACE_REFERENCES.md)
