/**
 * 효과음: 외부 파일 없이 Web Audio 로 바로 만든다 (로딩 실패 걱정 없음)
 */
import { getSaved, save } from './storage';

let ctx: AudioContext | null = null;
let enabled = getSaved().sound;
const listeners = new Set<(on: boolean) => void>();

export function soundOn() {
  return enabled;
}
export function setSound(on: boolean) {
  enabled = on;
  save({ sound: on });
  listeners.forEach((l) => l(on));
  if (on) play('click');
}
export function onSoundChange(fn: (on: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function knock(start: number, freq = 900, vol = 0.25) {
  // 나무가 부딪히는 소리: 짧은 잡음 + 높은 음
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const len = Math.floor(c.sampleRate * 0.05);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 3;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

export type SoundName =
  | 'click'
  | 'throw'
  | 'yutResult'
  | 'bonus'
  | 'move'
  | 'capture'
  | 'stack'
  | 'arrive'
  | 'myTurn'
  | 'hit'
  | 'miss'
  | 'swish'
  | 'place'
  | 'wrong'
  | 'solve'
  | 'win'
  | 'countdown'
  | 'go';

export function play(name: SoundName) {
  if (!enabled) return;
  try {
    switch (name) {
      case 'click':
        tone(660, 0, 0.07, 'triangle', 0.12);
        break;
      case 'throw':
        [0, 0.09, 0.16, 0.27, 0.33, 0.45].forEach((t, i) => knock(t, 700 + (i % 3) * 250, 0.3));
        break;
      case 'yutResult':
        tone(523, 0, 0.12, 'triangle');
        tone(784, 0.1, 0.18, 'triangle');
        break;
      case 'bonus':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.08, 0.16, 'triangle', 0.16));
        break;
      case 'move':
        knock(0, 1200, 0.18);
        break;
      case 'capture':
        tone(300, 0, 0.18, 'square', 0.12, 150);
        [784, 988, 1175].forEach((f, i) => tone(f, 0.15 + i * 0.07, 0.15, 'triangle', 0.15));
        break;
      case 'stack':
        tone(440, 0, 0.1, 'triangle');
        tone(660, 0.08, 0.14, 'triangle');
        break;
      case 'arrive':
        [659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.2, 'sine', 0.18));
        break;
      case 'myTurn':
        tone(880, 0, 0.14, 'sine', 0.2);
        tone(1318, 0.14, 0.24, 'sine', 0.2);
        break;
      case 'hit':
        tone(180, 0, 0.25, 'sine', 0.3, 90);
        [1046, 1318, 1568].forEach((f, i) => tone(f, 0.1 + i * 0.07, 0.2, 'triangle', 0.14));
        break;
      case 'miss':
        knock(0, 300, 0.3);
        tone(220, 0.02, 0.25, 'sine', 0.12, 160);
        break;
      case 'swish':
        tone(500, 0, 0.25, 'sawtooth', 0.04, 1200);
        break;
      case 'place':
        knock(0, 1500, 0.2);
        break;
      case 'wrong':
        tone(220, 0, 0.15, 'square', 0.08);
        tone(196, 0.13, 0.2, 'square', 0.08);
        break;
      case 'solve':
        [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.07, 0.18, 'triangle', 0.15));
        break;
      case 'win':
        [523, 523, 784, 784, 880, 880, 784].forEach((f, i) => tone(f, i * 0.14, 0.16, 'triangle', 0.17));
        tone(1046, 1.05, 0.5, 'sine', 0.2);
        break;
      case 'countdown':
        tone(660, 0, 0.12, 'sine', 0.2);
        break;
      case 'go':
        tone(990, 0, 0.3, 'sine', 0.22);
        break;
    }
  } catch {
    /* 소리가 안 나도 놀이는 계속된다 */
  }
}
