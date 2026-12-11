// ===== JAVASCRIPT =====
// SoundSight — ฟังเสียงรอบตัว แล้วแปลงเป็น "ภาพกระพริบ + สั่น" ให้คนหูหนวก/หูตึง

// --- 0. อ้างอิง DOM ---
const startBtn     = document.getElementById('startBtn');
const statusText   = document.getElementById('statusText');
const levelBar     = document.getElementById('levelBar');
const levelText    = document.getElementById('levelText');
const freqText     = document.getElementById('freqText');
const canvas       = document.getElementById('spectrum');
const ctx2d        = canvas.getContext('2d');
const useAlarm     = document.getElementById('useAlarm');
const useBang      = document.getElementById('useBang');
const useName      = document.getElementById('useName');
const nameInput    = document.getElementById('nameInput');
const sensSlider   = document.getElementById('sensSlider');
const sensText     = document.getElementById('sensText');
const useAI        = document.getElementById('useAI');
const aiStatus     = document.getElementById('aiStatus');
const aiChips      = document.getElementById('aiChips');
const historyList  = document.getElementById('historyList');
const alertOverlay = document.getElementById('alertOverlay');
const alertEmoji   = document.getElementById('alertEmoji');
const alertText    = document.getElementById('alertText');

// 🚨 ตั้งค่า (ปรับตรงนี้ได้)
const CONFIG = {
  fftSize: 2048,          // ความละเอียดการแยกความถี่
  alarmMinHz: 2500,       // ช่วงความถี่สัญญาณเตือนไฟไหม้ส่วนใหญ่ (~3 kHz)
  alarmMaxHz: 4000,
  alarmHoldSec: 0.6,      // ต้องได้ยินเสียงแหลมสะสมนานกี่วินาทีถึงจะเตือน
  cooldownMs: 4000,       // กันเตือนรัว ๆ เรื่องเดียวกัน
  urgentTypes: ['bang', 'glass'], // ⚡ เสียงอันตราย → เตือนทันที ไม่หน่วง
  alertDelayMs: 0,        // ⏱️ หน่วงก่อนขึ้นจอแจ้งเตือน (ms) — ตอนเดโมตั้ง 1500 ให้เห็นคลื่นเสียงก่อน
  aiThreshold: 0.3,       // ความมั่นใจขั้นต่ำของ AI (0–1)
  aiVersion: '0.10.14',   // เวอร์ชันไลบรารี MediaPipe Audio
  aiModel: 'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite',
  displayMaxHz: 8000      // กราฟโชว์ถึงกี่ Hz
};

// 💡 แบบการแจ้งเตือนแต่ละชนิด: emoji / ข้อความ / สี / รูปแบบการสั่น
const ALERT_TYPES = {
  alarm: { emoji: '🚨', text: 'สัญญาณเตือนดังอยู่!',         color: '#d9886a', vibrate: [500, 200, 500, 200, 500] },
  bang:  { emoji: '💥', text: 'เสียงดังกะทันหัน!',            color: '#e8c07a', vibrate: [300] },
  name:  { emoji: '🗣️', text: 'มีคนเรียกชื่อคุณ!',            color: '#a7b88f', vibrate: [200, 100, 200] },
  test:  { emoji: '⚡', text: 'ทดสอบการแจ้งเตือน',             color: '#e9b3a0', vibrate: [200] },
  // --- เสียงที่ AI จับได้ ---
  doorbell: { emoji: '🔔', text: 'มีคนกดกริ่ง!',          color: '#e8c07a', vibrate: [400, 150, 400] },
  knock:    { emoji: '🚪', text: 'มีคนเคาะประตู!',        color: '#e8c07a', vibrate: [200, 100, 200, 100, 200] },
  baby:     { emoji: '👶', text: 'เด็กร้องไห้!',           color: '#e9b3a0', vibrate: [600, 200, 600] },
  dog:      { emoji: '🐶', text: 'หมาเห่า!',              color: '#a7b88f', vibrate: [300, 100, 300] },
  phone:    { emoji: '📱', text: 'โทรศัพท์ดัง!',           color: '#e9b3a0', vibrate: [300, 100, 300, 100, 300] },
  horn:     { emoji: '🚗', text: 'แตรรถ! ระวังรถ',        color: '#d9886a', vibrate: [800] },
  glass:    { emoji: '🪟', text: 'มีเสียงของแตก!',        color: '#d9886a', vibrate: [500, 100, 500] },
  water:    { emoji: '🚰', text: 'น้ำไหลอยู่ ลืมปิดก๊อกไหม?', color: '#a7b88f', vibrate: [200, 200, 200] },
  cat:      { emoji: '🐱', text: 'แมวร้อง!',              color: '#a7b88f', vibrate: [200] }
};

// 💡 เสียงที่ AI (YAMNet) รู้จัก → จับคู่กับการแจ้งเตือนของเรา
//    ชื่อทางซ้ายต้องตรงกับชื่อคลาสของ YAMNet (ภาษาอังกฤษ)
const AI_SOUNDS = [
  { type: 'alarm',    labels: ['Smoke detector, smoke alarm', 'Fire alarm', 'Siren', 'Civil defense siren', 'Alarm', 'Buzzer'] },
  { type: 'doorbell', labels: ['Doorbell', 'Ding-dong'] },
  { type: 'knock',    labels: ['Knock'] },
  { type: 'baby',     labels: ['Baby cry, infant cry', 'Crying, sobbing'] },
  { type: 'dog',      labels: ['Dog', 'Bark', 'Bow-wow'] },
  { type: 'phone',    labels: ['Telephone bell ringing', 'Ringtone', 'Telephone'] },
  { type: 'horn',     labels: ['Vehicle horn, car horn, honking', 'Car alarm', 'Air horn, truck horn'] },
  { type: 'glass',    labels: ['Shatter', 'Glass'] },
  { type: 'water',    labels: ['Water tap, faucet', 'Sink (filling or washing)'] },
  { type: 'cat',      labels: ['Cat', 'Meow'] }
];

// 💡 ชื่อไทยสำหรับโชว์ใน "AI ได้ยิน"
const AI_THAI = {
  'Speech': 'เสียงพูด', 'Music': 'เพลง', 'Silence': 'เงียบ', 'Doorbell': 'กริ่งประตู', 'Ding-dong': 'กริ่งติ๊งต่อง',
  'Knock': 'เคาะ', 'Baby cry, infant cry': 'เด็กร้อง', 'Crying, sobbing': 'เสียงร้องไห้', 'Dog': 'หมา', 'Bark': 'หมาเห่า',
  'Cat': 'แมว', 'Meow': 'แมวร้อง', 'Smoke detector, smoke alarm': 'เครื่องเตือนควัน', 'Fire alarm': 'สัญญาณไฟไหม้',
  'Siren': 'ไซเรน', 'Alarm': 'สัญญาณเตือน', 'Buzzer': 'ออด', 'Telephone bell ringing': 'โทรศัพท์ดัง', 'Ringtone': 'ริงโทน',
  'Telephone': 'โทรศัพท์', 'Vehicle horn, car horn, honking': 'แตรรถ', 'Car alarm': 'สัญญาณกันขโมยรถ', 'Shatter': 'ของแตก',
  'Glass': 'แก้ว/กระจก', 'Water tap, faucet': 'ก๊อกน้ำ', 'Clapping': 'ปรบมือ', 'Typing': 'พิมพ์คีย์บอร์ด',
  'Computer keyboard': 'คีย์บอร์ด', 'Beep, bleep': 'เสียงบี๊บ', 'Sine wave': 'คลื่นเสียงบริสุทธิ์', 'Whistle': 'นกหวีด',
  'Laughter': 'เสียงหัวเราะ', 'Inside, small room': 'ในห้อง', 'Vehicle': 'รถ', 'Bell': 'กระดิ่ง'
};

// --- ตัวแปรสถานะ ---
let audioCtx = null;
let analyser = null;
let freqData = null;   // ความดังแต่ละความถี่ (dB)
let timeData = null;   // คลื่นเสียงดิบ
let alarmTime = 0;     // เวลาสะสมที่ได้ยินเสียงแหลมช่วงไซเรน
let avgPeak = -60;     // ค่ายอดคลื่นเฉลี่ยของเสียงพื้นหลัง (ใช้จับเสียงดังกะทันหัน)
let hits = [];         // เวลาที่ได้ยินเสียงกระแทกล่าสุด (ใช้นับจังหวะเคาะประตู)
let bangTimer = null;
let aiHistory = [];    // ผล AI ย้อนหลัง 3 วิ (ใช้กรองเสียงเคาะปลอม)
let pending = null;    // เสียงพุ่งขึ้นที่รอตรวจว่าสั้นไหม
let sustained = false;  // กำลังมีเสียงยาวดังค้างอยู่ (ไม่ใช่เสียงกระแทก)
let lastFrame = performance.now();
let lastAlertAt = {};  // เวลาเตือนล่าสุดของแต่ละชนิด
let micStream = null;  // สตรีมไมค์ (ใช้ร่วมกับ AI)
let aiClassifier = null; // โมเดล AI YAMNet
let aiCtx = null;      // AudioContext 16 kHz สำหรับ AI
let speechRec = null;  // ตัวฟังชื่อ


// --- 1. เริ่มฟังไมค์ ---
async function startListening() {
  if (audioCtx) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    micStream = stream;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = CONFIG.fftSize;
    analyser.smoothingTimeConstant = 0.3;
    source.connect(analyser);

    freqData = new Float32Array(analyser.frequencyBinCount);
    timeData = new Float32Array(analyser.fftSize);

    startBtn.textContent = '👂 Listening...';
    startBtn.classList.add('on');
    statusText.textContent = 'กำลังฟังเสียงรอบตัว';

    if (useName.checked) startNameListener();
    if (useAI.checked) startAI();
    requestAnimationFrame(loop);
  } catch (err) {
    console.error(err);
    statusText.textContent = '❌ เปิดไมค์ไม่ได้ — กดอนุญาตไมค์ในเบราว์เซอร์ก่อนนะ';
  }
}


// --- 2. ลูปหลัก: วิเคราะห์เสียงทุกเฟรม ---
function loop(now) {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;

  analyser.getFloatFrequencyData(freqData);
  analyser.getFloatTimeDomainData(timeData);

  // 2.1 ความดัง: RMS → dB  (dBFS ติดลบ, บวก 100 ให้อ่านง่ายเป็นค่าประมาณ)
  let sum = 0;
  for (let i = 0; i < timeData.length; i++) sum += timeData[i] * timeData[i];
  const rms = Math.sqrt(sum / timeData.length);
  const dbfs = 20 * Math.log10(rms + 1e-8);

  // 💡 ค่ายอดคลื่น (peak) — เสียงเคาะสั้นมาก ถ้าใช้ค่าเฉลี่ยจะจับไม่ได้ เลยดูยอดสูงสุดแทน
  let peak = 0;
  for (let i = 0; i < timeData.length; i++) peak = Math.max(peak, Math.abs(timeData[i]));
  const peakDbfs = 20 * Math.log10(peak + 1e-8);
  const level = Math.max(0, dbfs + 100);

  // 2.2 ความถี่เด่น: หา bin ที่ดังสุด แล้วแปลงเป็น Hz
  const binHz = audioCtx.sampleRate / CONFIG.fftSize;
  let peakIdx = 0, peakDb = -Infinity, total = 0;
  for (let i = 2; i < freqData.length; i++) {
    total += freqData[i];
    if (freqData[i] > peakDb) { peakDb = freqData[i]; peakIdx = i; }
  }
  const peakHz = peakIdx * binHz;
  const meanDb = total / (freqData.length - 2);

  // 2.3 อัปเดตหน้าจอ
  levelBar.style.width = Math.min(100, level) + '%';
  levelText.textContent = level.toFixed(0) + ' dB';
  freqText.textContent = peakDb > -70 ? Math.round(peakHz) + ' Hz' : '-- Hz';
  drawSpectrum(binHz);

  // 2.4 ตรวจจับ
  const sens = Number(sensSlider.value);
  if (useAlarm.checked) detectAlarm(peakHz, peakDb, meanDb, sens, dt);
  if (useBang.checked)  detectBang(peakDbfs, sens);

  requestAnimationFrame(loop);
}


// --- 3. ตรวจจับสัญญาณเตือน/ไซเรน ---
// 💡 หลักการ: สัญญาณเตือนไฟไหม้เป็น "เสียงแหลมโทนเดียว" ราว 3 kHz
//    → ความถี่เด่นอยู่ในช่วง 2.5–4 kHz และดังกว่าค่าเฉลี่ยทั้งสเปกตรัมมาก ๆ (เป็นโทนชัด ไม่ใช่เสียงซ่า)
function detectAlarm(peakHz, peakDb, meanDb, sens, dt) {
  const minPeak = -40 - sens * 3;   // ไวมาก = ยอมรับเสียงเบากว่า
  const isTonal = (peakDb - meanDb) > 30;
  const inRange = peakHz >= CONFIG.alarmMinHz && peakHz <= CONFIG.alarmMaxHz;

  if (inRange && isTonal && peakDb > minPeak) {
    alarmTime += dt;
  } else {
    alarmTime = Math.max(0, alarmTime - dt * 0.5); // ลดช้า ๆ เพราะไซเรนบางแบบดังเป็นจังหวะ
  }

  if (alarmTime > CONFIG.alarmHoldSec) {
    showAlert('alarm', Math.round(peakHz) + ' Hz');
    alarmTime = 0;
  }
}


// --- 4. ตรวจจับเสียงดังกะทันหัน ---
// 💡 เทียบกับเสียงพื้นหลังเฉลี่ย ถ้ากระโดดขึ้นเกิน X dB ทันที = เสียงเคาะ/ของตก
function detectBang(pk, sens) {
  pk = Math.max(pk, -80);            // 💡 กันค่าตอนเงียบสนิททำให้ค่าเฉลี่ยเพี้ยน
  const jump  = 26 - sens * 2;       // ต้องดังกว่าพื้นหลังกี่ dB (ไว 6 → 14 dB)
  const minDb = -24 - sens * 2;      // ต้องดังอย่างน้อยเท่านี้ (ไว 6 → -36 dBFS)
  const now = performance.now();

  // 0) ถ้าเสียงยาวเพิ่งจบ (เบาลงใกล้พื้นหลังแล้ว) → พร้อมจับใหม่
  if (sustained && pk < avgPeak + jump / 2) sustained = false;

  // 1) เจอเสียงพุ่งขึ้นทันที → จดไว้ก่อน (ยังไม่นับ)
  if (!pending && !sustained && pk - avgPeak > jump && pk > minDb && (!hits.length || now - hits[hits.length - 1] > 120)) {
    pending = { t: now, pk, diff: pk - avgPeak };
  }

  // 2) 💡 เสียงกระแทก (เคาะ/ตบ) ต้อง "สั้น" — ภายใน 0.15 วิ ต้องเบาลงเร็ว
  //    ถ้ายังดังค้าง = เสียงยาว เช่น บี๊บ ไซเรน เพลง → ไม่นับ
  if (pending && now - pending.t > 150) {
    const isShort = pk < pending.pk - 12;
    const p = pending;
    pending = null;
    if (isShort) registerHit(now, p.diff);
    else sustained = true;            // ดังค้าง = เสียงยาว → รอให้จบก่อน
  }

  if (!pending) avgPeak = avgPeak * 0.98 + pk * 0.02; // ค่าเฉลี่ยเคลื่อนที่
}

// 💡 เสียงที่ "สั้นและดัง" แต่ไม่ใช่การเคาะ เช่น หมาเห่า แมวร้อง คนพูด
const NOT_IMPACT = ['Animal', 'Dog', 'Bark', 'Cat', 'Meow', 'Speech', 'Music', 'Baby cry, infant cry',
  'Crying, sobbing', 'Vehicle horn, car horn, honking', 'Shatter', 'Glass', 'Telephone', 'Singing', 'Laughter'];

// AI ได้ยินเสียงพวกนี้ในช่วง 3 วิที่ผ่านมาไหม
function aiHeard(names) {
  return aiHistory.some(h => h.cats.some(c => c.score > 0.3 && names.includes(c.categoryName)));
}

// เตือนเคาะ/กระแทก แบบรอ AI ยืนยันก่อน 1 วิ (ถ้า AI ไม่ได้เปิด → เตือนเลย)
function ruleAlert(type, detail) {
  if (!aiCtx || !useAI.checked) { showAlert(type, detail); return; }
  const t = performance.now();
  setTimeout(() => {
    // ดูผล AI ย้อนหลัง 3 วิ ว่าเคยได้ยินเสียงพวกนี้ไหม
    const has = aiHeard;
    if (has(['Knock', 'Door'])) showAlert('knock', detail);      // AI ยืนยันว่าเป็นเสียงเคาะ
    else if (!has(NOT_IMPACT)) showAlert(type, detail);
  }, 1100);
}

function registerHit(now, diff) {
  hits = hits.filter(t => now - t < 1500);
  hits.push(now);
  clearTimeout(bangTimer);

  if (hits.length >= 2) {
    // 🚪 กระแทก 2 ครั้งขึ้นไปภายใน 1.5 วิ = เคาะประตู
    ruleAlert('knock', 'เคาะ ' + hits.length + ' ครั้ง');
  } else {
    // 💥 ครั้งเดียว: รอดูก่อนว่าจะมีครั้งที่ 2 ไหม ถ้าไม่มี = เสียงดังกะทันหัน
    bangTimer = setTimeout(() => {
      if (hits.length === 1) {
        // ⚡ ดังกว่าพื้นหลัง 30 dB ขึ้นไป = อันตราย → เตือนทันที (ถ้า AI ไม่ได้บอกว่าเป็นเสียงอื่น)
        if (diff >= 30 && !aiHeard(NOT_IMPACT.concat(['Knock', 'Door']))) showAlert('bang', '+' + diff.toFixed(0) + ' dB');
        else ruleAlert('bang', '+' + diff.toFixed(0) + ' dB');
      }
      hits = [];
    }, 450);
  }
}


// --- 5. วาดสเปกตรัม ---
function drawSpectrum(binHz) {
  const w = canvas.width, h = canvas.height;
  ctx2d.fillStyle = '#4b3a2e';
  ctx2d.fillRect(0, 0, w, h);

  const maxBin = Math.floor(CONFIG.displayMaxHz / binHz);

  // แถบไฮไลต์ช่วงไซเรน
  const x1 = (CONFIG.alarmMinHz / CONFIG.displayMaxHz) * w;
  const x2 = (CONFIG.alarmMaxHz / CONFIG.displayMaxHz) * w;
  ctx2d.fillStyle = 'rgba(233,179,160,0.22)';
  ctx2d.fillRect(x1, 0, x2 - x1, h);

  // แท่งความถี่
  const barW = w / maxBin;
  for (let i = 0; i < maxBin; i++) {
    const v = Math.max(0, (freqData[i] + 100) / 80); // -100..-20 dB → 0..1
    const bh = v * h;
    ctx2d.fillStyle = `hsl(${90 - v * 75}, ${35 + v * 30}%, ${60 + v * 10}%)`  // เขียวเสจ → มัสตาร์ด → อิฐ;
    ctx2d.fillRect(i * barW, h - bh, barW + 0.5, bh);
  }

  // ป้ายแกนความถี่
  ctx2d.fillStyle = '#d8c4a8';
  ctx2d.font = '14px sans-serif';
  for (let k = 0; k <= 8; k += 2) {
    ctx2d.fillText(k + 'k', (k / 8) * w + 3, h - 4);
  }
}


// --- 6. ฟังชื่อด้วย Web Speech API ---
function startNameListener() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { statusText.textContent += ' · ⚠️ เบราว์เซอร์นี้ไม่รองรับการฟังชื่อ (ใช้ Chrome)'; return; }

  speechRec = new SR();
  speechRec.lang = 'th-TH';
  speechRec.continuous = true;
  speechRec.interimResults = true;

  speechRec.onresult = (e) => {
    const name = nameInput.value.trim();
    if (!name) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const said = e.results[i][0].transcript;
      if (said.includes(name)) showAlert('name', '“' + said.trim() + '”');
    }
  };
  // 💡 Chrome จะหยุดฟังเองเป็นระยะ → สั่งเริ่มใหม่อัตโนมัติ
  speechRec.onend = () => { if (useName.checked) speechRec.start(); };
  speechRec.start();
}

useName.addEventListener('change', () => {
  if (!audioCtx) return;
  if (useName.checked) startNameListener();
  else if (speechRec) { speechRec.onend = null; speechRec.stop(); }
});


// --- 7. AI จดจำเสียง (YAMNet ผ่าน MediaPipe) ---
// 💡 YAMNet = โมเดลของ Google ที่ฝึกมาแล้ว รู้จักเสียง 521 แบบ → ไม่ต้องเทรนเอง
//    AI ต้องการเสียงที่ 16,000 Hz เลยแยก AudioContext อีกตัวไว้ให้ AI โดยเฉพาะ
async function startAI() {
  if (aiCtx) return;
  aiStatus.textContent = '⏳ กำลังโหลด AI (ครั้งแรกอาจใช้เวลาสักครู่)...';
  try {
    if (!aiClassifier) {
      const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@' + CONFIG.aiVersion;
      const { AudioClassifier, FilesetResolver } = await import(base + '/audio_bundle.mjs');
      const fileset = await FilesetResolver.forAudioTasks(base + '/wasm');
      aiClassifier = await AudioClassifier.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: CONFIG.aiModel },
        maxResults: 5
      });
    }

    aiCtx = new AudioContext({ sampleRate: 16000 });
    const src = aiCtx.createMediaStreamSource(micStream);
    // 💡 AI ต้องฟังทีละ ~1 วิ แต่เราเลื่อนหน้าต่างทีละ 0.5 วิ → รู้ผลเร็วขึ้นเท่าตัว
    const node = aiCtx.createScriptProcessor(8192, 1, 1); // ≈ 0.5 วินาทีต่อรอบ
    const win = new Float32Array(16384);                  // หน้าต่างเสียงล่าสุด ≈ 1 วินาที
    node.onaudioprocess = (e) => {
      if (!useAI.checked) return;
      const chunk = e.inputBuffer.getChannelData(0);
      win.copyWithin(0, chunk.length);
      win.set(chunk, win.length - chunk.length);
      const res = aiClassifier.classify(win, aiCtx.sampleRate);
      const cats = res[0]?.classifications[0]?.categories || [];
      showAIChips(cats);
      const nowT = performance.now();
      aiHistory.push({ t: nowT, cats });
      aiHistory = aiHistory.filter(h => nowT - h.t < 3000);
      checkAISounds(cats);
    };
    src.connect(node);
    node.connect(aiCtx.destination); // ต้องต่อออกลำโพงถึงจะทำงาน (แต่ไม่มีเสียงออก)

    aiStatus.textContent = '✅ AI พร้อมแล้ว — กำลังฟัง';
  } catch (err) {
    console.error(err);
    aiCtx = null;
    aiStatus.textContent = '❌ โหลด AI ไม่ได้ (เช็กเน็ต) — ตัวจับไซเรน/เสียงดังยังใช้ได้ตามปกติ';
  }
}

// แสดง 3 อันดับเสียงที่ AI ได้ยินตอนนี้
function showAIChips(cats) {
  const top = cats.slice(0, 3).filter(c => c.score > 0.1);
  if (!top.length) { aiChips.innerHTML = '<span class="chip muted">—</span>'; return; }
  aiChips.innerHTML = top.map(c => {
    const name = AI_THAI[c.categoryName] || c.categoryName;
    return `<span class="chip">${name} ${(c.score * 100).toFixed(0)}%</span>`;
  }).join('');
}

// ถ้าเจอเสียงที่อยู่ใน AI_SOUNDS และมั่นใจพอ → เตือน
function checkAISounds(cats) {
  for (const c of cats) {
    if (c.score < CONFIG.aiThreshold) continue;
    const hit = AI_SOUNDS.find(g => g.labels.includes(c.categoryName));
    if (hit) {
      showAlert(hit.type, 'AI ' + (c.score * 100).toFixed(0) + '%');
      return;
    }
  }
}

useAI.addEventListener('change', () => {
  if (useAI.checked && audioCtx) startAI();
  if (!useAI.checked) aiChips.innerHTML = '<span class="chip muted">ปิดอยู่</span>';
});


// --- 8. แสดงการแจ้งเตือน: กระพริบจอ + สั่น + บันทึกประวัติ ---
function showAlert(type, detail = '') {
  const now = Date.now();
  if (type !== 'test' && lastAlertAt[type] && now - lastAlertAt[type] < CONFIG.cooldownMs) return;
  lastAlertAt[type] = now;

  // ⏱️ หน่วงก่อนขึ้นจอ (ถ้าตั้งไว้) ให้เห็นคลื่นเสียงก่อน
  if (CONFIG.alertDelayMs > 0 && !CONFIG.urgentTypes.includes(type)) setTimeout(() => displayAlert(type, detail), CONFIG.alertDelayMs);
  else displayAlert(type, detail);
}

function displayAlert(type, detail) {
  const a = ALERT_TYPES[type];
  alertEmoji.textContent = a.emoji;
  alertText.textContent = a.text;
  alertOverlay.style.setProperty('--flash', a.color);
  alertOverlay.classList.add('show');

  if (navigator.vibrate) navigator.vibrate(a.vibrate); // สั่นได้บนมือถือ Android

  addHistory(a.emoji + ' ' + a.text + (detail ? ' (' + detail + ')' : ''));

  clearTimeout(showAlert.timer);
  showAlert.timer = setTimeout(dismissAlert, 3500);
}

function dismissAlert() {
  alertOverlay.classList.remove('show');
}

function addHistory(text) {
  const empty = historyList.querySelector('.empty');
  if (empty) empty.remove();
  const li = document.createElement('li');
  const time = new Date().toLocaleTimeString('th-TH');
  li.innerHTML = `<span class="time">${time}</span>${text}`;
  historyList.prepend(li);
}


// --- 9. ปุ่มทดสอบ: เล่นเสียงไซเรน 3 kHz แบบเครื่องเตือนไฟไหม้ (บี๊บ 3 ครั้ง) ---
function playTestAlarm() {
  const ac = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = ac.currentTime;
  for (let n = 0; n < 3; n++) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.frequency.value = 3100;
    gain.gain.value = 0.3;
    osc.connect(gain).connect(ac.destination);
    osc.start(t0 + n * 0.75);
    osc.stop(t0 + n * 0.75 + 0.5);
  }
}

sensSlider.addEventListener('input', () => sensText.textContent = sensSlider.value);
