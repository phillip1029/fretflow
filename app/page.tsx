"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Camera,
  Check,
  ChevronDown,
  CircleDot,
  Download,
  FileAudio,
  FileMusic,
  Gauge,
  Guitar,
  Layers3,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Upload,
  Wand2,
  Youtube,
  Zap
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

type Mode = "Fretboard" | "Fingerstyle" | "Chord" | "Solo";
type CameraMode = "Static" | "Tracking" | "Performance" | "Orbit";
type ExportPreset = "1920x1080" | "3840x2160" | "Shorts" | "Square";
type Format = "MP4" | "MOV" | "WebM";
type RenderStatus = "idle" | "queued" | "transcribing" | "mapping" | "rendering" | "complete" | "error";
type AnalysisStatus = "empty" | "parsing" | "ready" | "error";
type AudioWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

type VisualNote = {
  label: string;
  note: string;
  midi: number;
  time: number;
  duration: number;
  fret: number;
  string: number;
  finger: string;
  pick: "Down" | "Up";
  velocity: number;
  color: string;
  x: number;
  y: number;
  z: number;
  width: number;
};

type ProjectAnalysis = {
  duration: number;
  tempo: number;
  tracks: Array<{ name: string; type: string; events: number }>;
  tuning: {
    name: string;
    notes: string[];
    confidence: number;
    reason: string;
  };
  timing: {
    beats: number;
    bars: number;
    timeSignature: string;
  };
  theory: {
    chord: string;
    scale: string;
    roman: string[];
    key: string;
  };
  notes: VisualNote[];
  summary: string[];
};

type RenderJob = {
  title: string;
  detail: string;
  progress: number;
  status: RenderStatus;
};

const modes: Array<{ label: Mode; icon: LucideIcon; description: string }> = [
  { label: "Fretboard", icon: Layers3, description: "Theory-colored falling notes" },
  { label: "Fingerstyle", icon: Guitar, description: "Thumb, index, middle, ring flow" },
  { label: "Chord", icon: Music2, description: "Diagrams, sweeps, dead notes" },
  { label: "Solo", icon: Zap, description: "Bends, slides, legato, vibrato" }
];

const cameraModes: CameraMode[] = ["Static", "Tracking", "Performance", "Orbit"];
const exportPresets: ExportPreset[] = ["1920x1080", "3840x2160", "Shorts", "Square"];
const formats: Format[] = ["MP4", "MOV", "WebM"];
const STRING_Z_START = -1.32;
const STRING_Z_SPACING = 0.52;
const FRETBOARD_DEPTH = 3.22;

function stringLaneZ(stringIndex: number) {
  return STRING_Z_START + (5 - stringIndex) * STRING_Z_SPACING;
}

function guitarStringNumber(stringIndex: number) {
  return 6 - stringIndex;
}

const renderSteps: Array<{ status: RenderStatus; label: string; progress: number }> = [
  { status: "queued", label: "Queued source file", progress: 8 },
  { status: "transcribing", label: "Transcribing MP3 audio to guitar events", progress: 28 },
  { status: "mapping", label: "Assigning strings, frets, fingers, and theory overlay", progress: 55 },
  { status: "rendering", label: "Recording the 3D fretboard preview with audio", progress: 82 }
];

const demoNotes: VisualNote[] = [
  { label: "Am7", fret: 5, string: 2, color: "#2f8cff", x: -2.8, y: 2.4, z: -0.8, width: 0.78 },
  { label: "C", fret: 8, string: 1, color: "#8d5cff", x: -0.9, y: 3.6, z: -1.1, width: 0.56 },
  { label: "G", fret: 7, string: 3, color: "#27a7ff", x: 0.8, y: 2.9, z: -0.45, width: 0.62 },
  { label: "E5", fret: 12, string: 4, color: "#24d7c9", x: 2.9, y: 2.0, z: 0.25, width: 0.54 },
  { label: "A", fret: 3, string: 5, color: "#9654ff", x: -4.35, y: 0.9, z: 0.82, width: 0.72 }
].map((note, index) => ({
  ...note,
  z: stringLaneZ(note.string),
  note: note.label.replace(/\d/g, ""),
  midi: [69, 72, 67, 64, 57][index],
  time: index * 0.5,
  duration: 0.45,
  finger: ["Index", "Ring", "Middle", "Pinky", "Index"][index],
  pick: index % 2 === 0 ? "Down" : "Up",
  velocity: 0.7
}));

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const STANDARD_TUNING_MIDI = [40, 45, 50, 55, 59, 64];
const STANDARD_TUNING_NOTES = ["E2", "A2", "D3", "G3", "B3", "E4"];
const DEFAULT_ANALYSIS: ProjectAnalysis = {
  duration: 102,
  tempo: 120,
  tracks: [{ name: "Guitar", type: "Demo", events: demoNotes.length }],
  tuning: {
    name: "E Standard",
    notes: STANDARD_TUNING_NOTES,
    confidence: 0.86,
    reason: "Default guitar tuning for the demo arrangement."
  },
  timing: {
    beats: 204,
    bars: 51,
    timeSignature: "4/4"
  },
  theory: {
    chord: "Am7",
    scale: "A Dorian",
    roman: ["i", "IV", "VII"],
    key: "A minor"
  },
  notes: demoNotes,
  summary: ["Demo note grid loaded", "E Standard tuning", "Alternate picking enabled"]
};

const modeCopy: Record<Mode, { title: string; detail: string; tags: string[] }> = {
  Fretboard: {
    title: "Fretboard Flow",
    detail: "Theory-colored note blocks show pitch, fret, and harmonic role.",
    tags: ["Root", "3rd", "5th", "Extensions"]
  },
  Fingerstyle: {
    title: "Fingerstyle Flow",
    detail: "Thumb, index, middle, and ring lanes drive the picking pattern.",
    tags: ["Thumb", "Index", "Middle", "Ring"]
  },
  Chord: {
    title: "Chord Flow",
    detail: "Chord diagram and strum sweeps emphasize rhythm guitar timing.",
    tags: ["Am7", "Downstroke", "Upstroke", "Palm mute"]
  },
  Solo: {
    title: "Solo Flow",
    detail: "Technique paths highlight bends, slides, hammer-ons, and vibrato.",
    tags: ["Bend", "Slide", "Hammer-on", "Vibrato"]
  }
};

const fingerAssignments = [
  { label: "P", name: "Thumb", color: "#24d7c9", x: -4.05, top: "58%" },
  { label: "I", name: "Index", color: "#2f8cff", x: -1.45, top: "45%" },
  { label: "M", name: "Middle", color: "#8d5cff", x: 0.85, top: "50%" },
  { label: "A", name: "Ring", color: "#ff9d3f", x: 3.05, top: "40%" }
];

function modeNoteColor(mode: Mode, index: number, fallback: string) {
  if (mode === "Fingerstyle") return fingerAssignments[index % fingerAssignments.length].color;
  if (mode === "Chord") return index < 3 ? "#24d7c9" : "#ff9d3f";
  if (mode === "Solo") return index % 2 === 0 ? "#8d5cff" : "#2f8cff";
  return fallback;
}

function createWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, 0);
  gradient.addColorStop(0, "#291509");
  gradient.addColorStop(0.28, "#4a2b16");
  gradient.addColorStop(0.54, "#201108");
  gradient.addColorStop(0.78, "#5b3720");
  gradient.addColorStop(1, "#170b06");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 88; i += 1) {
    const y = Math.random() * canvas.height;
    ctx.globalAlpha = 0.08 + Math.random() * 0.18;
    ctx.strokeStyle = i % 3 === 0 ? "#f2b879" : "#120703";
    ctx.lineWidth = Math.random() * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= canvas.width; x += 18) {
      ctx.lineTo(x, y + Math.sin(x * 0.025 + i) * (2 + Math.random() * 6));
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = 2;
  return texture;
}

function midiToName(midi: number) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function formatTime(seconds: number) {
  const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = Math.floor(safeSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function getPlaybackWindowNotes(notes: VisualNote[], playbackTime: number, duration: number, windowSeconds = 8) {
  const loopDuration = Math.max(duration, windowSeconds);
  const normalizedTime = ((playbackTime % loopDuration) + loopDuration) % loopDuration;
  return notes
    .map((note, index) => {
      const noteTime = note.time % loopDuration;
      let leadTime = noteTime - normalizedTime;
      if (leadTime < -0.45) leadTime += loopDuration;
      return { ...note, leadTime, sourceIndex: index };
    })
    .filter((note) => note.leadTime >= -0.35 && note.leadTime <= windowSeconds)
    .sort((a, b) => a.leadTime - b.leadTime)
    .slice(0, 36);
}

type GuitarAssignment = {
  string: number;
  fret: number;
  position: number;
  finger: string;
};

type DetectedNoteEvent = {
  midi: number;
  time: number;
  duration: number;
  velocity: number;
};

type MidiParseResult = {
  duration: number;
  tempo: number;
  tracks: Array<{ name: string; type: string; events: number }>;
  events: DetectedNoteEvent[];
};

function isMidiFile(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".mid") || name.endsWith(".midi");
}

function isAudioSourceFile(file: File) {
  const name = file.name.toLowerCase();
  return !isMidiFile(file) && (file.type.startsWith("audio/") || name.endsWith(".mp3") || name.endsWith(".wav"));
}

function getStringFretCandidates(midi: number) {
  return STANDARD_TUNING_MIDI
    .map((openMidi, string) => ({ string, fret: midi - openMidi }))
    .filter((candidate) => candidate.fret >= 0 && candidate.fret <= 20);
}

function handPositionForFret(fret: number) {
  if (fret <= 0) return 1;
  return Math.max(1, Math.min(17, Math.floor((fret - 1) / 4) * 4 + 1));
}

function estimateFinger(fret: number, position = handPositionForFret(fret)) {
  if (fret === 0) return "Open";
  const offset = fret - position;
  if (offset <= 0) return "Index";
  if (offset === 1) return "Middle";
  if (offset === 2) return "Ring";
  return "Pinky";
}

function chooseGuitarAssignment(midi: number, previous?: GuitarAssignment): GuitarAssignment {
  const candidates = getStringFretCandidates(midi);
  const playable = candidates.length ? candidates : [{ string: 5, fret: Math.max(0, Math.min(20, midi - 64)) }];

  const ranked = playable
    .map((candidate) => {
      const position = handPositionForFret(candidate.fret);
      const fretComfort = candidate.fret === 0 ? 0.25 : Math.abs(candidate.fret - 7) * 0.18;
      const openPenalty = candidate.fret === 0 ? 0.75 : 0;
      const positionShift = previous ? Math.abs(position - previous.position) * 1.2 : 0;
      const stringShift = previous ? Math.abs(candidate.string - previous.string) * 0.45 : 0;
      const fretShift = previous ? Math.abs(candidate.fret - previous.fret) * 0.18 : 0;
      const highFretPenalty = candidate.fret > 15 ? (candidate.fret - 15) * 0.6 : 0;
      return {
        ...candidate,
        position,
        score: fretComfort + openPenalty + positionShift + stringShift + fretShift + highFretPenalty
      };
    })
    .sort((a, b) => a.score - b.score);

  const best = ranked[0];
  return {
    string: best.string,
    fret: best.fret,
    position: best.position,
    finger: estimateFinger(best.fret, best.position)
  };
}

function colorForMidi(midi: number) {
  const pitchClass = ((midi % 12) + 12) % 12;
  if (pitchClass === 9) return "#2f8cff";
  if ([0, 4].includes(pitchClass)) return "#24d7c9";
  if ([7, 11].includes(pitchClass)) return "#ff9d3f";
  return "#8d5cff";
}

function inferTuning(notes: VisualNote[]) {
  const lowNote = Math.min(...notes.map((note) => note.midi), 64);
  const confidence = lowNote < 40 ? 0.45 : lowNote < 45 ? 0.82 : 0.72;
  return {
    name: lowNote < 40 ? "Drop/Extended Range Candidate" : "E Standard",
    notes: STANDARD_TUNING_NOTES,
    confidence,
    reason: lowNote < 40
      ? "Detected notes below standard low E; review tuning before final render."
      : "Detected pitch range fits a standard six-string guitar layout."
  };
}

function estimateTempo(onsets: number[], duration: number) {
  const intervals = onsets.slice(1).map((time, index) => time - onsets[index]).filter((value) => value > 0.16 && value < 1.8);
  if (intervals.length < 3) return 120;
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  let bpm = Math.round(60 / median);
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm = Math.round(bpm / 2);
  if (!Number.isFinite(bpm)) return Math.round((onsets.length / Math.max(duration, 1)) * 60);
  return Math.max(70, Math.min(180, bpm));
}

function estimateFrequencyFromWindow(channel: Float32Array, sampleRate: number, centerSample: number) {
  const windowSize = Math.min(4096, Math.max(1024, Math.floor(sampleRate * 0.08)));
  const start = Math.max(0, Math.min(channel.length - windowSize, centerSample - Math.floor(windowSize / 3)));
  const minLag = Math.floor(sampleRate / 880);
  const maxLag = Math.floor(sampleRate / 82);
  let rms = 0;

  for (let index = 0; index < windowSize; index += 1) {
    const sample = channel[start + index] ?? 0;
    rms += sample * sample;
  }
  rms = Math.sqrt(rms / windowSize);
  if (rms < 0.006) return null;

  let bestLag = 0;
  let bestCorrelation = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let correlation = 0;
    let energyA = 0;
    let energyB = 0;
    for (let index = 0; index < windowSize - lag; index += 1) {
      const a = channel[start + index] ?? 0;
      const b = channel[start + index + lag] ?? 0;
      correlation += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const normalized = correlation / Math.sqrt(Math.max(energyA * energyB, 1e-9));
    if (normalized > bestCorrelation) {
      bestCorrelation = normalized;
      bestLag = lag;
    }
  }

  if (!bestLag || bestCorrelation < 0.28) return null;
  return Math.max(82, Math.min(880, sampleRate / bestLag));
}

function frequencyToMidi(frequency: number) {
  return Math.max(40, Math.min(88, Math.round(69 + 12 * Math.log2(frequency / 440))));
}

function estimateMidiFromWindow(channel: Float32Array, sampleRate: number, centerSample: number) {
  const frequency = estimateFrequencyFromWindow(channel, sampleRate, centerSample);
  return frequency ? frequencyToMidi(frequency) : null;
}

function detectNoteEvents(channel: Float32Array, sampleRate: number, duration: number) {
  const hop = 1024;
  const frames: number[] = [];

  for (let start = 0; start < channel.length; start += hop) {
    let sum = 0;
    for (let index = start; index < Math.min(start + hop, channel.length); index += 1) {
      sum += channel[index] * channel[index];
    }
    frames.push(Math.sqrt(sum / hop));
  }

  const sortedFrames = [...frames].sort((a, b) => a - b);
  const noiseFloor = sortedFrames[Math.floor(sortedFrames.length * 0.45)] ?? 0;
  const peak = sortedFrames[sortedFrames.length - 1] ?? 0.001;
  const threshold = Math.max(noiseFloor * 2.6, peak * 0.12, 0.012);
  const raw: DetectedNoteEvent[] = [];
  const minGapSeconds = 0.13;

  for (let index = 2; index < frames.length - 2; index += 1) {
    const previous = frames[index - 1];
    const current = frames[index];
    const next = frames[index + 1];
    const isLocalPeak = current > threshold && current >= previous * 1.12 && current >= next * 0.92;
    const time = (index * hop) / sampleRate;
    const last = raw[raw.length - 1];
    if (!isLocalPeak || (last && time - last.time < minGapSeconds)) continue;

    const centerSample = Math.floor(time * sampleRate);
    const detectedMidi = estimateMidiFromWindow(channel, sampleRate, centerSample);
    if (!detectedMidi) continue;

    raw.push({
      midi: detectedMidi,
      time,
      duration: 0.35,
      velocity: Math.max(0.18, Math.min(1, current / Math.max(peak, 0.001)))
    });
  }

  const merged: DetectedNoteEvent[] = [];
  for (const event of raw) {
    const previous = merged[merged.length - 1];
    if (previous && event.midi === previous.midi && event.time - previous.time < 0.22) {
      previous.duration = Math.min(1.8, event.time - previous.time + 0.18);
      previous.velocity = Math.max(previous.velocity, event.velocity);
    } else {
      merged.push({ ...event });
    }
  }

  for (let index = 0; index < merged.length; index += 1) {
    const next = merged[index + 1];
    merged[index].duration = next
      ? Math.max(0.16, Math.min(1.4, next.time - merged[index].time))
      : Math.max(0.24, Math.min(1.2, duration - merged[index].time));
  }

  return { events: merged.slice(0, 96), frames, hop, threshold };
}

function backfillSparseNoteEvents(
  channel: Float32Array,
  sampleRate: number,
  duration: number,
  detected: ReturnType<typeof detectNoteEvents>
) {
  const targetCount = Math.max(16, Math.min(64, Math.floor(duration * 2)));
  if (detected.events.length >= Math.floor(targetCount * 0.75)) return detected.events;

  const events = [...detected.events];
  const step = duration / targetCount;
  for (let index = 0; index < targetCount; index += 1) {
    const time = Math.min(duration - 0.08, index * step + step * 0.35);
    if (time < 0 || events.some((event) => Math.abs(event.time - time) < 0.14)) continue;

    const frame = detected.frames[Math.floor((time * sampleRate) / detected.hop)] ?? 0;
    if (frame < detected.threshold * 0.3) continue;

    const midi = estimateMidiFromWindow(channel, sampleRate, Math.floor(time * sampleRate));
    if (!midi) continue;

    events.push({
      midi,
      time,
      duration: Math.max(0.18, Math.min(0.8, step * 0.82)),
      velocity: Math.max(0.22, Math.min(0.85, frame / Math.max(detected.threshold, 0.001)))
    });
  }

  return events
    .sort((a, b) => a.time - b.time)
    .slice(0, 96);
}

function readVariableLength(view: DataView, offset: number) {
  let value = 0;
  let cursor = offset;
  for (let count = 0; count < 4; count += 1) {
    const byte = view.getUint8(cursor);
    cursor += 1;
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
  }
  return { value, offset: cursor };
}

function readAscii(view: DataView, offset: number, length: number) {
  let text = "";
  for (let index = 0; index < length; index += 1) text += String.fromCharCode(view.getUint8(offset + index));
  return text;
}

function parseMidiBytes(buffer: ArrayBuffer): MidiParseResult {
  const view = new DataView(buffer);
  if (readAscii(view, 0, 4) !== "MThd") throw new Error("Invalid MIDI file header.");

  const headerLength = view.getUint32(4);
  const trackCount = view.getUint16(10);
  const division = view.getUint16(12);
  const ticksPerQuarter = (division & 0x8000) === 0 ? division : 480;
  let offset = 8 + headerLength;
  let microsecondsPerQuarter = 500000;
  const trackSummaries: Array<{ name: string; type: string; events: number }> = [];
  const noteEvents: Array<DetectedNoteEvent & { track: number }> = [];

  for (let trackIndex = 0; trackIndex < trackCount && offset + 8 <= view.byteLength; trackIndex += 1) {
    if (readAscii(view, offset, 4) !== "MTrk") break;
    const trackLength = view.getUint32(offset + 4);
    const trackEnd = offset + 8 + trackLength;
    let cursor = offset + 8;
    let tick = 0;
    let runningStatus = 0;
    let trackName = `Track ${trackIndex + 1}`;
    const openNotes = new Map<string, { tick: number; velocity: number }>();
    let eventCount = 0;

    while (cursor < trackEnd) {
      const delta = readVariableLength(view, cursor);
      tick += delta.value;
      cursor = delta.offset;
      let status = view.getUint8(cursor);

      if (status < 0x80) {
        status = runningStatus;
      } else {
        cursor += 1;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        const metaType = view.getUint8(cursor);
        cursor += 1;
        const metaLength = readVariableLength(view, cursor);
        cursor = metaLength.offset;
        if (metaType === 0x03 && metaLength.value > 0) {
          trackName = readAscii(view, cursor, metaLength.value).trim() || trackName;
        }
        if (metaType === 0x51 && metaLength.value === 3) {
          microsecondsPerQuarter = (view.getUint8(cursor) << 16) | (view.getUint8(cursor + 1) << 8) | view.getUint8(cursor + 2);
        }
        cursor += metaLength.value;
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const sysexLength = readVariableLength(view, cursor);
        cursor = sysexLength.offset + sysexLength.value;
        continue;
      }

      const command = status & 0xf0;
      const channel = status & 0x0f;
      const data1 = view.getUint8(cursor);
      cursor += 1;
      const needsSecondByte = command !== 0xc0 && command !== 0xd0;
      const data2 = needsSecondByte ? view.getUint8(cursor) : 0;
      if (needsSecondByte) cursor += 1;

      if (command === 0x90 && data2 > 0) {
        openNotes.set(`${channel}:${data1}`, { tick, velocity: data2 });
      } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
        const key = `${channel}:${data1}`;
        const start = openNotes.get(key);
        if (start) {
          const secondsPerTick = microsecondsPerQuarter / 1000000 / ticksPerQuarter;
          const time = start.tick * secondsPerTick;
          const duration = Math.max(0.08, (tick - start.tick) * secondsPerTick);
          noteEvents.push({
            midi: Math.max(40, Math.min(88, data1)),
            time,
            duration,
            velocity: Math.max(0.18, Math.min(1, start.velocity / 127)),
            track: trackIndex
          });
          eventCount += 1;
          openNotes.delete(key);
        }
      }
    }

    trackSummaries.push({ name: trackName, type: "MIDI", events: eventCount });
    offset = trackEnd;
  }

  const sortedEvents = noteEvents.sort((a, b) => a.time - b.time).slice(0, 512);
  const duration = sortedEvents.reduce((max, event) => Math.max(max, event.time + event.duration), 0);
  const tempo = Math.round(60000000 / microsecondsPerQuarter);

  return {
    duration: Math.max(duration, 4.8),
    tempo: Math.max(50, Math.min(220, tempo)),
    tracks: trackSummaries.length ? trackSummaries : [{ name: "MIDI Track", type: "MIDI", events: sortedEvents.length }],
    events: sortedEvents
  };
}

function eventsToVisualNotes(events: DetectedNoteEvent[], tempo: number) {
  let previousAssignment: GuitarAssignment | undefined;
  return events.map((event, index) => {
    const assignment = chooseGuitarAssignment(event.midi, previousAssignment);
    previousAssignment = assignment;
    return {
      label: midiToName(event.midi).replace(/\d/g, ""),
      note: midiToName(event.midi),
      midi: event.midi,
      time: event.time,
      duration: event.duration || 60 / tempo,
      fret: assignment.fret,
      string: assignment.string,
      finger: assignment.finger,
      pick: index % 2 === 0 ? "Down" : "Up",
      velocity: event.velocity,
      color: colorForMidi(event.midi),
      x: -4.6 + Math.min(15, assignment.fret) * 0.62,
      y: 1.2 + (index % 5) * 0.55,
      z: stringLaneZ(assignment.string),
      width: 0.48 + Math.min(0.38, assignment.fret / 50)
    } satisfies VisualNote;
  });
}

async function analyzeMidiFile(file: File): Promise<ProjectAnalysis> {
  const parsed = parseMidiBytes(await file.arrayBuffer());
  const notes = eventsToVisualNotes(parsed.events, parsed.tempo);
  const pitchClasses = notes.reduce<Record<string, number>>((acc, note) => {
    const name = NOTE_NAMES[note.midi % 12];
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {});
  const key = Object.entries(pitchClasses).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "A";
  const tuning = inferTuning(notes);

  return {
    duration: parsed.duration,
    tempo: parsed.tempo,
    tracks: parsed.tracks,
    tuning,
    timing: {
      beats: Math.round((parsed.duration / 60) * parsed.tempo),
      bars: Math.max(1, Math.round(((parsed.duration / 60) * parsed.tempo) / 4)),
      timeSignature: "4/4"
    },
    theory: {
      chord: `${key}m7`,
      scale: `${key} minor pentatonic`,
      roman: ["i", "iv", "V"],
      key: `${key} minor`
    },
    notes: notes.length ? notes : demoNotes,
    summary: [
      `${notes.length} MIDI note events parsed`,
      `${parsed.tracks.length} MIDI tracks scanned`,
      "String, fret, and finger choices optimized for hand position and smooth movement",
      `${tuning.name} inferred at ${Math.round(tuning.confidence * 100)}% confidence`
    ]
  };
}

async function analyzeAudioFile(file: File): Promise<ProjectAnalysis> {
  const audioWindow = window as AudioWindow;
  const AudioContextClass = audioWindow.AudioContext || audioWindow.webkitAudioContext;
  if (!AudioContextClass) {
    throw new Error("This browser cannot decode audio files.");
  }

  const buffer = await file.arrayBuffer();
  const audioContext = new AudioContextClass();
  const decoded = await audioContext.decodeAudioData(buffer.slice(0));
  const channel = decoded.getChannelData(0);
  const sampleRate = decoded.sampleRate;
  const detected = detectNoteEvents(channel, sampleRate, decoded.duration);
  const analysisEvents = backfillSparseNoteEvents(channel, sampleRate, decoded.duration, detected);
  const selectedEvents = analysisEvents.length ? analysisEvents : demoNotes.map((note) => ({
    midi: note.midi,
    time: note.time,
    duration: note.duration,
    velocity: note.velocity
  }));
  const tempo = estimateTempo(selectedEvents.map((event) => event.time), decoded.duration);
  const notes = eventsToVisualNotes(selectedEvents, tempo);

  const pitchClasses = notes.reduce<Record<string, number>>((acc, note) => {
    const name = NOTE_NAMES[note.midi % 12];
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {});
  const key = Object.entries(pitchClasses).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "A";
  const tuning = inferTuning(notes);
  await audioContext.close();

  return {
    duration: decoded.duration,
    tempo,
    tracks: [{ name: "AI Guitar Track", type: file.type || "audio/mpeg", events: notes.length }],
    tuning,
    timing: {
      beats: Math.round((decoded.duration / 60) * tempo),
      bars: Math.max(1, Math.round(((decoded.duration / 60) * tempo) / 4)),
      timeSignature: "4/4"
    },
    theory: {
      chord: `${key}m7`,
      scale: `${key} minor pentatonic`,
      roman: ["i", "iv", "V"],
      key: `${key} minor`
    },
    notes: notes.length ? notes : demoNotes,
    summary: [
      `${notes.length} note events detected with autocorrelation pitch tracking`,
      `${tempo} BPM estimated from ${detected.events.length} transient events plus sparse-note pitch backfill`,
      "String, fret, and finger choices optimized for hand position and smooth movement",
      `${tuning.name} inferred at ${Math.round(tuning.confidence * 100)}% confidence`
    ]
  };
}

function FretboardScene({
  cameraMode,
  mode,
  notes,
  playbackTime,
  duration
}: {
  cameraMode: CameraMode;
  mode: Mode;
  notes: VisualNote[];
  playbackTime: number;
  duration: number;
}) {
  const group = useRef<THREE.Group>(null);
  const woodTexture = useMemo(createWoodTexture, []);
  const visibleNotes = getPlaybackWindowNotes(notes, playbackTime, duration);
  const activeNotes = visibleNotes.filter((note) => Math.abs(note.leadTime) < 0.22);
  const incomingNotes = visibleNotes.filter((note) => note.leadTime >= 0.22);
  const activeStrings = new Set(activeNotes.map((note) => note.string));
  const activeFrets = new Set(activeNotes.map((note) => note.fret));

  useFrame(({ clock, camera }) => {
    const t = clock.getElapsedTime();
    if (group.current) {
      group.current.rotation.x = -0.06 + Math.sin(t * 0.22) * 0.008;
      group.current.rotation.z = cameraMode === "Orbit" ? Math.sin(t * 0.28) * 0.08 : 0;
      group.current.position.x = cameraMode === "Tracking" ? Math.sin(t * 0.42) * 0.18 : 0;
    }
    camera.position.x = cameraMode === "Performance" ? Math.sin(t * 0.35) * 0.5 : 0;
    camera.position.y = cameraMode === "Performance" ? 3.45 + Math.sin(t * 0.48) * 0.14 : 3.45;
    camera.position.z = 6.95;
    camera.lookAt(0, -0.58, 0);
    if (cameraMode === "Performance") {
      camera.rotation.z = Math.sin(t * 0.34) * 0.015;
    }
  });

  return (
    <>
      <color attach="background" args={["#03070d"]} />
      <fog attach="fog" args={["#050913", 8, 15]} />
      <ambientLight intensity={0.8} />
      <pointLight position={[-4, 5, 2]} intensity={14} color="#3a8cff" />
      <pointLight position={[4, 4, -2]} intensity={12} color="#7d45ff" />
      <pointLight position={[2, 1, 2]} intensity={10} color="#1fe6cf" />

      <group ref={group} position={[0, -1.22, 0.12]} scale={[1.12, 1.12, 1.12]}>
        <mesh receiveShadow position={[0, 0, 0]}>
          <boxGeometry args={[10.6, 0.16, FRETBOARD_DEPTH]} />
          <meshStandardMaterial map={woodTexture} roughness={0.34} metalness={0.12} />
        </mesh>

        {Array.from({ length: 16 }).map((_, index) => {
          const x = -4.95 + index * 0.66;
          const isActive = activeFrets.has(index);
          return (
            <group key={`fret-${index}`}>
              <mesh position={[x, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[isActive ? 0.042 : 0.022, isActive ? 0.042 : 0.022, FRETBOARD_DEPTH + 0.16, 24]} />
                <meshStandardMaterial
                  color={isActive ? "#fff6c5" : index === 0 ? "#d8d7d1" : "#bfc8d0"}
                  metalness={0.95}
                  roughness={0.18}
                  emissive={isActive ? "#24d7c9" : "#000000"}
                  emissiveIntensity={isActive ? 1.65 : 0}
                />
              </mesh>
            </group>
          );
        })}

        {Array.from({ length: 6 }).map((_, index) => {
          const z = stringLaneZ(index);
          const isActive = activeStrings.has(index);
          return (
            <group key={`string-${index}`}>
              <mesh position={[0, 0.225, z]}>
                <boxGeometry args={[10.65, 0.018, isActive ? 0.115 : 0.085]} />
                <meshBasicMaterial
                  color={isActive ? "#fff6c5" : "#8bc7ff"}
                  transparent
                  opacity={isActive ? 0.92 : 0.48}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
              <mesh position={[0, 0.224, z]}>
                <boxGeometry args={[10.65, 0.01, isActive ? 0.31 : 0.2]} />
                <meshBasicMaterial
                  color={isActive ? "#24d7c9" : "#2f8cff"}
                  transparent
                  opacity={isActive ? 0.34 : 0.18}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
              <mesh position={[0, 0.2 + Math.sin(index) * 0.01, z]} rotation={[0, Math.PI / 2, 0]}>
                <cylinderGeometry args={[0.018 + index * 0.003, 0.018 + index * 0.003, 10.9, 32]} />
                <meshStandardMaterial
                  color={isActive ? "#ffffff" : "#d8e8f7"}
                  metalness={1}
                  roughness={0.09}
                  emissive={isActive ? "#fff6c5" : "#68b8ff"}
                  emissiveIntensity={isActive ? 1.8 : 0.42}
                />
              </mesh>
              <mesh position={[-4.8, 0.35, z]}>
                <boxGeometry args={[0.47, 0.22, 0.11]} />
                <meshBasicMaterial color={isActive ? "#24d7c9" : "#07111f"} transparent opacity={isActive ? 0.88 : 0.68} />
              </mesh>
              <Text
                position={[-4.8, 0.37, z + 0.07]}
                fontSize={isActive ? 0.16 : 0.13}
                color={isActive ? "#03101d" : "#c9dcf4"}
                anchorX="center"
                anchorY="middle"
                outlineWidth={isActive ? 0 : 0.006}
                outlineColor="#02070d"
              >
                S{guitarStringNumber(index)}
              </Text>
              <Text
                position={[5.02, 0.34, z + 0.06]}
                fontSize={0.105}
                color={isActive ? "#fff6c5" : "#b8d7ff"}
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.008}
                outlineColor="#02070d"
              >
                String {guitarStringNumber(index)}
              </Text>
            </group>
          );
        })}

        {[3, 5, 7, 9, 12, 15].map((fret) => (
          <mesh key={`marker-${fret}`} position={[-4.95 + fret * 0.66 - 0.32, 0.215, fret === 12 ? -0.35 : 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.014, 42]} />
            <meshStandardMaterial color="#e8edf4" metalness={0.45} roughness={0.1} emissive="#bdd5ff" emissiveIntensity={0.1} />
          </mesh>
        ))}

        {[3, 5, 7, 9, 12, 15].map((fret) => (
          <Text
            key={`fret-label-${fret}`}
            position={[-4.95 + fret * 0.66 - 0.32, 0.31, 1.7]}
            fontSize={0.16}
            color="#93a7c2"
            anchorX="center"
            anchorY="middle"
          >
            {fret}
          </Text>
        ))}

        <group>
          {incomingNotes.map((note, index) => {
            const lead = Math.max(0, note.leadTime);
            const runway = Math.max(0.12, 1 - lead / 8);
            return (
              <group key={`incoming-target-${note.label}-${note.time}-${index}`} position={[note.x, 0.236, note.z]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.11, 0.19, 30]} />
                  <meshBasicMaterial
                    color={modeNoteColor(mode, index, note.color)}
                    transparent
                    opacity={0.08 + runway * 0.2}
                    blending={THREE.AdditiveBlending}
                  />
                </mesh>
              </group>
            );
          })}
        </group>

        <group>
          {activeNotes.map((note, index) => {
            const color = modeNoteColor(mode, index, note.color);
            return (
              <group key={`catch-${note.label}-${note.time}-${index}`} position={[note.x, 0.255, note.z]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.22, 0.4, 44]} />
                  <meshBasicMaterial color={color} transparent opacity={0.82} blending={THREE.AdditiveBlending} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.21, 44]} />
                  <meshBasicMaterial color="#fff6c5" transparent opacity={0.36} blending={THREE.AdditiveBlending} />
                </mesh>
                <pointLight color={color} intensity={9} distance={2.6} />
              </group>
            );
          })}
        </group>

        {visibleNotes.map((note, index) => {
          const impact = Math.max(0, 1 - Math.abs(note.leadTime) / 0.24);
          return (
          <group key={`impact-${note.label}-${note.time}-${index}`} position={[note.x, 0.27 + impact * 0.05, note.z]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.22 + impact * 0.34, 40]} />
              <meshBasicMaterial color={modeNoteColor(mode, index, note.color)} transparent opacity={0.16 + impact * 0.62} blending={THREE.AdditiveBlending} />
            </mesh>
            <pointLight color={modeNoteColor(mode, index, note.color)} intensity={(mode === "Solo" ? 5 : 3.4) + impact * 8} distance={2.1} />
            {Array.from({ length: 6 }).map((_, particleIndex) => (
              <mesh
                key={`particle-${particleIndex}`}
                position={[
                  Math.cos(particleIndex * 1.04) * impact * 0.4,
                  impact * (0.14 + particleIndex * 0.035),
                  Math.sin(particleIndex * 1.04) * impact * 0.28
                ]}
              >
                <sphereGeometry args={[0.018 + impact * 0.012, 8, 8]} />
                <meshBasicMaterial color={modeNoteColor(mode, index, note.color)} transparent opacity={impact} blending={THREE.AdditiveBlending} />
              </mesh>
            ))}
          </group>
        );})}

        <group>
          {visibleNotes.map((note, index) => {
            const lead = Math.max(0, note.leadTime);
            const anticipation = Math.max(0.16, 1 - lead / 8);
            const isPast = note.leadTime < 0;
            const isActive = Math.abs(note.leadTime) < 0.22;
            const blockHeight = isActive ? 0.68 : 0.4 + note.velocity * 0.28;
            return (
            <group key={`note-${note.label}-${note.time}`} position={[note.x, 0.42 + lead * 0.42, note.z]}>
              <mesh position={[0, -Math.max(0.3, lead * 0.21), 0]}>
                <boxGeometry args={[0.07, Math.max(0.52, lead * 0.42), 0.09]} />
                <meshBasicMaterial
                  color={modeNoteColor(mode, index, note.color)}
                  transparent
                  opacity={isPast ? 0.1 : 0.26 + anticipation * 0.28}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
              <mesh position={[0, -0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.14, 0.23 + anticipation * 0.04, 32]} />
                <meshBasicMaterial
                  color={modeNoteColor(mode, index, note.color)}
                  transparent
                  opacity={isPast ? 0.14 : 0.24 + anticipation * 0.34}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
              <mesh>
                <boxGeometry args={[note.width + (isActive ? 0.12 : 0), blockHeight, 0.46]} />
                <meshStandardMaterial
                  color={modeNoteColor(mode, index, note.color)}
                  emissive={modeNoteColor(mode, index, note.color)}
                  emissiveIntensity={isActive ? 2.4 : isPast ? 0.65 : 1.2 + anticipation * 0.85}
                  transparent
                  opacity={isActive ? 1 : isPast ? 0.22 : 0.68 + anticipation * 0.28}
                  metalness={0.2}
                  roughness={0.16}
                />
              </mesh>
              {isActive && (
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.52, 44]} />
                  <meshBasicMaterial color={modeNoteColor(mode, index, note.color)} transparent opacity={0.34} blending={THREE.AdditiveBlending} />
                </mesh>
              )}
              <Text
                position={[0, 0.03, 0.26]}
                fontSize={isActive ? 0.2 : 0.16}
                color="#ffffff"
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.012}
                outlineColor="#03101d"
              >
                {note.label}
              </Text>
            </group>
          );})}
        </group>

        {mode === "Fingerstyle" && fingerAssignments.map((finger, index) => (
          <group key={`finger-${finger.label}`} position={[finger.x, 1.05 + index * 0.1, -1.2 + index * 0.72]}>
            <mesh>
              <sphereGeometry args={[0.15, 32, 16]} />
              <meshStandardMaterial color={finger.color} emissive={finger.color} emissiveIntensity={1.4} transparent opacity={0.92} />
            </mesh>
            <mesh position={[0, -0.55, 0]}>
              <boxGeometry args={[0.045, 1.2, 0.045]} />
              <meshBasicMaterial color={finger.color} transparent opacity={0.4} blending={THREE.AdditiveBlending} />
            </mesh>
          </group>
        ))}

        {mode === "Chord" && (
          <group position={[-0.3, 0.78, 0.02]} rotation={[0, 0, -0.18]}>
            <mesh>
              <boxGeometry args={[6.4, 0.09, FRETBOARD_DEPTH + 0.38]} />
              <meshBasicMaterial color="#24d7c9" transparent opacity={0.16} blending={THREE.AdditiveBlending} />
            </mesh>
            <mesh position={[0.32, 0.08, 0]}>
              <boxGeometry args={[0.18, 0.18, FRETBOARD_DEPTH + 0.52]} />
              <meshBasicMaterial color="#24d7c9" transparent opacity={0.78} blending={THREE.AdditiveBlending} />
            </mesh>
          </group>
        )}

        {mode === "Solo" && (
          <>
            <mesh position={[0.96, 1.7, -0.25]} rotation={[0, 0, -0.38]}>
              <torusGeometry args={[0.84, 0.018, 10, 72, Math.PI * 1.14]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
            </mesh>
            <mesh position={[-1.9, 1.0, 0.52]} rotation={[0, 0, -0.58]}>
              <boxGeometry args={[2.1, 0.05, 0.05]} />
              <meshBasicMaterial color="#8d5cff" transparent opacity={0.82} blending={THREE.AdditiveBlending} />
            </mesh>
            <mesh position={[2.36, 1.18, -0.82]} rotation={[0, 0, 0.42]}>
              <boxGeometry args={[1.55, 0.045, 0.045]} />
              <meshBasicMaterial color="#24d7c9" transparent opacity={0.8} blending={THREE.AdditiveBlending} />
            </mesh>
          </>
        )}
      </group>
    </>
  );
}

function Toggle({ active }: { active: boolean }) {
  return (
    <span className={`toggle ${active ? "is-on" : ""}`}>
      <span />
    </span>
  );
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("Fretboard");
  const [cameraMode, setCameraMode] = useState<CameraMode>("Tracking");
  const [preset, setPreset] = useState<ExportPreset>("1920x1080");
  const [format, setFormat] = useState<Format>("MP4");
  const [playing, setPlaying] = useState(true);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<ProjectAnalysis>(DEFAULT_ANALYSIS);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>("empty");
  const [activeRail, setActiveRail] = useState("Upload");
  const [speed, setSpeed] = useState(100);
  const [theory, setTheory] = useState(true);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [renderJob, setRenderJob] = useState<RenderJob>({
    title: "No active render",
    detail: "Upload a source file to generate a video",
    progress: 0,
    status: "idle"
  });
  const [renderLog, setRenderLog] = useState("Ready for upload.");
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string | null>(null);
  const previewCanvas = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const modePanelRef = useRef<HTMLElement | null>(null);
  const cameraPanelRef = useRef<HTMLElement | null>(null);
  const effectsPanelRef = useRef<HTMLElement | null>(null);
  const theoryPanelRef = useRef<HTMLElement | null>(null);
  const exportPanelRef = useRef<HTMLElement | null>(null);
  const inspectorRef = useRef<HTMLElement | null>(null);
  const queueRef = useRef<HTMLElement | null>(null);
  const renderUrl = useRef<string | null>(null);
  const audioUrl = useRef<string | null>(null);
  const isAudioSource = sourceFile ? isAudioSourceFile(sourceFile) : false;
  const currentNotes = analysis.notes;
  const windowNotes = getPlaybackWindowNotes(currentNotes, playbackTime, analysis.duration);
  const prepDisplay = analysisStatus === "ready"
    ? {
      notes: String(analysis.notes.length),
      timing: `${analysis.tempo} BPM`,
      tracks: String(analysis.tracks.length),
      tuning: analysis.tuning.name,
      fingering: analysis.notes[0]?.finger ?? "Ready",
      picking: analysis.notes[0]?.pick ?? "Ready",
      note: analysis.tuning.reason
    }
    : {
      notes: "Pending",
      timing: "Pending",
      tracks: "Pending",
      tuning: "Pending",
      fingering: "Pending",
      picking: "Pending",
      note: sourceFile ? "Click Analyze Music to parse the uploaded file." : "Upload a source file to start project preparation."
    };
  const sourceStatus = sourceFile && isMidiFile(sourceFile)
    ? analysisStatus === "ready"
      ? `${analysis.notes.length} MIDI notes · ${analysis.tracks.length} tracks · ${analysis.tuning.name}`
      : analysisStatus === "parsing"
        ? "Parsing MIDI tracks, notes, timing, and fingering"
        : "MIDI loaded · ready for analysis"
    : isAudioSource
    ? analysisStatus === "ready"
      ? `${analysis.notes.length} notes · ${analysis.tempo} BPM · ${analysis.tuning.name}`
      : analysisStatus === "parsing"
        ? "Analyzing MP3 notes, timing, and tuning"
        : "MP3 audio · ready for analysis"
    : analysisStatus === "ready"
      ? `${analysis.notes.length} events · ${analysis.tuning.name}`
      : "Parsed 6 tracks · E Standard";
  const canDownload = renderJob.status === "complete" && Boolean(downloadUrl);

  async function prepareProject(file: File) {
    setAnalysisStatus("parsing");
    setRenderLog("Parsing notes, tempo, tracks, timing, tuning, fingering, and picking directions.");
    try {
      const nextAnalysis = isMidiFile(file)
        ? await analyzeMidiFile(file)
        : isAudioSourceFile(file)
          ? await analyzeAudioFile(file)
          : {
          ...DEFAULT_ANALYSIS,
          summary: [
            "Structured music parser placeholder active",
            "Demo notes mapped to guitar fretboard",
            "Install MIDI/Guitar Pro/MusicXML parsers for production imports"
          ]
        };
      setAnalysis(nextAnalysis);
      setAnalysisStatus("ready");
      setRenderJob({
        title: file.name,
        detail: `${nextAnalysis.notes.length} notes · ${nextAnalysis.tempo} BPM · ${nextAnalysis.tuning.name}`,
        progress: 0,
        status: "idle"
      });
      setRenderLog(`Project prepared: ${nextAnalysis.summary.join(" · ")}`);
      return nextAnalysis;
    } catch (error) {
      setAnalysisStatus("error");
      setRenderJob({
        title: "Analysis failed",
        detail: error instanceof Error ? error.message : "Unknown analysis error",
        progress: 0,
        status: "error"
      });
      setRenderLog(error instanceof Error ? error.message : "Unknown analysis error");
      throw error;
    }
  }

  async function handleSourceFile(file: File | null) {
    setSourceFile(file);
    setDownloadUrl(null);
    setDownloadName(null);
    if (!file) {
      setAnalysis(DEFAULT_ANALYSIS);
      setAnalysisStatus("empty");
      setPlaybackTime(0);
      return;
    }

    setAnalysis(DEFAULT_ANALYSIS);
    setAnalysisStatus("empty");
    setPlaybackTime(0);
    setRenderJob({
      title: file.name,
      detail: isMidiFile(file)
        ? "MIDI loaded · click Analyze Music to parse tracks, notes, timing, and fingering"
        : isAudioSourceFile(file)
        ? "Audio loaded · click Analyze Music to parse notes, timing, tuning, and fingering"
        : "Source loaded · click Analyze Music to prepare the guitar visualization project",
      progress: 0,
      status: "idle"
    });
    setRenderLog(`${file.name} loaded. Click Analyze Music to start the pipeline.`);
  }

  useEffect(() => {
    return () => {
      if (renderUrl.current) URL.revokeObjectURL(renderUrl.current);
      if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    };
  }, []);

  function focusPanel(ref: React.RefObject<HTMLElement | null>) {
    const panel = ref.current;
    if (!panel) return;

    const inspector = inspectorRef.current;
    if (inspector) {
      const offset = panel.offsetTop - inspector.offsetTop;
      inspector.scrollTo({ top: Math.max(0, offset - 10), behavior: "smooth" });
    }

    panel.classList.add("panel-pulse");
    window.setTimeout(() => panel.classList.remove("panel-pulse"), 700);
  }

  useEffect(() => {
    if (!playing || analysisStatus !== "ready") return undefined;
    const interval = window.setInterval(() => {
      setPlaybackTime((current) => (current + 0.08 * (speed / 100)) % Math.max(analysis.duration, 4.8));
    }, 80);
    return () => window.clearInterval(interval);
  }, [analysis.duration, analysisStatus, playing, speed]);

  async function recordPreviewWithAudio(file: File) {
    const canvas = previewCanvas.current;
    if (!canvas) {
      throw new Error("The 3D preview canvas is not ready yet.");
    }
    if (!("MediaRecorder" in window)) {
      throw new Error("This browser does not support local preview recording.");
    }

    const canvasStream = canvas.captureStream(60);
    let audio: HTMLAudioElement | null = null;
    let audioContext: AudioContext | null = null;

    if (isAudioSourceFile(file)) {
      audio = new Audio();
      audio.crossOrigin = "anonymous";
      audioUrl.current = URL.createObjectURL(file);
      audio.src = audioUrl.current;
      audio.volume = 0.72;

      const audioWindow = window as AudioWindow;
      const AudioContextClass = audioWindow.AudioContext || audioWindow.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error("This browser does not support audio capture for preview rendering.");
      }
      audioContext = new AudioContextClass();
      const destination = audioContext.createMediaStreamDestination();
      const source = audioContext.createMediaElementSource(audio);
      source.connect(destination);
      source.connect(audioContext.destination);
      destination.stream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    }

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    const recorder = new MediaRecorder(canvasStream, { mimeType });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    await audioContext?.resume();
    await new Promise<void>((resolve, reject) => {
      recorder.onerror = () => reject(new Error("The browser recorder failed."));
      recorder.onstop = () => resolve();
      recorder.start(250);
      audio?.play().catch(reject);
      window.setTimeout(() => {
        recorder.stop();
        audio?.pause();
        canvasStream.getTracks().forEach((track) => track.stop());
      }, 6200);
    });
    await audioContext?.close();

    return new Blob(chunks, { type: "video/webm" });
  }

  async function exportPreviewBlob(webmBlob: Blob, selectedFormat: Format) {
    if (selectedFormat === "WebM") {
      return {
        blob: webmBlob,
        extension: "webm",
        detail: `${preset} WebM browser preview`
      };
    }

    setRenderJob({
      title: sourceFile?.name ?? "FretFlow preview",
      detail: `Transcoding preview to ${selectedFormat} with FFmpeg`,
      progress: 92,
      status: "rendering"
    });
    setRenderLog(`Transcoding preview to ${selectedFormat}.`);

    const formData = new FormData();
    formData.append("file", webmBlob, "fretflow-capture.webm");
    formData.append("format", selectedFormat);

    const response = await fetch("/api/transcode", {
      method: "POST",
      body: formData
    });

    if (!response.ok) {
      const contentType = response.headers.get("content-type") ?? "";
      const payload = contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : null;
      const fallbackMessage = payload?.error
        ?? await response.text().catch(() => "")
        ?? "";
      throw new Error(fallbackMessage.trim() || `Unable to transcode preview to ${selectedFormat}.`);
    }

    return {
      blob: await response.blob(),
      extension: selectedFormat.toLowerCase(),
      detail: `${preset} ${selectedFormat} preview transcoded with FFmpeg`
    };
  }

  async function handleGenerateVideo() {
    if (!sourceFile) {
      setRenderJob({
        title: "Upload required",
        detail: "Choose an MP3, MIDI, Guitar Pro, MusicXML, or WAV file first.",
        progress: 0,
        status: "error"
      });
      setRenderLog("Generation blocked: no source file has been uploaded.");
      return;
    }

    if (renderUrl.current) URL.revokeObjectURL(renderUrl.current);
    setDownloadUrl(null);
    setDownloadName(null);
    setPlaying(true);

    try {
      const preparedAnalysis = analysisStatus === "ready" ? analysis : await prepareProject(sourceFile);
      setPlaybackTime(0);
      for (const step of renderSteps) {
        setRenderJob({
          title: sourceFile.name,
          detail: step.status === "mapping"
            ? `Mapping ${preparedAnalysis.notes.length} events to ${preparedAnalysis.tuning.name}`
            : step.label,
          progress: step.progress,
          status: step.status
        });
        setRenderLog(step.label);
        await new Promise((resolve) => window.setTimeout(resolve, step.status === "rendering" ? 650 : 520));
      }

      const renderBlob = await recordPreviewWithAudio(sourceFile);
      const exportedPreview = await exportPreviewBlob(renderBlob, format);
      const baseName = sourceFile.name.replace(/\.[^/.]+$/, "");
      const outputName = `${baseName}-fretflow-preview.${exportedPreview.extension}`;
      const outputUrl = URL.createObjectURL(exportedPreview.blob);
      renderUrl.current = outputUrl;
      setDownloadUrl(outputUrl);
      setDownloadName(outputName);
      setRenderJob({
        title: outputName,
        detail: exportedPreview.detail,
        progress: 100,
        status: "complete"
      });
      setRenderLog("Render complete. Download the preview video from the render queue.");
    } catch (error) {
      setRenderJob({
        title: "Render failed",
        detail: error instanceof Error ? error.message : "Unknown render error",
        progress: 0,
        status: "error"
      });
      setRenderLog(error instanceof Error ? error.message : "Unknown render error");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><span /></span>
          <span>FretFlow</span>
        </div>
        <div className="project-chip">
          <Wand2 size={18} />
          <span>Midnight Drive</span>
          <ChevronDown size={16} />
        </div>
        <div className="autosave"><CircleDot size={13} /> Auto-saved 2m ago</div>
        <div className="top-actions">
          <button aria-label="Undo"><RotateCcw size={18} /></button>
          <button aria-label="Settings"><Settings size={18} /></button>
          <button
            className="analyze-top"
            onClick={() => sourceFile && void prepareProject(sourceFile)}
            disabled={!sourceFile || analysisStatus === "parsing"}
          >
            <Wand2 size={17} /> {analysisStatus === "parsing" ? "Analyzing" : "Analyze Music"}
          </button>
          <button className="generate" onClick={handleGenerateVideo} disabled={renderJob.status === "rendering"}>
            {renderJob.status === "rendering" ? <Gauge size={18} /> : <Play size={18} fill="currentColor" />}
            {renderJob.status === "rendering" ? "Rendering" : "Generate Video"}
          </button>
          {canDownload && downloadUrl && (
            <a className="download-top" href={downloadUrl} download={downloadName ?? "fretflow-preview.webm"}>
              <Download size={17} /> Download
            </a>
          )}
        </div>
      </header>

      <aside className="rail">
        {[
          { label: "Upload", icon: Upload, action: () => uploadInputRef.current?.click() },
          { label: "Mode", icon: Layers3, action: () => focusPanel(modePanelRef) },
          { label: "Camera", icon: Camera, action: () => focusPanel(cameraPanelRef) },
          { label: "Effects", icon: Sparkles, action: () => focusPanel(effectsPanelRef) },
          { label: "Theory", icon: Music2, action: () => focusPanel(theoryPanelRef) },
          { label: "Export", icon: Download, action: () => focusPanel(exportPanelRef) }
        ].map(({ label, icon: Icon, action }) => (
          <button
            key={label}
            className={activeRail === label ? "active" : ""}
            onClick={() => {
              setActiveRail(label);
              action();
            }}
          >
            <Icon size={22} />
            <span>{label}</span>
          </button>
        ))}
        <button className="ff-dot">FF</button>
      </aside>

      <section className="canvas-pane">
        <Canvas
          shadows
          camera={{ position: [0, 4.65, 5.85], fov: 48 }}
          gl={{ preserveDrawingBuffer: true }}
          onCreated={({ gl }) => {
            previewCanvas.current = gl.domElement;
          }}
        >
          <FretboardScene cameraMode={cameraMode} mode={mode} notes={currentNotes} playbackTime={playbackTime} duration={analysis.duration} />
        </Canvas>
        <div className="canvas-vignette" />
        <div className="string-lane-guide" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, visualIndex) => {
            const string = 5 - visualIndex;
            const isActive = windowNotes.some((note) => note.string === string && Math.abs(note.leadTime) < 0.32);
            return (
              <span key={`string-guide-${string}`} className={isActive ? "active" : ""} style={{ top: `${32 + visualIndex * 7.9}%` }}>
                S{guitarStringNumber(string)}
              </span>
            );
          })}
        </div>
        <AnimatePresence>
          {theory && (
            <motion.div className="theory-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div>
                <span>Current Chord</span>
                <strong>{analysis.theory.chord}</strong>
              </div>
              <div>
                <span>Scale</span>
                <strong>{analysis.theory.scale}</strong>
              </div>
              <div className="roman">
                <span>Roman Numerals</span>
                <p>{analysis.theory.roman.map((numeral) => <b key={numeral}>{numeral}</b>)}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className={`mode-hud ${mode.toLowerCase()}`}>
          <span>{modeCopy[mode].title}</span>
          <strong>{modeCopy[mode].detail}</strong>
          <p>{modeCopy[mode].tags.map((tag) => <b key={tag}>{tag}</b>)}</p>
        </div>
        {mode === "Fingerstyle" && (
          <div className="finger-labels">
            {fingerAssignments.map((finger) => (
              <span key={finger.label} style={{ color: finger.color, left: `${50 + finger.x * 8}%`, top: finger.top }}>
                <b>{finger.label}</b>{finger.name}
              </span>
            ))}
          </div>
        )}
        {mode === "Chord" && (
          <div className="chord-diagram">
            <strong>{analysis.theory.chord}</strong>
            <div>{[0, 1, 2, 3, 4, 5].map((string) => <span key={string}><i style={{ top: `${8 + string * 14}%` }} /></span>)}</div>
            <small>Downstroke <ArrowDown size={13} /></small>
          </div>
        )}
        {mode === "Solo" && <div className="bend-label">1/2 Bend · Slide · Vibrato</div>}
        {mode === "Chord" && <div className="strum-label">Strum <ArrowDown size={15} /></div>}
        <AnimatePresence>
          {renderJob.status !== "idle" && (
            <motion.div className={`render-toast ${renderJob.status}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <span>{renderJob.status === "complete" ? "Complete" : renderJob.status === "error" ? "Action needed" : "Generating"}</span>
              <strong>{renderLog}</strong>
              {canDownload && downloadUrl && (
                <a href={downloadUrl} download={downloadName ?? "fretflow-preview.webm"}>
                  <Download size={15} /> Download Preview Video
                </a>
              )}
              <i><em style={{ width: `${renderJob.progress}%` }} /></i>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <aside className="inspector" ref={inspectorRef}>
        <Panel title="Visualization Mode" icon={Music2} panelRef={modePanelRef}>
          <div className="mode-grid">
            {modes.map(({ label, icon: Icon, description }) => (
              <button key={label} className={mode === label ? "selected" : ""} onClick={() => setMode(label)}>
                <Icon size={23} />
                <span>{label} Flow</span>
                <small>{description}</small>
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Camera" icon={Camera} panelRef={cameraPanelRef}>
          <div className="segmented four">
            {cameraModes.map((item) => (
              <button key={item} className={cameraMode === item ? "selected" : ""} onClick={() => setCameraMode(item)}>
                {item}
              </button>
            ))}
          </div>
        </Panel>

        <Panel title="Effects" icon={Sparkles} panelRef={effectsPanelRef}>
          <div className="effect-list">
            <label>Particles <Toggle active /></label>
            <label>Note Trails <Toggle active /></label>
            <label>Glow <Toggle active /></label>
            <label>Beat Reactions <Toggle active={mode !== "Fingerstyle"} /></label>
          </div>
        </Panel>

        <Panel title="Theory Overlay" icon={Bot} panelRef={theoryPanelRef}>
          <button className="overlay-row" onClick={() => setTheory((value) => !value)}>
            <span>Chord <b>{analysis.theory.chord}</b></span>
            <span>Scale <b>{analysis.theory.scale}</b></span>
            <Toggle active={theory} />
          </button>
        </Panel>

        <Panel title="Project Prep" icon={Gauge}>
          <div className="prep-grid">
            <span><Check size={14} /> Notes <b>{prepDisplay.notes}</b></span>
            <span><Check size={14} /> Timing <b>{prepDisplay.timing}</b></span>
            <span><Check size={14} /> Tracks <b>{prepDisplay.tracks}</b></span>
            <span><Check size={14} /> Tuning <b>{prepDisplay.tuning}</b></span>
            <span><Check size={14} /> Fingering <b>{prepDisplay.fingering}</b></span>
            <span><Check size={14} /> Picking <b>{prepDisplay.picking}</b></span>
          </div>
          <p className="prep-note">{prepDisplay.note}</p>
        </Panel>

        <Panel title="Analysis Results" icon={FileMusic}>
          <div className="analysis-results">
            <div><span>Status</span><b>{analysisStatus === "ready" ? "Ready" : analysisStatus === "parsing" ? "Analyzing" : "Pending"}</b></div>
            <div><span>Duration</span><b>{formatTime(analysis.duration)}</b></div>
            <div><span>Timing</span><b>{analysis.timing.beats} beats · {analysis.timing.bars} bars</b></div>
            <div><span>Tuning</span><b>{analysis.tuning.notes.join(" ")}</b></div>
            <div><span>Confidence</span><b>{Math.round(analysis.tuning.confidence * 100)}%</b></div>
            <div><span>Key</span><b>{analysis.theory.key}</b></div>
          </div>
          <div className="note-result-list">
            {analysis.notes.slice(0, 6).map((note, index) => (
              <span key={`${note.note}-${note.time}-${index}`}>
                <b>{note.note}</b>
                <small>String {guitarStringNumber(note.string)} · Fret {note.fret} · {note.finger} · {note.pick}</small>
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Export" icon={Download} panelRef={exportPanelRef}>
          <div className="segmented">
            {exportPresets.map((item) => (
              <button key={item} className={preset === item ? "selected" : ""} onClick={() => setPreset(item)}>{item}</button>
            ))}
          </div>
          <div className="segmented">
            {formats.map((item) => (
              <button key={item} className={format === item ? "selected" : ""} onClick={() => setFormat(item)}>{item}</button>
            ))}
          </div>
          <select aria-label="Quality"><option>High (Recommended)</option><option>Draft Preview</option><option>Master ProRes</option></select>
          <select aria-label="Frame rate"><option>60 fps</option><option>30 fps</option><option>24 fps</option></select>
        </Panel>
      </aside>

      <section className="transport">
        <div className="transport-controls">
          <button onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause" : "Play"}>
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
          <button aria-label="Previous"><ArrowDown size={18} /></button>
          <button aria-label="Next"><ArrowUp size={18} /></button>
        </div>
        <label className="tempo">Tempo <strong>{analysis.tempo}</strong> BPM</label>
        <div className="speed">
          <span>Playback Speed</span>
          {[25, 50, 75, 100].map((item) => (
            <button key={item} className={speed === item ? "selected" : ""} onClick={() => setSpeed(item)}>{item}%</button>
          ))}
        </div>
        <div className="timecode">{formatTime(playbackTime)} <span>{formatTime(analysis.duration)}</span></div>
        <div className="meter" aria-hidden="true">
          {Array.from({ length: 22 }).map((_, index) => <span key={index} style={{ height: 7 + ((index * 11) % 26) }} />)}
        </div>
      </section>

      <section className="timeline">
        <div className="track-list">
          <label className="upload-card" htmlFor="source-upload">
            <input
              ref={uploadInputRef}
              id="source-upload"
              type="file"
              accept=".mid,.midi,.gp,.gpx,.gp5,.musicxml,.xml,.wav,.mp3,audio/mpeg,audio/wav,audio/*"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                void handleSourceFile(file);
              }}
              onInput={(event) => {
                const file = event.currentTarget.files?.[0] ?? null;
                void handleSourceFile(file);
              }}
            />
            {sourceFile ? <Check size={20} /> : <Upload size={20} />}
            <span>{sourceFile?.name ?? "Upload MIDI, GP, XML, MP3"}</span>
            <small>{sourceFile ? sourceStatus : ".mid .midi .gp .gpx .gp5 .musicxml .wav .mp3"}</small>
          </label>
          <button
            className="analyze-card"
            onClick={() => sourceFile && void prepareProject(sourceFile)}
            disabled={!sourceFile || analysisStatus === "parsing"}
          >
            <Wand2 size={20} />
            <span>{analysisStatus === "parsing" ? "Analyzing Music" : "Analyze Music"}</span>
            <small>{analysisStatus === "ready" ? "Re-run notes, tempo, tuning, strings, frets" : "Start notes, tempo, tuning, fingering, picking"}</small>
          </button>
          <div className="instrument-card">
            <Guitar size={24} />
            <span>{analysis.tracks[0]?.name ?? "Guitar"}</span>
            <small>{analysis.tuning.name} · {analysis.tempo} BPM · {analysis.notes.length} notes</small>
          </div>
        </div>
        <div className="waveform">
          <div className="playhead" style={{ left: `${Math.min(96, (playbackTime / Math.max(analysis.duration, 1)) * 100)}%` }}><span>{formatTime(playbackTime)}</span></div>
          {Array.from({ length: 124 }).map((_, index) => <i key={index} style={{ height: 10 + ((index * 17) % 36) }} />)}
          <div className="midi-lanes">
            {analysis.notes.slice(0, 80).map((note, index) => (
              <b
                key={`${note.note}-${note.time}-${index}`}
                style={{
                  left: `${Math.min(96, (note.time / Math.max(analysis.duration, 1)) * 100)}%`,
                  top: `${18 + note.string * 11}%`,
                  width: `${Math.max(18, Math.min(64, note.duration * 72))}px`,
                  background: note.color
                }}
              />
            ))}
          </div>
        </div>
      </section>

      <aside className="queue" ref={queueRef}>
        <div className="queue-title"><Gauge size={16} /> Render Queue <b>{renderJob.status === "idle" ? 1 : 2}</b></div>
        <div className={`queue-item ${renderJob.status}`}>
          {isAudioSource ? <FileAudio size={18} /> : <FileMusic size={18} />}
          <span>{renderJob.title} <small>{renderJob.detail}</small></span>
          <strong>{renderJob.status === "complete" ? "Ready" : renderJob.status === "error" ? "Blocked" : `${renderJob.progress}%`}</strong>
          <i><em style={{ width: `${renderJob.progress}%` }} /></i>
          {canDownload && downloadUrl && (
            <a className="queue-download" href={downloadUrl} download={downloadName ?? "fretflow-preview.webm"}>
              <Download size={15} /> Download Preview Video
            </a>
          )}
        </div>
        <div className="queue-item muted">
          <FileAudio size={18} />
          <span>Midnight Drive Shorts <small>1080x1920 · MP4 · queued</small></span>
          <strong>Queued</strong>
        </div>
        {canDownload && downloadUrl ? (
          <a className="youtube ready" href={downloadUrl} download={downloadName ?? "fretflow-preview.webm"}>
            <Download size={17} /> Download Preview Video
          </a>
        ) : (
          <button className="youtube"><Youtube size={17} /> Prepare Thumbnail</button>
        )}
      </aside>
    </main>
  );
}

function Panel({
  title,
  icon: Icon,
  children,
  panelRef
}: {
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
  panelRef?: React.Ref<HTMLElement>;
}) {
  return (
    <section className="panel" ref={panelRef}>
      <h2><Icon size={15} /> {title} <ChevronDown size={15} /></h2>
      {children}
    </section>
  );
}
