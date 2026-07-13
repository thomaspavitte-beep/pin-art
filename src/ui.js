import { demos } from './demos.js';
import { textToCanvas } from './text.js';

/**
 * Wires the control strip, drag-drop, and live-source controls.
 * Handlers come from main.js:
 *   loadSource(src)        — press a still (image/canvas) into the board
 *   startVideo(file)       — play a video file as the live source
 *   startWebcam()/stopLive()
 *   toggleVideoPlayback()  — returns true if now playing
 *   setInvert / setDepth / flatten / exportPNG
 * Returns { firstDemo, setLiveMode } — setLiveMode('video'|'webcam'|null)
 * updates the contextual live button.
 */
export function initUI(handlers) {
  // demo thumbnails
  const demosEl = document.getElementById('demos');
  const thumbs = [];
  for (const demo of demos) {
    const full = demo.make();
    const thumb = document.createElement('canvas');
    thumb.className = 'thumb';
    thumb.width = 80;
    thumb.height = 100;
    thumb.title = demo.name;
    thumb.getContext('2d').drawImage(full, 0, 0, 80, 100);
    thumb.addEventListener('click', () => {
      setActive(thumb);
      closeText();
      handlers.loadSource(full);
    });
    demosEl.appendChild(thumb);
    thumbs.push(thumb);
  }
  function setActive(el) {
    for (const t of thumbs) t.classList.toggle('active', t === el);
  }

  // upload (images and videos)
  const fileInput = document.getElementById('file');
  function loadFile(file) {
    if (!file) return;
    setActive(null);
    closeText();
    if (file.type.startsWith('video/')) {
      handlers.startVideo(file);
    } else if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        handlers.loadSource(img);
      };
      img.src = url;
    }
  }
  fileInput.addEventListener('change', () => {
    loadFile(fileInput.files[0]);
    fileInput.value = '';
  });

  // drag & drop
  const drop = document.getElementById('drop');
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    drop.classList.add('show');
  });
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    if (--dragDepth <= 0) {
      dragDepth = 0;
      drop.classList.remove('show');
    }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    drop.classList.remove('show');
    loadFile(e.dataTransfer.files[0]);
  });

  // webcam
  const webcamBtn = document.getElementById('webcam');
  let webcamOn = false;
  webcamBtn.addEventListener('click', async () => {
    if (webcamOn) {
      handlers.stopLive();
      return;
    }
    setActive(null);
    closeText();
    webcamBtn.textContent = 'Starting…';
    const ok = await handlers.startWebcam();
    if (!ok) {
      webcamBtn.textContent = 'Camera blocked';
      setTimeout(() => {
        if (!webcamOn) webcamBtn.textContent = 'Webcam';
      }, 2200);
    }
  });

  // contextual live button (Stop for webcam, Pause/Play for video)
  const liveBtn = document.getElementById('livebtn');
  let liveKind = null;
  liveBtn.addEventListener('click', () => {
    if (liveKind === 'webcam') handlers.stopLive();
    else if (liveKind === 'video') {
      liveBtn.textContent = handlers.toggleVideoPlayback() ? 'Pause' : 'Play';
    }
  });
  function setLiveMode(kind) {
    liveKind = kind;
    webcamOn = kind === 'webcam';
    webcamBtn.textContent = 'Webcam';
    webcamBtn.classList.toggle('on', webcamOn);
    liveBtn.hidden = !kind;
    if (kind === 'webcam') liveBtn.textContent = 'Stop';
    if (kind === 'video') liveBtn.textContent = 'Pause';
  }

  // text mode
  const textBtn = document.getElementById('textbtn');
  const textPop = document.getElementById('textpop');
  const textInput = document.getElementById('textinput');
  function closeText() {
    textPop.classList.remove('show');
    textBtn.classList.remove('on');
  }
  textBtn.addEventListener('click', () => {
    const open = textPop.classList.toggle('show');
    textBtn.classList.toggle('on', open);
    if (open) {
      setActive(null);
      textInput.focus();
      if (textInput.value.trim()) {
        handlers.loadSource(textToCanvas(textInput.value), { wave: false });
      }
    }
  });
  textInput.addEventListener('input', () => {
    handlers.loadSource(textToCanvas(textInput.value), { wave: false });
  });
  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') closeText();
  });

  // toggles
  const invertBtn = document.getElementById('invert');
  let inverted = false;
  invertBtn.addEventListener('click', () => {
    inverted = !inverted;
    invertBtn.classList.toggle('on', inverted);
    handlers.setInvert(inverted);
  });

  document.getElementById('depth').addEventListener('input', (e) => {
    handlers.setDepth(parseFloat(e.target.value));
  });

  document.getElementById('flatten').addEventListener('click', () => {
    setActive(null);
    closeText();
    handlers.flatten();
  });

  document.getElementById('save').addEventListener('click', handlers.exportPNG);

  // auto-load the hand on start — the classic gesture
  setActive(thumbs[0]);
  return { firstDemo: demos[0].make(), setLiveMode };
}
