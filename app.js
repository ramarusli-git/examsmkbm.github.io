(() => {
  const PREFIX = "EXM1:";
  // Catatan: validasi PIN di sisi klien bersifat simulatif; untuk keamanan sejati gunakan verifikasi server/HMAC.
  let activeSession = null;
  let violations = 0;
  let stream = null;
  let scanTimer = null;
  let alarmCtx = null;
  let alarmOsc = null;

  const els = {
    statusBadge: document.getElementById("statusBadge"),
    scannerPanel: document.getElementById("scannerPanel"),
    examPanel: document.getElementById("examPanel"),
    video: document.getElementById("videoPreview"),
    placeholder: document.getElementById("cameraPlaceholder"),
    startCamBtn: document.getElementById("startCamBtn"),
    stopCamBtn: document.getElementById("stopCamBtn"),
    payloadInput: document.getElementById("payloadInput"),
    verifyBtn: document.getElementById("verifyBtn"),
    clearPayloadBtn: document.getElementById("clearPayloadBtn"),
    feedbackMsg: document.getElementById("feedbackMsg"),
    examTitle: document.getElementById("examTitle"),
    examMetaSub: document.getElementById("examMetaSub"),
    violationCount: document.getElementById("violationCount"),
    formFrame: document.getElementById("formFrame"),
    fullscreenBtn: document.getElementById("fullscreenBtn"),
    requestExitBtn: document.getElementById("requestExitBtn"),
    lockBtn: document.getElementById("lockBtn"),
    alarmOverlay: document.getElementById("alarmOverlay"),
    alarmReason: document.getElementById("alarmReason"),
    alarmPinInput: document.getElementById("alarmPinInput"),
    unlockAlarmBtn: document.getElementById("unlockAlarmBtn"),
    alarmMsg: document.getElementById("alarmMsg"),
    exitModal: document.getElementById("exitModal"),
    exitPinInput: document.getElementById("exitPinInput"),
    confirmExitBtn: document.getElementById("confirmExitBtn"),
    cancelExitBtn: document.getElementById("cancelExitBtn"),
    exitMsg: document.getElementById("exitMsg"),
  };

  function setFeedback(el, text, type = "") {
    el.textContent = text;
    el.className = "feedback" + (type ? " " + type : "");
  }

  function isValidGoogleFormUrl(raw) {
    try {
      const u = new URL(raw);
      return u.protocol === "https:" && u.hostname.endsWith("google.com") && u.pathname.includes("/forms/");
    } catch {
      return false;
    }
  }

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function parseAndVerifyPayload(rawText) {
    const trimmed = (rawText || "").trim();
    if (!trimmed.startsWith(PREFIX)) {
      throw new Error("Barcode ditolak: bukan format QR resmi aplikasi ujian.");
    }
    let data;
    try {
      const jsonStr = atob(trimmed.slice(PREFIX.length));
      data = JSON.parse(jsonStr);
    } catch {
      throw new Error("Payload QR rusak atau tidak dapat didekode.");
    }
    if (!data.url || !isValidGoogleFormUrl(data.url)) {
      throw new Error("URL di dalam QR bukan tautan Google Form yang valid.");
    }
    if (!data.exp || Date.now() > Number(data.exp)) {
      throw new Error("QR ujian sudah kedaluwarsa.");
    }
    if (!data.sig || !data.pinHash) {
      throw new Error("Tanda tangan keamanan QR tidak lengkap.");
    }
    return data;
  }

  function startAlarm(reason) {
    violations += 1;
    els.violationCount.textContent = String(violations);
    els.alarmReason.textContent = reason;
    els.alarmOverlay.classList.remove("hidden");
    els.statusBadge.textContent = "Pelanggaran!";
    els.statusBadge.className = "badge badge-alert";

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!alarmCtx) alarmCtx = new AudioCtx();
      if (alarmCtx.state === "suspended") alarmCtx.resume();
      if (!alarmOsc) {
        alarmOsc = alarmCtx.createOscillator();
        const gain = alarmCtx.createGain();
        alarmOsc.type = "sawtooth";
        alarmOsc.frequency.value = 880;
        gain.gain.value = 0.25;
        alarmOsc.connect(gain);
        gain.connect(alarmCtx.destination);
        alarmOsc.start();
      }
    } catch {
      // Abaikan jika audio diblokir kebijakan perangkat
    }
  }

  function stopAlarm() {
    els.alarmOverlay.classList.add("hidden");
    els.alarmPinInput.value = "";
    els.alarmMsg.textContent = "";
    els.statusBadge.textContent = "Ujian Aktif";
    els.statusBadge.className = "badge badge-active";
    if (alarmOsc) {
      try { alarmOsc.stop(); alarmOsc.disconnect(); } catch {}
      alarmOsc = null;
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setFeedback(els.feedbackMsg, "Kamera tidak didukung di konteks ini. Gunakan HTTPS atau tempel payload.", "err");
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      els.video.srcObject = stream;
      await els.video.play();
      els.placeholder.classList.add("hidden");
      els.startCamBtn.disabled = true;
      els.stopCamBtn.disabled = false;

      if ("BarcodeDetector" in window) {
        const detector = new BarcodeDetector({ formats: ["qr_code"] });
        scanTimer = setInterval(async () => {
          if (els.video.readyState < 2) return;
          try {
            const codes = await detector.detect(els.video);
            if (codes.length > 0 && codes[0].rawValue) {
              els.payloadInput.value = codes[0].rawValue;
              stopCamera();
              els.verifyBtn.click();
            }
          } catch {}
        }, 450);
      }
    } catch (err) {
      setFeedback(els.feedbackMsg, "Gagal membuka kamera: " + err.message, "err");
    }
  }

  function stopCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    els.video.srcObject = null;
    els.placeholder.classList.remove("hidden");
    els.startCamBtn.disabled = false;
    els.stopCamBtn.disabled = true;
  }

  els.startCamBtn.addEventListener("click", startCamera);
  els.stopCamBtn.addEventListener("click", stopCamera);
  els.clearPayloadBtn.addEventListener("click", () => {
    els.payloadInput.value = "";
    setFeedback(els.feedbackMsg, "");
  });

  els.verifyBtn.addEventListener("click", async () => {
    try {
      const session = await parseAndVerifyPayload(els.payloadInput.value);
      activeSession = session;
      violations = 0;
      els.violationCount.textContent = "0";
      els.examTitle.textContent = session.title || "Sesi Ujian";
      els.examMetaSub.textContent = "Berlaku s.d. " + new Date(Number(session.exp)).toLocaleTimeString("id-ID");
      els.formFrame.src = session.url;
      els.scannerPanel.classList.add("hidden");
      els.examPanel.classList.remove("hidden");
      els.statusBadge.textContent = "Ujian Aktif";
      els.statusBadge.className = "badge badge-active";
      try { await document.documentElement.requestFullscreen?.(); } catch {}
    } catch (err) {
      setFeedback(els.feedbackMsg, err.message, "err");
    }
  });

  els.fullscreenBtn.addEventListener("click", async () => {
    try { await document.documentElement.requestFullscreen?.(); } catch {}
  });

  document.addEventListener("visibilitychange", () => {
    if (activeSession && document.hidden) {
      startAlarm("Siswa berpindah tab atau meminimalkan browser.");
    }
  });

  document.addEventListener("fullscreenchange", () => {
    if (activeSession && !document.fullscreenElement) {
      startAlarm("Siswa keluar dari mode layar penuh.");
    }
  });

  document.addEventListener("contextmenu", (e) => {
    if (activeSession) e.preventDefault();
  });

  els.unlockAlarmBtn.addEventListener("click", async () => {
    if (!activeSession) return;
    const hash = await sha256Hex(els.alarmPinInput.value.trim());
    if (hash === activeSession.pinHash) {
      stopAlarm();
      try { await document.documentElement.requestFullscreen?.(); } catch {}
    } else {
      setFeedback(els.alarmMsg, "PIN pengawas salah.", "err");
    }
  });

  function openExitModal() {
    if (!activeSession) {
      setFeedback(els.feedbackMsg, "Tidak ada sesi ujian aktif.", "err");
      return;
    }
    els.exitPinInput.value = "";
    els.exitMsg.textContent = "";
    els.exitModal.classList.remove("hidden");
  }

  els.requestExitBtn.addEventListener("click", openExitModal);
  els.lockBtn.addEventListener("click", openExitModal);
  els.cancelExitBtn.addEventListener("click", () => els.exitModal.classList.add("hidden"));

  els.confirmExitBtn.addEventListener("click", async () => {
    if (!activeSession) return;
    const hash = await sha256Hex(els.exitPinInput.value.trim());
    if (hash === activeSession.pinHash) {
      stopAlarm();
      activeSession = null;
      els.formFrame.src = "about:blank";
      els.exitModal.classList.add("hidden");
      els.examPanel.classList.add("hidden");
      els.scannerPanel.classList.remove("hidden");
      els.statusBadge.textContent = "Siap Scan";
      els.statusBadge.className = "badge badge-idle";
      try { if (document.fullscreenElement) await document.exitFullscreen?.(); } catch {}
    } else {
      setFeedback(els.exitMsg, "PIN pengawas salah. Keluar ditolak.", "err");
    }
  });
})();
