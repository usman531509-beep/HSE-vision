# Heat module illustration prompts

Prompts for custom illustrations that replace the generic line icons in the heat tab.
Every image must have a transparent background, so it sits directly on the white card.

## How to use

1. Every prompt below is standalone: copy one whole block and paste it as it is. The style and palette are already inside each one.
2. Best tool for a real transparent background: ChatGPT / GPT Image with "transparent background" (or the API with `background: "transparent"`).
   Ideogram and Recraft also export transparent PNGs.
3. Midjourney cannot do transparency: add `--style raw --ar 1:1 --no background, text` to the prompt, generate it on plain white, then remove the background (remove.bg or Photoshop "Remove background").
4. Export as PNG with alpha, at least 1024 × 1024, then convert to WebP (keep transparency).
5. Save in `web/public/heat/illustrations/` with the file name given for each prompt.
6. Make each set in one session and reuse the first good image as a style reference (Midjourney `--sref`, ChatGPT "same style as the previous image"), so the set looks like one family.

## Set 1: Site now card (sky states)

These replace the sky icon at the top right of the Site now card.
They are shown at 64 to 96 px, so keep them simple and bold.

### sky-sunny.webp

```text
A bright midday sun hanging over the rooftop of a corrugated steel factory shed with a short chimney, heat shimmer lines rising softly from the metal roof, the sun drawn as a warm amber disc with short rounded rays.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### sky-partly-cloudy.webp

```text
A warm amber sun half hidden behind one soft rounded sage-grey cloud, a thin wisp of heat haze under the cloud, small factory roof silhouette in the lower corner.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### sky-cloudy.webp

```text
Two overlapping soft clouds in sage and light grey, layered with slight depth, a faint pale amber glow behind them where the sun is hidden, calm and cool feeling.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### sky-night.webp

```text
A thin crescent moon with two small stars above a dark ink outline of a factory roof with one warm lit window, the air still feels warm: a faint amber haze line above the roof.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

## Set 2: Heat tab cards

Shown larger (120 to 200 px) inside cards, often in empty states or headers.

### crew-rest-shade.webp (Crew guidance card)

```text
A factory worker in a teal coverall and white hard hat sitting on a bench under a sage canopy, drinking from a water bottle, a small cooler box beside them, a tiny clock with a quarter segment highlighted floating above to suggest a work and rest cycle.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### new-worker.webp (New to the heat section)

```text
A young worker in a fresh clean hard hat and coverall standing next to a short staircase of five rounded steps, the steps fill from pale amber to full amber left to right, the worker standing on the second step, suggesting gradual build-up day by day.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### ppe-load.webp (Briefing: work rate and clothing)

```text
A heavy double-layer protective coverall and a welding jacket on a hanger, next to a small thermometer whose amber fill rises a little higher because of the clothing, simple side by side composition.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### wbgt-sensor.webp (WBGT sensors heading)

```text
A WBGT heat stress meter on a small tripod: a black globe thermometer ball, a wet-bulb sensor with a tiny wick, and a slim dry-bulb probe, a small wireless signal arc above it, precise technical object illustration.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### alarms-clear.webp (Alarms card, no open alarms)

```text
A calm alarm beacon light switched off, with a small sage check-mark badge beside it, a few soft sound-wave arcs fading out to show silence, reassuring and quiet.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### alarm-active.webp (Alarm banner)

```text
A rotating safety beacon glowing alert red with short light rays, a small heat shimmer above it, urgent but clean, no people.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### calibration.webp (Calibration card)

```text
Two small line curves on a floating card, one amber for the forecast and one ink for the sensor, a tiny caliper or tuning dial bringing them together, sensor globe icon in the corner, precise and analytical.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### briefing-clear.webp (Heat briefing, no change needed)

```text
A clipboard with a shift schedule grid of soft blocks, all blocks sage and lime, a small amber sun in the corner smiling neutrally, a pen resting on it, feeling of an all-clear morning plan.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### report-header.webp (Daily heat report page)

```text
A printed daily report sheet slightly tilted, with a small sun, a thermometer and a bar chart drawn on it as simple shapes, a pen and a hard hat resting beside it.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

## Set 3: Empty and loading states

### forecast-loading.webp

```text
A small weather satellite dish on a factory roof pointing at the sky, three dotted signal arcs travelling upward, light and airy.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

### forecast-error.webp

```text
The same rooftop satellite dish with a broken dotted signal arc and a small amber warning triangle beside it, no red, calm rather than alarming.
Editorial 2.5D illustration for an industrial safety dashboard, soft rounded shapes, thin dark ink outlines (#141414) at 1.5 px weight, flat colour fills with a very fine paper grain, gentle soft shading only, no hard gradients.
Limited palette: ink #141414, warm amber #C98412, pale amber #F6EBD3, sage green #D6E4DB, lime #E4F47A, teal #6FB9A5, soft grey #DCDCDC, and alert red #C8343D used only in tiny accents.
Calm, precise, trustworthy mood, like a premium weather or health app, not cartoonish and not clip art.
Single object or small scene, centred, generous empty margin around it, readable at 64 px.
Fully transparent background, no backdrop, no ground plane, no frame, no drop shadow plate, no text, no letters, no numbers, no logos, no watermark.
```

## Checks before adding an image

- Background is truly transparent (check on a dark background, no white halo around edges).
- No text or numbers inside the image; the app shows the real values.
- Colours stay within the palette; red only for alarms.
- File is WebP, under 60 KB for icons and under 150 KB for card illustrations.
- In code, use `next/image` with an empty `alt=""` when the image is decorative and the card already says the same thing in text.
