# How Oz works

Trace this question first: if “Oz dance” shows a smiling face, which file controls the face and which controls the jump?

## From launch to reply

- package.json:6 points to electron/main.cjs. Lines 11–22 choose a profile before any windows. A mode is a storage boundary, not a persona. electron/edition.cjs:1 contains Oz's fixed identity, tray icon and movement speed. No switcher or plugin loader.
- electron/main.cjs:302–394 constructs transparent, sandboxed creature and bar windows from the same local HTML. src/main.jsx:4 reads the role. The renderer has a small preload API (electron/preload.cjs:3), not database or Node access.
- src/OzDesktop.jsx:324 checks short visual commands first (src/components/OzChat/ozDemoBehavior.js:10). It publishes a visual state or asks the main process. Regex matches have precedence; unusual wording can still be misclassified.
- electron/main.cjs:491–514 and electron/validation.cjs:3 validate IPC sender, top frame, role, file path and expected inputs. The chat handler near line 620 serializes requests. The preload bridge is not itself the authorization decision.
- electron/workspace.cjs:45 handles explicit model requests; otherwise it strips the address, corrects known typos and classifies intent. See electron/intelligence/{addressing,languageNormalizer,understandingEngine,intentRouter}.cjs. These are ordered rules and heuristic confidence values, not trained probabilities. Recognizing an external intent does not grant that capability. The workspace returns a refusal or labeled fixture, never an external write.
- The remaining local handlers check clock, profile, scheduling, social responses and memory. The first handled result wins. The bar sends the reply to the main process and the creature subscribes at src/OzDesktop.jsx:22. Model output never enters the command router as a new user instruction.

## Animation: three layers, not a movie

**Artwork.** Six static PNGs under public/oz; Vite copies them into dist/oz. No sprite-sheet coordinates, APNG frame playback, rigging or generative animation. src/components/OzCharacter/OzCharacter.jsx:4–56 maps state to an image. A direct image wins, then a visual alias, mood, then idle. Dance and hug use happy. Nervous uses concerned. The component keeps the original action class as well as the resolved image class (lines 58–76). That is why one image supports multiple movements. CSS gives the desktop button a 180-pixel box (src/OzDesktop.css:45); original image dimensions are not the display dimensions.

**Within the window.** In src/components/OzCharacter/OzCharacter.css:22 and :306–329, CSS interpolates keyframes over 3.2 seconds. At 0%, 50%, 100% the vertical offsets are 0, −9, 0 pixels and rotations −1°, +1°, −1°. The ease-in-out timing curve is cubic-bezier(.42,0,.58,1), not a sampled sine wave. The shadow compresses from scaleX(1) to .82 and fades from .8 to .45. Thinking rotates/scales the inner image; happy adds a small bounce. Greeting and sleep suppress motion (lines 68–100). Dance uses a separate transform on the outer character: −8° to +8°, rising 18px and scaling to 1.06 (line 356). The later CSS group at 139–162 overrides earlier timings for several actions: 1 second × 2. The main process snapshots the previous state, position and bubble size, schedules cleanup for 2 seconds, and uses a token to prevent stale cleanup restoring the wrong emote (electron/main.cjs:232–289). Timers are approximate. Explicit sleep persists until activity or a reminder. A visible answer normally pauses desktop travel; reset clears it.

**Across the desktop.** electron/main.cjs:94–191 samples a destination inside the current display work area, trying up to 12 candidates to avoid the bar. For displacement (dx,dy), d = hypot(dx,dy). Each nominal 50 ms tick advances the floating-point position by 0.72 × (dx/d,dy/d); only the window coordinates are rounded. At 20 ticks/s that is about 14.4 logical pixels/s, slower under load. At d < 2 it pauses 3.5–10 seconds. The small-distance branch also avoids dividing by zero. Bounds are clamped. Bubble resizing preserves the bottom center where possible (electron/animation/emoteLifecycle.cjs:8).

Pointer avoidance (electron/animation/pointerAvoidance.cjs:1–55) uses distance from window center, not the visible pixel silhouette. Enter at 140px, rearm outside 190px after 900ms. This hysteresis reduces jitter. atan2 gives the escape heading; cos/sin project three candidates at that heading and ±60°, 230px away. Choose the farthest clamped candidate. This changes the destination; it does not teleport. Drag, sleep, active emotes, thinking, visible messages and cooldowns suppress travel. Reduced-motion CSS is partial; disable wandering separately in the tray.

## Memory, learning and models

electron/workspace.cjs:17–36 opens multiple stores on one SQLite file. A seed flag keeps demo edits across launches. Profile facts have named fields and history (profile/profileStore.cjs:41). Memories are categorized and upserted by subject (memory/memoryStore.cjs:73). Search at line 133 considers up to 200 active, unexpired rows by importance and recency. Score = number of distinct matching normalized words longer than two characters + 4 if the query includes the subject. Rank positive scores by relevance, then importance. Typical recall returns five. No embeddings; synonyms and old facts may be missed. Shared subject keys can replace previous facts.

learning/languageStore.cjs:114 applies phrase aliases; :152 stores response rules; learning/socialBrain.cjs:44 parses explicit lessons. Examples and corrections are records, not neural weight updates. day/naturalLanguageTaskParser.cjs:227–279 extracts intent and time. reminders/reminderScheduler.cjs:12–46 polls every 15 seconds, marks due items before presentation, then displays them. A crash between those steps can lose a notification. This is not an alarm service.

models/provider.cjs:4–28 in electron/ sends only a prefixed question plus identity. /local uses models/localModel.cjs:7 via loopback; /gemini uses Google's REST endpoint. A failed request does not switch providers. This sacrifices automatic context for predictable privacy and cost. No model weights are included.

## Future extension, not shipped

A second character would need rights-cleared assets, a descriptor for image aliases, geometry, voice and movement, and tests for alignment, emote cleanup and shared storage. Keep the workspace independent of rendering; don't load executable code from untrusted character packs. The current descriptor is deliberately small and some visual constants remain in React and CSS.
