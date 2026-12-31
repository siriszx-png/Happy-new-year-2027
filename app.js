(() => {
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Personalization from URL query params
  const params = new URLSearchParams(window.location.search);
  const urlFrom = params.get('from');
  const urlWish = params.get('wish');
  const wishLine = document.getElementById('wishLine');
  const fromLine = document.getElementById('fromLine');
  if (urlWish) wishLine.textContent = urlWish;
  if (urlFrom) fromLine.textContent = `— From ${urlFrom}`;

  // Countdown & Preview 2027 toggle
  const targetTime = new Date('2027-01-01T00:00:00').getTime();
  let previewMode = false;
  const badgeText = document.getElementById('badgeText');
  const dEl = document.getElementById('d');
  const hEl = document.getElementById('h');
  const mEl = document.getElementById('m');
  const sEl = document.getElementById('s');
  const previewBtn = document.getElementById('previewBtn');

  function updateCountdown() {
    const diff = targetTime - Date.now();
    const celebrating = previewMode || diff <= 0;
    document.body.classList.toggle('celebrating', celebrating);
    badgeText.textContent = celebrating ? 'Welcome 2027' : 'Countdown to Midnight';
    if (celebrating) return;

    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    dEl.textContent = String(days).padStart(2, '0');
    hEl.textContent = String(hours).padStart(2, '0');
    mEl.textContent = String(mins).padStart(2, '0');
    sEl.textContent = String(secs).padStart(2, '0');
  }
  setInterval(updateCountdown, 500);
  updateCountdown();

  previewBtn.addEventListener('click', () => {
    previewMode = !previewMode;
    previewBtn.classList.toggle('active', previewMode);
    previewBtn.textContent = previewMode ? '⏳ Back to Countdown' : '✨ Preview 2027';
    updateCountdown();
    if (previewMode) triggerFinale();
  });

  // Web Audio API Sound Engine
  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  let reverbNode = null;
  let reverbGain = null;
  let pinkNoiseBuffer = null;
  let musicEnabled = false;
  let sfxEnabled = false;
  let musicTimer = null;
  let chordIndex = 0;

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioCtx = new AudioContext();

    compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.22;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.85;

    compressor.connect(masterGain);
    masterGain.connect(audioCtx.destination);

    // Procedural 2.6s stereo outdoor night-sky reverb
    const revLen = Math.floor(audioCtx.sampleRate * 2.6);
    const revBuf = audioCtx.createBuffer(2, revLen, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = revBuf.getChannelData(ch);
      for (let i = 0; i < revLen; i++) {
        const t = i / revLen;
        const env = Math.pow(1 - t, 2.7);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    reverbNode = audioCtx.createConvolver();
    reverbNode.buffer = revBuf;

    reverbGain = audioCtx.createGain();
    reverbGain.gain.value = 0.38;
    reverbNode.connect(reverbGain);
    reverbGain.connect(compressor);

    // Pink-ish noise buffer (2 seconds)
    const nLen = audioCtx.sampleRate * 2;
    pinkNoiseBuffer = audioCtx.createBuffer(1, nLen, audioCtx.sampleRate);
    const out = pinkNoiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < nLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
  }

  function makeSaturationCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }
  const satCurve = makeSaturationCurve(8);

  function playLaunchSound(xNorm, durationSec = 0.72) {
    if (!sfxEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;
    const panVal = (xNorm - 0.5) * 1.4;

    const panner = audioCtx.createStereoPanner();
    panner.pan.value = Math.max(-0.9, Math.min(0.9, panVal));
    panner.connect(compressor);
    panner.connect(reverbNode);

    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';

    const startFreq = 650 + Math.random() * 250;
    const endFreq = 2200 + Math.random() * 800;
    osc1.frequency.setValueAtTime(startFreq, now);
    osc1.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    osc2.frequency.setValueAtTime(startFreq * 1.005, now);
    osc2.frequency.exponentialRampToValueAtTime(endFreq * 1.005, now + durationSec);

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.frequency.value = 11 + Math.random() * 6;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    const whistleFilter = audioCtx.createBiquadFilter();
    whistleFilter.type = 'bandpass';
    whistleFilter.Q.value = 1.6;
    whistleFilter.frequency.setValueAtTime(startFreq * 1.1, now);
    whistleFilter.frequency.exponentialRampToValueAtTime(endFreq * 1.05, now + durationSec);

    const whistleGain = audioCtx.createGain();
    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.linearRampToValueAtTime(0.042, now + 0.06);
    whistleGain.gain.linearRampToValueAtTime(0.028, now + durationSec - 0.06);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc1.connect(whistleFilter);
    osc2.connect(whistleFilter);
    whistleFilter.connect(whistleGain);
    whistleGain.connect(panner);

    const airSrc = audioCtx.createBufferSource();
    airSrc.buffer = pinkNoiseBuffer;
    const airFilter = audioCtx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.Q.value = 1.2;
    airFilter.frequency.setValueAtTime(1400, now);
    airFilter.frequency.exponentialRampToValueAtTime(3400, now + durationSec);
    const airGain = audioCtx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.linearRampToValueAtTime(0.06, now + 0.05);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    airSrc.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(panner);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    airSrc.start(now);

    osc1.stop(now + durationSec + 0.02);
    osc2.stop(now + durationSec + 0.02);
    lfo.stop(now + durationSec + 0.02);
    airSrc.stop(now + durationSec + 0.02);
  }

  function playExplosionSound(xNorm, intensity = 1) {
    if (!sfxEnabled || !audioCtx) return;
    const apexPause = 0.045;
    const now = audioCtx.currentTime + apexPause;
    const panVal = (xNorm - 0.5) * 1.5;

    const panner = audioCtx.createStereoPanner();
    panner.pan.value = Math.max(-0.95, Math.min(0.95, panVal));
    panner.connect(compressor);
    panner.connect(reverbNode);

    const subOsc = audioCtx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(120 + Math.random() * 18, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.34);

    const shaper = audioCtx.createWaveShaper();
    shaper.curve = satCurve;

    const subGain = audioCtx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    subOsc.connect(shaper);
    shaper.connect(subGain);
    subGain.connect(panner);
    subOsc.start(now);
    subOsc.stop(now + 0.48);

    const boomSrc = audioCtx.createBufferSource();
    boomSrc.buffer = pinkNoiseBuffer;
    const boomFilter = audioCtx.createBiquadFilter();
    boomFilter.type = 'lowpass';
    boomFilter.frequency.setValueAtTime(1400 + Math.random() * 400, now);
    boomFilter.frequency.exponentialRampToValueAtTime(140, now + 0.9);

    const boomGain = audioCtx.createGain();
    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.95 * intensity, now + 0.006);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

    boomSrc.connect(boomFilter);
    boomFilter.connect(boomGain);
    boomGain.connect(panner);
    boomSrc.start(now);
    boomSrc.stop(now + 1.1);

    const crackleCount = 14 + Math.floor(Math.random() * 11);
    for (let i = 0; i < crackleCount; i++) {
      const delay = 0.15 + Math.random() * 1.25;
      const t = now + delay;

      const cSrc = audioCtx.createBufferSource();
      cSrc.buffer = pinkNoiseBuffer;

      const cFilter = audioCtx.createBiquadFilter();
      cFilter.type = 'highpass';
      cFilter.frequency.value = 2600 + Math.random() * 3200;

      const cGain = audioCtx.createGain();
      const peak = (0.14 + Math.random() * 0.22) * intensity * (1 - delay / 1.7);
      cGain.gain.setValueAtTime(0.0001, t);
      cGain.gain.linearRampToValueAtTime(Math.max(0.02, peak), t + 0.004);
      cGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04 + Math.random() * 0.05);

      const cPan = audioCtx.createStereoPanner();
      cPan.pan.value = Math.max(-1, Math.min(1, panVal + (Math.random() - 0.5) * 0.9));

      cSrc.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(cPan);
      cPan.connect(compressor);
      cPan.connect(reverbNode);

      cSrc.start(t, Math.random() * 1.2, 0.1);
    }
  }

  const chords = [
    [261.63, 329.63, 392.00, 493.88],
    [220.00, 261.63, 329.63, 392.00],
    [174.61, 220.00, 261.63, 329.63],
    [196.00, 261.63, 293.66, 392.00],
  ];

  function playAmbientBar() {
    if (!musicEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;
    const chord = chords[chordIndex % chords.length];
    chordIndex++;

    chord.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * (i === 0 ? 0.5 : 1);

      const filt = audioCtx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.032, now + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

      osc.connect(filt);
      filt.connect(gain);
      gain.connect(reverbNode);
      gain.connect(compressor);
      osc.start(now);
      osc.stop(now + 4.6);
    });

    [0, 1.35, 2.7].forEach((offset) => {
      const noteFreq = chord[Math.floor(Math.random() * chord.length)] * 2;
      const t = now + offset;
      const bell = audioCtx.createOscillator();
      bell.type = 'triangle';
      bell.frequency.value = noteFreq;

      const bGain = audioCtx.createGain();
      bGain.gain.setValueAtTime(0.0001, t);
      bGain.gain.linearRampToValueAtTime(0.018, t + 0.02);
      bGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);

      bell.connect(bGain);
      bGain.connect(reverbNode);
      bGain.connect(compressor);
      bell.start(t);
      bell.stop(t + 1.5);
    });
  }

  const musicBtn = document.getElementById('musicBtn');
  const sfxBtn = document.getElementById('sfxBtn');

  musicBtn.addEventListener('click', () => {
    ensureAudio();
    musicEnabled = !musicEnabled;
    musicBtn.classList.toggle('active', musicEnabled);
    musicBtn.textContent = musicEnabled ? '🎵 Music On' : '🎵 Music Off';
    if (musicEnabled) {
      playAmbientBar();
      musicTimer = setInterval(playAmbientBar, 4000);
    } else if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  });

  sfxBtn.addEventListener('click', () => {
    ensureAudio();
    sfxEnabled = !sfxEnabled;
    sfxBtn.classList.toggle('active', sfxEnabled);
    sfxBtn.textContent = sfxEnabled ? '🎆 SFX On' : '🎆 SFX Off';
  });

  // Visuals
  const palette = ['#ffd97d', '#ffe9b8', '#ff9eb5', '#7cf0ff', '#a8ffdb', '#d9a7ff', '#ff8c66'];
  const stars = Array.from({ length: 140 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.85,
    r: Math.random() * 1.6 + 0.3,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.02 + 0.008,
  }));

  const rockets = [];
  const particles = [];
  const lanterns = [];

  function launchFirework(targetX, targetY) {
    const startX = targetX !== undefined ? targetX + (Math.random() - 0.5) * 80 : Math.random() * W * 0.8 + W * 0.1;
    const tx = targetX !== undefined ? targetX : startX + (Math.random() - 0.5) * 90;
    const ty = targetY !== undefined ? Math.min(targetY, H * 0.65) : Math.random() * H * 0.38 + H * 0.1;
    const color = palette[Math.floor(Math.random() * palette.length)];
    const flightTime = 42 + Math.random() * 16;
    rockets.push({
      x: startX,
      y: H + 10,
      vx: (tx - startX) / flightTime,
      vy: (ty - (H + 10)) / flightTime,
      ty,
      color,
      trail: [],
      frames: flightTime,
      elapsed: 0,
    });
    playLaunchSound(tx / W, flightTime / 60);
  }

  function explode(x, y, color) {
    const count = 65 + Math.floor(Math.random() * 45);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
      const speed = Math.random() * 4.8 + 1.4;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: Math.random() * 0.012 + 0.009,
        color: Math.random() > 0.25 ? color : '#fff8e1',
        r: Math.random() * 2.2 + 1.1,
      });
    }
    playExplosionSound(x / W, 0.85 + Math.random() * 0.3);
  }

  function triggerFinale() {
    for (let i = 0; i < 9; i++) {
      setTimeout(() => {
        launchFirework(W * (0.12 + Math.random() * 0.76), H * (0.14 + Math.random() * 0.35));
      }, i * 260);
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    launchFirework(e.clientX, e.clientY);
  });

  document.getElementById('finaleBtn').addEventListener('click', () => {
    ensureAudio();
    triggerFinale();
  });

  const lanternForm = document.getElementById('lanternForm');
  const lanternInput = document.getElementById('lanternInput');
  function spawnLantern(text) {
    lanterns.push({
      text,
      x: Math.random() * (W - 140) + 70,
      y: H - 30,
      vy: -(0.45 + Math.random() * 0.35),
      sway: Math.random() * Math.PI * 2,
      alpha: 0.96,
    });
  }
  lanternForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = lanternInput.value.trim();
    if (!text) return;
    spawnLantern(text);
    lanternInput.value = '';
  });

  setInterval(() => {
    if (document.visibilityState === 'visible' && Math.random() < 0.75) {
      launchFirework();
    }
  }, 2100);

  const shareModal = document.getElementById('shareModal');
  const shareOutput = document.getElementById('shareOutput');
  document.getElementById('shareBtn').addEventListener('click', () => {
    shareModal.classList.add('open');
    shareOutput.style.display = 'none';
  });
  document.getElementById('closeModalBtn').addEventListener('click', () => {
    shareModal.classList.remove('open');
  });
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) shareModal.classList.remove('open');
  });
  document.getElementById('generateLinkBtn').addEventListener('click', () => {
    const name = document.getElementById('senderName').value.trim();
    const wish = document.getElementById('customWish').value.trim();
    const url = new URL(window.location.href);
    url.search = '';
    if (name) url.searchParams.set('from', name);
    if (wish) url.searchParams.set('wish', wish);
    const link = url.toString();
    shareOutput.textContent = link;
    shareOutput.style.display = 'block';
    if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
  });

  function frame() {
    ctx.fillStyle = 'rgba(4, 7, 18, 0.24)';
    ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      st.phase += st.speed;
      const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(st.phase));
      ctx.fillStyle = `rgba(255, 248, 225, ${a})`;
      ctx.beginPath();
      ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i];
      l.y += l.vy;
      l.sway += 0.015;
      const lx = l.x + Math.sin(l.sway) * 16;
      if (l.y < -60) {
        lanterns.splice(i, 1);
        continue;
      }
      const grad = ctx.createRadialGradient(lx, l.y, 4, lx, l.y, 34);
      grad.addColorStop(0, 'rgba(255, 232, 163, 0.92)');
      grad.addColorStop(0.5, 'rgba(255, 166, 77, 0.48)');
      grad.addColorStop(1, 'rgba(255, 166, 77, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, l.y, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe29a';
      ctx.beginPath();
      ctx.roundRect(lx - 11, l.y - 14, 22, 26, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 248, 225, 0.9)';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(l.text, lx, l.y + 30);
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 10) r.trail.shift();
      r.x += r.vx;
      r.y += r.vy;
      r.elapsed++;

      ctx.strokeStyle = 'rgba(255, 233, 184, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      r.trail.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      ctx.fillStyle = '#fff8e1';
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (r.elapsed >= r.frames || r.y <= r.ty) {
        explode(r.x, r.y, r.color);
        rockets.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.045;
      p.vx *= 0.985;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
