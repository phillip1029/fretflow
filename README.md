# FretFlow

FretFlow is an AI guitar visualizer platform for generating modern, YouTube-ready guitar performance videos from MIDI, Guitar Pro, MusicXML, and audio recordings.

The product goal is to do for guitar what Synthesia did for piano, but with a guitar-native visual language: a realistic fretboard, string-specific timing, fret and finger information, expressive technique rendering, and creator-grade export controls.

## Product Vision

FretFlow helps guitar creators, teachers, performers, and music schools turn source music files into cinematic educational videos. A user should be able to upload a MIDI file and generate a polished guitar visualization video within two minutes.

Target users include:

- Guitar YouTubers
- Fingerstyle performers
- Guitar teachers
- Music theory educators
- Guitar cover channels
- Music schools

## Supported Inputs

Planned source formats:

- MIDI files
- Guitar Pro files: `.gp`, `.gpx`, `.gp5`
- MusicXML
- Audio recordings with optional AI transcription: `.wav`, `.mp3`

The current app implements the product UI and an interactive demo state. Real parsing, transcription, queuing, and export services are planned backend work.

## Core Visualization

The main visual surface is a 3D guitar neck built with Three.js and React Three Fiber.

The visualizer is designed to communicate:

- Pitch
- Timing
- Fret position
- String assignment
- Suggested fingering
- Technique information

Current demo features:

- 3D fretboard with wood texture
- Six reflective strings
- Frets and fret markers
- Falling glowing notes
- Note labels and fret numbers
- Impact lighting
- Bend path visualization
- Theory overlay
- Playback and render queue UI
- Browser-side WebM preview rendering from the 3D canvas
- MP3 audio capture in the preview render
- Responsive desktop and mobile layouts

## Visualization Modes

FretFlow is designed around four guitar-specific visualization modes.

### Fretboard Flow

General-purpose falling note visualization over a realistic guitar neck.

Notes can show:

- Note name
- Fret number
- Finger suggestion
- Theory-based color coding

Example color model:

- Root: blue
- Third: green
- Fifth: orange
- Extensions: purple

### Fingerstyle Flow

An acoustic-focused mode for fingerstyle performance.

Planned elements:

- Thumb, index, middle, and ring finger indicators
- Unique finger colors
- Elegant trails
- String vibration
- Soft impact effects

### Chord Flow

Rhythm guitar mode.

Planned elements:

- Chord name
- Chord diagram
- Strumming direction
- Downstroke and upstroke sweeps
- Palm mute and dead note notation

### Solo Flow

Lead guitar mode.

Planned elements:

- Bends
- Slides
- Hammer-ons
- Pull-offs
- Vibrato
- Tapping
- Curved bend paths
- Sliding fret transitions

## Camera System

The UI includes camera mode controls for:

- Static
- Tracking
- Performance
- Orbit

The current demo animates the visualizer camera differently based on the selected mode.

## Effects Engine

Planned effect controls include:

- Note impact particles
- Chord explosions
- Harmonic sparkles
- Neon glow
- Cyberpunk glow
- Modern minimal glow
- Note trails
- Beat-reactive lighting and camera movement

The current demo includes visual glow, trails, impact lights, and animated note motion.

## Music Theory Overlay

The app includes an optional theory overlay for:

- Current chord
- Current scale
- Key signature
- Nashville number
- Roman numeral analysis

Current demo overlay:

- Current Chord: `Am7`
- Scale: `A Dorian`
- Roman Numerals: `i`, `IV`, `VII`

## Learning Features

Planned learning controls:

- Show finger positions
- Show picking directions
- Downstroke and upstroke indicators
- Alternate picking suggestions
- Slow practice mode at 25%, 50%, 75%, and 100%

The current UI includes playback speed controls for those practice speeds.

## Export Targets

Planned video presets:

- YouTube Landscape: `1920x1080`
- YouTube Landscape 4K: `3840x2160`
- Shorts: `1080x1920`
- Square: `1080x1080`

Planned formats:

- MP4
- MOV
- WebM

The current UI exposes these export presets and formats as interactive controls.

## Premium Features

Planned premium capabilities:

- AI audio-to-tab transcription
- AI chord detection
- AI finger assignment optimization
- Automatic camera choreography
- Automatic thumbnail generation
- YouTube upload integration
- Batch rendering

## Technical Architecture

Current frontend:

- Next.js
- React
- TypeScript
- Three.js
- React Three Fiber
- Framer Motion
- Lucide icons

Planned animation/audio/rendering stack:

- GSAP
- Tone.js
- FFmpeg

Planned backend:

- Node.js
- PostgreSQL
- AWS S3
- Redis
- BullMQ

## Local Development

Install dependencies:

```bash
npm install
```

Start the dev server:

```bash
npm run dev
```

Open the app:

```text
http://localhost:3000
```

Build for production:

```bash
npm run build
```

## User Guide

This section describes how to use the current FretFlow demo UI and how the completed product workflow is intended to work.

### 1. Upload a Source File

Use the upload area in the lower-left timeline panel.

Supported product inputs are planned to include:

- MIDI
- Guitar Pro
- MusicXML
- Audio recordings: `.wav`, `.mp3`

In the current demo, selecting the upload tile opens a file picker that accepts `.mid`, `.midi`, `.gp`, `.gpx`, `.gp5`, `.musicxml`, `.xml`, `.wav`, and `.mp3`.

When an `.mp3` file is selected, the UI marks it as MP3 audio ready for AI transcription.

After upload, FretFlow will eventually:

- Parse notes, tempo, tracks, and timing
- Detect or infer guitar tuning
- Assign notes to strings and frets
- Estimate fingering and picking directions
- Prepare the project for preview and rendering

### 2. Choose a Visualization Mode

Use the `Visualization Mode` panel on the right side of the app.

Available modes:

- `Fretboard Flow`: best for clear note timing, fret positions, and theory-colored note blocks.
- `Fingerstyle Flow`: designed for acoustic and fingerstyle arrangements.
- `Chord Flow`: designed for rhythm guitar, strumming patterns, and chord diagrams.
- `Solo Flow`: designed for lead guitar techniques such as bends, slides, vibrato, and legato.

The current demo updates the selected state and keeps the 3D fretboard preview active.

### 3. Select a Camera Style

Use the `Camera` panel.

Available camera modes:

- `Static`: stable educational view.
- `Tracking`: follows note activity.
- `Performance`: adds subtle cinematic movement.
- `Orbit`: rotates around the guitar neck.

The current 3D preview changes its movement based on the selected camera mode.

### 4. Configure Effects

Use the `Effects` panel to toggle:

- Particles
- Note trails
- Glow
- Beat reactions

In the finished product, these settings will affect the exported video render. In the current demo, the visualizer already shows glow, trails, and impact lighting.

### 5. Show or Hide Theory Overlay

Use the `Theory Overlay` control.

The theory overlay can show:

- Current chord
- Current scale
- Roman numeral analysis
- Nashville number
- Key signature

The current demo shows:

- Chord: `Am7`
- Scale: `A Dorian`
- Roman numerals: `i`, `IV`, `VII`

### 6. Adjust Practice Speed

Use the playback speed controls in the transport area.

Available speeds:

- 25%
- 50%
- 75%
- 100%

These controls are intended for slow practice previews before export.

### 7. Choose Export Settings

Use the `Export` panel.

Available demo presets:

- `1920x1080`
- `3840x2160`
- `Shorts`
- `Square`

Available demo formats:

- `MP4`
- `MOV`
- `WebM`

In the current app, `Generate Video` creates a local browser-recorded WebM preview of the 3D visualizer and uploaded audio. In the full product, MP4 and MOV master exports will be sent to the rendering backend and processed with FFmpeg.

### 8. Generate the Video

Click `Generate Video` in the top-right corner.

In the current app, this will:

- Validate that a source file has been uploaded
- Simulate MP3 transcription and note mapping stages
- Record the live 3D fretboard preview from the browser canvas
- Capture the uploaded MP3 audio into the preview recording
- Add a completed job to the render queue
- Show a `Download Preview Video` link

The current browser preview is saved as `.webm`, even when `MP4` or `MOV` is selected. Those production formats require the planned FFmpeg render backend.

In the completed platform, this will:

- Save the current visualization settings
- Submit a render job to the queue
- Render the video with synchronized audio and visuals
- Store the output file
- Make the finished video available for download or publishing

The current demo includes a render queue UI showing sample landscape and Shorts jobs.

### 9. Prepare a Thumbnail

Use `Prepare Thumbnail` in the render queue panel.

This is planned to support automatic YouTube thumbnail generation from key moments in the visualization.

### 10. Recommended Workflow

For a typical creator workflow:

1. Upload a MIDI, Guitar Pro, MusicXML, WAV, or MP3 file.
2. Confirm tuning, tempo, and parsed tracks.
3. Select the best visualization mode for the song.
4. Choose a camera style.
5. Enable theory and learning overlays as needed.
6. Preview the animation at 50% or 75% speed.
7. Select a YouTube, Shorts, or Square export preset.
8. Generate the final video.
9. Download or publish the completed render.

## Current Implementation Status

Implemented:

- App shell and creator-focused editor UI
- 3D fretboard visualization
- Animated falling note demo
- Visualization mode controls
- Camera mode controls
- Effects toggles
- Theory overlay toggle
- Export preset and format controls
- Playback speed controls
- Upload-state simulation
- MP3 upload selection in the frontend file picker
- Generate Video workflow with staged progress
- Local WebM preview recording from the 3D canvas
- MP3 audio capture in the preview render
- Downloadable preview video link in the render queue
- Render queue UI
- Responsive mobile layout

Not yet implemented:

- MIDI parsing
- Guitar Pro parsing
- MusicXML parsing
- Audio transcription
- Real note-to-fret assignment
- Production-grade audio transcription
- Production-grade note-to-fret assignment
- Full-song audio/video sync
- FFmpeg MP4/MOV/WebM master rendering
- S3 uploads
- Redis/BullMQ render queue
- User accounts
- YouTube upload integration

## Verification

The current implementation has been checked with:

```bash
npm run build
```

The UI was also verified in browser automation with desktop and mobile screenshots.
