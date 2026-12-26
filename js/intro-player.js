// Intro player. At rest it shows a quiet still. Sound only ever starts from a
// tap, because browsers block sound that starts by itself.
import { INTRO, INTRO_FIRST_CLIP } from './intro-config.js';

const icon = (name) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;

function parseVtt(text) {
  const toSeconds = (stamp) => stamp.split(':').reduce((total, part) => total * 60 + parseFloat(part), 0);
  const cues = [];
  for (const block of text.replace(/\r/g, '').split(/\n\n+/)) {
    const lines = block.split('\n').filter(Boolean);
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0) continue;
    const [start, end] = lines[at].split('-->').map((s) => toSeconds(s.trim().split(' ')[0]));
    cues.push({ start, end, text: lines.slice(at + 1).join(' ') });
  }
  return cues;
}

export async function startIntro() {
  const figure = document.getElementById('intro');
  const controls = document.getElementById('introControls');
  const captionBox = document.getElementById('introCaptions');
  if (!figure || !controls) return;

  const config = new URLSearchParams(location.search).get('intro') === 'clip' ? INTRO_FIRST_CLIP : INTRO;
  const frame = figure.querySelector('.intro__frame');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hasSound = Boolean(config.talking);

  let cues = [];
  try {
    const response = await fetch(config.captions);
    if (response.ok) cues = parseVtt(await response.text());
  } catch { /* the transcript below the player still works */ }
  if (!cues.length && !hasSound) return;
  const length = () => (video && Number.isFinite(video.duration) ? video.duration : cues.length ? cues[cues.length - 1].end : 0);

  // ----- Rest state: optional silent loop, and a slow drift on the still.
  if (config.idle && !calm.matches) {
    const idle = document.createElement('video');
    Object.assign(idle, { src: config.idle, muted: true, loop: true, playsInline: true, autoplay: true, preload: 'metadata' });
    idle.className = 'intro__video intro__idle';
    idle.setAttribute('aria-hidden', 'true');
    idle.addEventListener('playing', () => idle.classList.add('is-on'), { once: true });
    frame.append(idle);
  }
  figure.classList.add('is-ready');
  const poster = figure.querySelector('.intro__poster');
  window.addEventListener('pointermove', (event) => {
    if (calm.matches || state.playing) return;
    const x = (event.clientX / innerWidth - 0.5) * -10;
    const y = (event.clientY / innerHeight - 0.5) * -8;
    poster.style.transform = `scale(1.08) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }, { passive: true });

  // ----- Controls
  const state = { started: false, playing: false, time: 0, captions: true, muted: false, tick: 0, last: 0 };
  let video = null;

  const startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.className = 'btn btn--primary btn--small intro__start';
  startButton.innerHTML = `${icon(hasSound ? 'volume' : 'play')}<span>${hasSound ? 'Hear my intro' : 'Play my intro'}</span>`;

  const bar = document.createElement('div');
  bar.className = 'intro__bar';
  bar.hidden = true;
  const make = (name, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-btn';
    button.innerHTML = icon(name);
    button.setAttribute('aria-label', label);
    button.title = label;
    bar.append(button);
    return button;
  };
  const playButton = make('pause', 'Pause intro');
  const replayButton = make('replay', 'Replay intro from the start');
  const muteButton = hasSound ? make('volume', 'Mute sound') : null;
  const captionButton = make('captions', 'Hide captions');
  captionButton.setAttribute('aria-pressed', 'true');

  const progress = document.createElement('div');
  progress.className = 'intro__progress';
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-label', 'Intro progress');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.innerHTML = '<span></span>';
  const fill = progress.firstElementChild;

  controls.append(startButton, bar, progress);
  progress.hidden = true;
  if (!hasSound) captionBox.setAttribute('aria-live', 'polite');

  function setIcon(button, name, label) {
    button.innerHTML = icon(name);
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function render() {
    const total = length() || 1;
    const now = video ? video.currentTime : state.time;
    const percent = Math.max(0, Math.min(100, (now / total) * 100));
    fill.style.width = `${percent}%`;
    progress.setAttribute('aria-valuenow', String(Math.round(percent)));
    const cue = state.captions ? cues.find((c) => now >= c.start && now < c.end) : null;
    const text = cue ? cue.text : '';
    if (captionBox.textContent !== text) captionBox.textContent = text;
  }

  function loop(now) {
    if (!state.playing) return;
    if (!video) {
      state.time += (now - state.last) / 1000;
      state.last = now;
      if (state.time >= length()) { state.time = length(); finish(); return; }
    }
    render();
    state.tick = requestAnimationFrame(loop);
  }

  function setPlaying(on) {
    state.playing = on;
    figure.classList.toggle('is-playing', on);
    setIcon(playButton, on ? 'pause' : 'play', on ? 'Pause intro' : 'Play intro');
    cancelAnimationFrame(state.tick);
    if (on) { state.last = performance.now(); state.tick = requestAnimationFrame(loop); }
  }

  function finish() {
    setPlaying(false);
    figure.classList.remove('is-active');
    captionBox.textContent = '';
    fill.style.width = '100%';
    progress.setAttribute('aria-valuenow', '100');
    state.ended = true;
  }

  async function play(fromStart) {
    if (hasSound && !video) {
      video = document.createElement('video');
      video.className = 'intro__video';
      video.playsInline = true;
      video.preload = 'auto';
      video.src = config.talking;
      video.muted = state.muted;
      video.setAttribute('aria-label', 'Intro video of Sriya');
      video.addEventListener('ended', finish);
      video.addEventListener('pause', () => { if (!video.ended && state.playing) setPlaying(false); });
      video.addEventListener('play', () => setPlaying(true));
      frame.append(video);
    }
    if (fromStart || state.ended) { state.time = 0; if (video) video.currentTime = 0; }
    state.ended = false;
    figure.classList.add('is-active');
    if (video) {
      try { await video.play(); } catch (error) { console.warn('Intro could not play', error); figure.classList.remove('is-active'); return; }
    }
    setPlaying(true);
  }

  function pause() {
    if (video) video.pause();
    setPlaying(false);
  }

  startButton.addEventListener('click', () => {
    state.started = true;
    figure.classList.add('is-started');
    startButton.hidden = true;
    bar.hidden = false;
    progress.hidden = false;
    play(true);
    playButton.focus();
  });
  playButton.addEventListener('click', () => (state.playing ? pause() : play(false)));
  replayButton.addEventListener('click', () => play(true));
  muteButton?.addEventListener('click', () => {
    state.muted = !state.muted;
    if (video) video.muted = state.muted;
    setIcon(muteButton, state.muted ? 'mute' : 'volume', state.muted ? 'Turn sound on' : 'Mute sound');
  });
  captionButton.addEventListener('click', () => {
    state.captions = !state.captions;
    captionButton.setAttribute('aria-pressed', String(state.captions));
    captionButton.setAttribute('aria-label', state.captions ? 'Hide captions' : 'Show captions');
    captionButton.title = captionButton.getAttribute('aria-label');
    render();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state.playing) pause(); });
}
