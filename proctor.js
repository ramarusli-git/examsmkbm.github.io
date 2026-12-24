(() => {
  const PREFIX = "EXM1:";
  const els = {
    examTitleInput: document.getElementById("examTitleInput"),
    formUrlInput: document.getElementById("formUrlInput"),
    ttlInput: document.getElementById("ttlInput"),
    secretInput: document.getElementById("secretInput"),
    proctorPinInput: document.getElementById("proctorPinInput"),
    generateBtn: document.getElementById("generateBtn"),
    outputBox: document.getElementById("outputBox"),
    payloadOutput: document.getElementById("payloadOutput"),
    copyBtn: document.getElementById("copyBtn"),
    copyMsg: document.getElementById("copyMsg"),
  };

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  els.generateBtn.addEventListener("click", async () => {
    const title = els.examTitleInput.value.trim() || "Ujian";
    const url = els.formUrlInput.value.trim();
    const ttlMin = Math.max(5, Number(els.ttlInput.value) || 90);
    const secret = els.secretInput.value.trim() || "DEFAULT-SECRET";
    const pin = els.proctorPinInput.value.trim() || "2026";

    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || !parsed.hostname.endsWith("google.com")) {
        alert("Masukkan URL Google Form HTTPS yang valid.");
        return;
      }
    } catch {
      alert("Format URL tidak valid.");
      return;
    }

    const exp = Date.now() + ttlMin * 60 * 1000;
    const pinHash = await sha256Hex(pin);
    const sig = await sha256Hex(`${title}|${url}|${exp}|${secret}`);
    const payloadObj = { title, url, exp, pinHash, sig };
    const encoded = PREFIX + btoa(JSON.stringify(payloadObj));

    els.payloadOutput.value = encoded;
    els.outputBox.classList.remove("hidden");
    els.copyMsg.textContent = "";
  });

  els.copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.payloadOutput.value);
      els.copyMsg.textContent = "Payload berhasil disalin.";
      els.copyMsg.className = "feedback ok";
    } catch {
      els.copyMsg.textContent = "Salin manual dari kotak teks.";
      els.copyMsg.className = "feedback";
    }
  });
})();
