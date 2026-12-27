import './style.css';
import { FILM_DURATION, NoelCinemaFilm } from './film';

// Keyboard-only focus rings
window.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' || e.key === 'Escape' || e.key.startsWith('Arrow')) {
    document.documentElement.classList.add('is-keyboard-nav');
  }
});
window.addEventListener('pointerdown', () => {
  document.documentElement.classList.remove('is-keyboard-nav');
});

const viewport = document.getElementById('cinemaViewport')!;
const frame = document.getElementById('cinemaFrame')!;
const progressTrack = document.getElementById('progressTrack')!;
const progressFill = document.getElementById('progressFill')!;
const timecode = document.getElementById('timecode')!;
const sceneCaption = document.getElementById('sceneCaption')!;

const btnPlayPause = document.getElementById('btnPlayPause') as HTMLButtonElement;
const iconPause = document.getElementById('iconPause')!;
const iconPlay = document.getElementById('iconPlay')!;
const btnReplay = document.getElementById('btnReplay') as HTMLButtonElement;
const btnSound = document.getElementById('btnSound') as HTMLButtonElement;
const iconSoundOff = document.getElementById('iconSoundOff')!;
const iconSoundOn = document.getElementById('iconSoundOn')!;
const soundLabel = document.getElementById('soundLabel')!;
const btnExport = document.getElementById('btnExport') as HTMLButtonElement;
const exportLabel = document.getElementById('exportLabel')!;
const btnFullscreen = document.getElementById('btnFullscreen') as HTMLButtonElement;
const soundHint = document.getElementById('soundHint') as HTMLButtonElement;
const toast = document.getElementById('cinemaToast')!;

let toastTimer: number | null = null;
function showToast(msg: string): void {
  toast.textContent = msg;
  toast.classList.add('is-visible');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

let soundHintDismissed = false;
function dismissSoundHint(): void {
  soundHintDismissed = true;
  soundHint.classList.remove('is-visible');
}

// Briefly reveal a calm sound-enable pill right after opening fade, then tuck away automatically
window.setTimeout(() => {
  if (!soundHintDismissed && !film.score.isEnabled()) {
    soundHint.classList.add('is-visible');
    window.setTimeout(() => soundHint.classList.remove('is-visible'), 4200);
  }
}, 650);

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60).toString().padStart(2, '0');
  const ss = (s % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

// Auto-hide controls after 2.6s of inactivity so watching feels like a pure film
let idleTimer: number | null = null;
let isScrubbing = false;
function revealControls(keepOpen = false): void {
  viewport.classList.add('is-controls-visible');
  if (idleTimer !== null) window.clearTimeout(idleTimer);
  if (!keepOpen && !isScrubbing) {
    idleTimer = window.setTimeout(() => {
      if (!film.exporter.isExporting() && !isScrubbing) {
        viewport.classList.remove('is-controls-visible');
      }
    }, 2600);
  }
}

const film = new NoelCinemaFilm(frame, (st) => {
  const pct = (st.time / st.duration) * 100;
  progressFill.style.width = `${pct.toFixed(2)}%`;
  progressTrack.setAttribute('aria-valuenow', st.time.toFixed(1));
  timecode.textContent = `${fmt(st.time)} / ${fmt(st.duration)}`;
  sceneCaption.textContent = st.sceneLabel;

  const showPause = st.playing && !st.ended;
  iconPause.classList.toggle('is-hidden', !showPause);
  iconPlay.classList.toggle('is-hidden', showPause);

  iconSoundOn.classList.toggle('is-hidden', !st.soundOn);
  iconSoundOff.classList.toggle('is-hidden', st.soundOn);
  btnSound.classList.toggle('is-active', st.soundOn);
  soundLabel.textContent = st.soundOn ? '配乐中' : '开启配乐';
  if (st.soundOn) dismissSoundHint();

  btnExport.classList.toggle('is-recording', st.exporting);
  viewport.classList.toggle('is-exporting', st.exporting);
  exportLabel.textContent = st.exporting ? `录制中 ${fmt(st.time)}` : '导出视频';

  // Reveal replay/export bar gracefully when film concludes
  if (st.ended) {
    revealControls(true);
  }
});

// Pure viewing by default: keep controls hidden at start until pointer moves or film ends
viewport.addEventListener('pointermove', () => revealControls(false));
viewport.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).closest('.player-bar, .sound-hint')) return;
  revealControls(false);
});
frame.addEventListener('click', async () => {
  if (!film.score.isEnabled()) {
    await film.toggleSound();
    showToast('已开启圣夜原声配乐');
  } else {
    film.togglePlay();
  }
});

soundHint.addEventListener('click', async () => {
  dismissSoundHint();
  if (!film.score.isEnabled()) {
    await film.toggleSound();
    showToast('已开启圣夜原声配乐');
  }
});

btnPlayPause.addEventListener('click', () => film.togglePlay());
btnReplay.addEventListener('click', () => {
  film.replay();
  revealControls(false);
});

btnSound.addEventListener('click', async () => {
  const on = await film.toggleSound();
  showToast(on ? '圣夜原声配乐已开启' : '配乐已静音');
});

btnExport.addEventListener('click', async () => {
  if (film.exporter.isExporting()) {
    film.exporter.stop();
    showToast('已停止录制，正在保存 1080p 视频');
    return;
  }
  const ok = await film.exportFullFilm(() => {
    showToast('完整 1080p 圣诞短片已导出完成');
  });
  if (ok) {
    showToast('正在以 1920×1080 从头录制 36 秒完整短片（含原声配乐）');
  } else {
    showToast('当前浏览器暂不支持直接导出视频');
  }
});

btnFullscreen.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    viewport.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// Smooth pointer-drag timeline scrubbing across all 4 scenes
function seekFromClientX(clientX: number): void {
  const rect = progressTrack.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  film.seek(ratio * FILM_DURATION);
}

progressTrack.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  isScrubbing = true;
  progressTrack.classList.add('is-dragging');
  progressTrack.setPointerCapture(e.pointerId);
  revealControls(true);
  seekFromClientX(e.clientX);
});

progressTrack.addEventListener('pointermove', (e) => {
  if (!isScrubbing) return;
  seekFromClientX(e.clientX);
});

function endScrub(e: PointerEvent): void {
  if (!isScrubbing) return;
  isScrubbing = false;
  progressTrack.classList.remove('is-dragging');
  if (progressTrack.hasPointerCapture(e.pointerId)) {
    progressTrack.releasePointerCapture(e.pointerId);
  }
  revealControls(false);
}

progressTrack.addEventListener('pointerup', endScrub);
progressTrack.addEventListener('pointercancel', endScrub);

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    film.togglePlay();
    revealControls(false);
  } else if (e.key === 'r' || e.key === 'R') {
    film.replay();
    revealControls(false);
  } else if (e.key === 'm' || e.key === 'M') {
    film.toggleSound();
  } else if (e.key === '1') {
    film.seek(0.2);
    revealControls(false);
  } else if (e.key === '2') {
    film.seek(8.0);
    revealControls(false);
  } else if (e.key === '3') {
    film.seek(13.4);
    revealControls(false);
  } else if (e.key === '4') {
    film.seek(21.5);
    revealControls(false);
  }
});

// Expose film handle for verification seeking across scenes
(window as unknown as { __noelFilm?: NoelCinemaFilm }).__noelFilm = film;
