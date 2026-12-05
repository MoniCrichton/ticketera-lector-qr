'use strict';

const status = document.getElementById('estado');
const start = document.getElementById('abrir');
const video = document.getElementById('video');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });

let peerOrigin;
let stream;
let scanTimer;
let stopped = false;

function stopCamera() {
  clearTimeout(scanTimer);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  video.srcObject = null;
  video.hidden = true;
}

function scan() {
  if (!stream) return;
  if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
    const scale = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR(frame.data, frame.width, frame.height)?.data.trim();
    if (code && code.length <= 1024) {
      stopCamera();
      status.textContent = 'Entrada leída. Volvé a la Ticketera para comprobar el resultado.';
      window.opener.postMessage({ type: 'almafuerte-qr-result', code }, peerOrigin);
      return;
    }
  }
  scanTimer = setTimeout(scan, 140);
}

window.addEventListener('message', event => {
  if (event.source !== window.opener || event.data?.type !== 'almafuerte-qr-connect') return;
  if (!/^https:\/\/(?:script\.google\.com|[a-z0-9-]+-script\.googleusercontent\.com)$/.test(event.origin)) return;
  if (peerOrigin && peerOrigin !== event.origin) return;
  peerOrigin = event.origin;
  event.source.postMessage({ type: 'almafuerte-qr-ready' }, peerOrigin);
});

start.addEventListener('click', async () => {
  if (!peerOrigin || !window.opener || window.opener.closed) {
    status.textContent = 'Abrí este lector desde Control de ingreso en la Ticketera.';
    return;
  }
  if (typeof window.jsQR !== 'function') {
    status.textContent = 'No se pudo cargar el lector. Volvé a la Ticketera e intentá nuevamente.';
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    status.textContent = 'Este navegador no ofrece acceso a la cámara en esta página.';
    return;
  }
  start.disabled = true;
  status.textContent = 'Abriendo cámara…';
  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    if (stopped) {
      camera.getTracks().forEach(track => track.stop());
      return;
    }
    stream = camera;
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    status.textContent = 'Apuntá al QR de la entrada.';
    scan();
  } catch (error) {
    stopCamera();
    start.disabled = false;
    status.textContent = error.name === 'NotAllowedError'
      ? 'El navegador no permitió usar la cámara. Revisá el permiso de este sitio.'
      : 'No se pudo abrir la cámara (' + (error.name || 'error') + ').';
  }
});

document.getElementById('cancelar').addEventListener('click', () => {
  stopped = true;
  stopCamera();
  window.close();
});
window.addEventListener('pagehide', () => {
  stopped = true;
  stopCamera();
});
