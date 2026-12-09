# Hyperframes Composition Brief: PhotoSocial

## Objective
Create a short launch-style brag video for PhotoSocial with voiceover and captions.

## Output
- Composition directory: `E:\FKodeLabs\Portfolio Projects\PhotoSocial\brag-output\composition\`
- Rendered video: `E:\FKodeLabs\Portfolio Projects\PhotoSocial\brag-output\brag.mp4`
- Format: landscape — 1920×1080
- Duration: ~16.4s (flex to VO; never past 25s)

## Source Material
- Project root: `E:\FKodeLabs\Portfolio Projects\PhotoSocial`
- Primary files read: `README.md`, `docs/case-study.md`, `frontend/src/features/shared/_tokens.scss`, `frontend/src/features/posts/*`
- Product name: PhotoSocial
- Tagline / strongest claim: "A complete social loop for photos, stories and messages." — hidden means gone from feed, search, tags, and the guest cache
- Key UI or visual moment to recreate: the numbered contact-frame post card; the HIDDEN stamp + strike-through propagation
- Copy that must appear verbatim:
  - "One post."
  - "REPORTED" / "HIDDEN"
  - "The whole social loop."

## Creative Direction
- Tone preset: polished
- Creative direction: a public contact sheet — warm newsprint, black ink, safelight red
- Interpretation: editorial calm; numbered frames; moderation is the hard beat
- Angle: one record, every surface; hidden propagates everywhere
- Hook: "One post."
- Outro: "PhotoSocial. The whole social loop."
- Avoid: Instagram blue, abstract filler, invented metrics

## Visual Identity
- Background: #efe9dc; surface #f7f2e7; soft #e6dfd0
- Text: #171512; muted #6d655a
- Accent: #c8442f (safelight red)
- Display font: EB Garamond; Body: Inter; Mono: Space Mono
- Visual references: numbered contact prints, warm photo placeholder, hairline borders

## Storyboard
1. Hook — 3.2s — "One post." red period
2. The loop — 4.0s — contact-frame card; like tick; comment lands; share chip
3. Moderation — 4.2s — REPORTED → HIDDEN stamp; four strike-throughs
4. Trust — 2.4s — token-gated / revocation / one appeal
5. Outro — 2.6s — "PhotoSocial." / "The whole social loop."

## Audio
- Audio role: warm editorial bed
- Audio arc: warm → dip at the stamp → resolution → fade
- Music: `assets/music/happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: volume ~0.12, fade out last 1.5s
- Music cue guidance: detect via `npx hyperframes beats`; lock the HIDDEN stamp
- Audio-reactive treatment: none
- Audio-coupled moments:
  - Scene 2 — like tick, comment slide
  - Scene 3 — stamp thud, strike ticks
  - Scene 4 — tick per line
  - Scene 5 — red dot pop
- SFX selection guidance: soft ticks; one stamp
- SFX analysis guidance: brag skill `assets/sfx/sfx-analysis.md`
- Audio files: music → `composition/assets/music/`; VO → `composition/assets/voiceover.wav`

## Voiceover
- Enabled. `af_heart` via `npx hyperframes tts`; script in brag-plan.md

## Captions
- Five drops bottom-left synced to VO (text in brag-plan.md § Captions)

## Hyperframes Instructions
Load `hyperframes`, `hyperframes-registry`, `hyperframes-cli`, `media-use`.

Requirements:
- Real UI recreation: numbered contact-frame post card + moderation propagation
- Text readable; floors honored
- 15–25s; flex to VO
- Music/SFX layer; music ducks
- Beat locks: HIDDEN stamp + first strike (±0.15s)
- No audio-reactive
- `hyperframes check` before render — fix every error including contrast
- Local only
