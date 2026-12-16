(() => {
  const el = id => document.getElementById(id);
  const upload = el('ocrAttachment');
  const status = el('bankOcrStatus');
  let generation = 0;
  let ocrRequested = false;
  let workerPromise;
  const banks = [
    ['ธนาคารกสิกรไทย', /กสิกร|kasikorn|kbank/i],
    ['ธนาคารไทยพาณิชย์', /ไทยพาณิชย์|siam\s*commercial|\bscb\b/i],
    ['ธนาคารกรุงเทพ', /กรุงเทพ|bangkok\s*bank|\bbbl\b/i],
    ['ธนาคารกรุงไทย', /กรุงไทย|krung\s*thai|\bktb\b/i],
    ['ธนาคารกรุงศรีอยุธยา', /กรุงศรี|ayudhya|krungsri|\bbay\b/i],
    ['ธนาคารทหารไทยธนชาต', /ทหารไทย|ธนชาต|ttb|tmbthanachart/i],
    ['ธนาคารออมสิน', /ออมสิน|government\s*savings|\bgsb\b/i]
  ];
  const normalizeDigits = s => s.replace(/[๐-๙]/g, c => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(c)));
  function candidates(text) {
    const lines = normalizeDigits(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const bank = banks.find(([, test]) => test.test(text));
    const numbers = [];
    lines.forEach((line, i) => {
      for (const hit of line.matchAll(/(?<!\d)(?:\d[\d\s\-–]{4,27}\d)(?!\d)/g)) {
        const number = hit[0].replace(/\D/g, '');
        if (number.length < 6 || number.length > 20) continue;
        const context = [lines[i - 1], line, lines[i + 1]].filter(Boolean).join(' ');
        const score = (/(เลข(?:ที่)?บัญชี|account\s*(?:no|number|#)|a\/c)/i.test(context) ? 10 : 0) + (number.length >= 9 && number.length <= 13 ? 3 : 0) - (/(บัตรประชาชน|citizen|id\s*(?:card|no)|โทร|phone|วันที่|date)/i.test(context) ? 10 : 0);
        numbers.push({ number, score });
      }
    });
    numbers.sort((a, b) => b.score - a.score);
    let name = '';
    for (const [i, line] of lines.entries()) {
      const match = line.match(/(?:ชื่อ(?:บัญชี|เจ้าของบัญชี)|account\s*name|ชื่อ\s*[-:]\s*สกุล)\s*[:：-]?\s*(.+)$/i) || (/(?:ชื่อ(?:บัญชี|เจ้าของบัญชี)|account\s*name)$/i.test(line) && lines[i + 1] ? [line, lines[i + 1]] : null);
      if (match) {
        name = match[1].replace(/^(?:นาย|นางสาว|นาง|คุณ)\s*/, s => s).trim();
        if (name.length >= 4) break;
      }
    }
    return { bank: bank?.[0] || '', number: numbers[0]?.number || '', name };
  }
  async function getWorker() {
    if (!workerPromise) {
      const base = new URL('ocr/', document.baseURI).href;
      workerPromise = Tesseract.createWorker(['tha', 'eng'], 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base.replace(/\/$/, ''),
        logger: m => { if (m.status === 'recognizing text' && ocrRequested) status.textContent = `กำลังอ่านข้อความ ${Math.round((m.progress || 0) * 100)}%`; }
      }).catch(error => { workerPromise = undefined; throw error; });
    }
    return workerPromise;
  }
  function clear() { generation++; ocrRequested = false; upload.value = ''; status.textContent = 'เลือกภาพหน้าบัญชีเพื่อช่วยกรอกข้อมูล'; }
  document.addEventListener('refund-form-reset', clear);
  el('fileList').addEventListener('click', event => { if (event.target.closest('[data-remove]')) clear(); });
  el('ocrDocuments').addEventListener('click', () => { ocrRequested = true; upload.click(); });
  upload.addEventListener('change', async event => {
    if (!ocrRequested) return;
    const image = Array.from(event.target.files).find(file => file.type.startsWith('image/'));
    upload.value = '';
    if (!image) return;
    const current = ++generation;
    if (image.size > 12 * 1024 * 1024) { status.textContent = 'ไฟล์ภาพใหญ่เกิน 12 MB กรุณากรอกข้อมูลบัญชีด้วยตนเอง'; return; }
    status.textContent = 'กำลังเตรียมอ่านข้อความจากภาพหน้าบัญชี…';
    try {
      const worker = await getWorker();
      if (current !== generation) return;
      const result = await worker.recognize(image);
      if (current !== generation) return;
      const data = candidates(result.data.text || '');
      if (data.bank) el('bank').value = data.bank;
      if (data.number) el('account').value = data.number;
      if (data.name) el('accountName').value = data.name;
      ocrRequested = false;
      const attachment = {file:image,attached:false};
      document.dispatchEvent(new CustomEvent('refund-ocr-document',{detail:attachment}));
      if (!attachment.attached) {
        status.textContent = 'อ่านภาพแล้ว แต่แนบเอกสารไม่สำเร็จ กรุณาแนบภาพอีกครั้งผ่าน SCAN แล้วกดอัพเดตเอกสาร';
        return;
      }
      status.textContent = data.bank || data.number || data.name
        ? 'อ่านข้อมูลและแนบภาพในรายการเอกสารแล้ว กรุณาตรวจสอบข้อมูลบัญชีอีกครั้ง'
        : 'แนบภาพในรายการเอกสารแล้ว แต่ไม่พบข้อมูลบัญชีที่ชัดเจน กรุณากรอกด้วยตนเอง';
    } catch (error) {
      if (current !== generation) return;
      ocrRequested = false;
      status.textContent = 'ไม่สามารถอ่านภาพนี้ได้ กรุณากรอกข้อมูลบัญชีด้วยตนเอง';
      console.error('Bank passbook OCR failed', error);
    }
  }, true);
})();
