/* Prototype policy detail and persisted refund activity, shared by same-origin tabs. */
const POLICY_REFUND_STORAGE = 'smile-policy-refund-history-v1';
let activePolicyApplication = null;
const policyTabs = [
  ['application','ข้อมูล APPLICATION'],['insured','ข้อมูลผู้เอาประกัน'],
  ['payer','ข้อมูลผู้ชำระเบี้ย'],['coverage','ความคุ้มครอง'],['account','ข้อมูลบัญชี'],
  ['finance','การเงิน'],['documents','เอกสาร'],['policy','กรมธรรม์'],
  ['work','ประวัติคิวงาน'],['history','ประวัติทำรายการ'],['notes','บันทึกข้อความ'],['claims','ประวัติการเคลม']
];
function readPolicyRefundHistory() {
  try {
    const rows = JSON.parse(localStorage.getItem(POLICY_REFUND_STORAGE) || '[]');
    return Array.isArray(rows) ? rows.filter(r => r && typeof r.id === 'string' && typeof r.application === 'string' && Number.isFinite(r.amount) && !Number.isNaN(Date.parse(r.submittedAt))) : [];
  } catch { return []; }
}
function nextRefundRequestId(day) {
  const prefix = 'RF' + day.replaceAll('-','');
  const used = [...records, ...readPolicyRefundHistory()].filter(r=>r.id.startsWith(prefix));
  const last = used.reduce((n,r)=>Math.max(n,Number(r.id.slice(prefix.length))||0),0);
  return prefix + String(last+1).padStart(4,'0');
}
function persistPolicyRefund(record) {
  const entry = {
    ...record,
    files:(record.files||[]).map(file=>({name:file.name,size:file.size,url:file.url,source:file.source}))
  };
  try {
    const entries=readPolicyRefundHistory().filter(r=>r.id!==entry.id);
    entries.push(entry);
    localStorage.setItem(POLICY_REFUND_STORAGE,JSON.stringify(entries));
    return true;
  } catch {
    $('confirmDialog').close();
    $('policyHistorySaveError').hidden=false;
    $('policyHistorySaveError').focus();
    return false;
  }
}
function policyByApplication(application) {
  return policies.find(p=>p.application===application) || readPolicyRefundHistory().find(r=>r.application===application)?.policySnapshot;
}
function policyRefundEntries(application) {
  const entries=new Map();
  [...records,...readPolicyRefundHistory()].forEach(r=>{if(r.application===application)entries.set(r.id,r)});
  return [...entries.values()].sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt)||b.id.localeCompare(a.id));
}
function policyActivityDate(value) {
  const stamp=new Date(value);
  const day=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric'}).format(stamp);
  const time=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(stamp);
  return day+' '+time;
}
function policyFactsMarkup(fields) {
  return '<dl class="policy-detail-grid">'+fields.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value??'—')}</dd></div>`).join('')+'</dl>';
}
function policyRefundActivity(application) {
  return policyRefundEntries(application).flatMap(record=>refundHistory(record).map(event=>({
    ...event,requestId:record.id,
    label:event.label
  }))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.requestId.localeCompare(a.requestId)||Number(b.status!=='ส่งคำขอ')-Number(a.status!=='ส่งคำขอ'));
}
function renderPolicyActivity() {
  const events=policyRefundActivity(activePolicyApplication);
  $('policyTabPanel').innerHTML=events.length?`<ol class="policy-activity-timeline" aria-label="ประวัติทำรายการ เรียงล่าสุดก่อน">${events.map(event=>`<li class="policy-log-entry"><div class="policy-log-meta"><time datetime="${esc(event.at)}">${esc(policyActivityDate(event.at))}</time><div>${esc(event.actor||'—')}</div></div><div class="policy-log-spine" aria-hidden="true"><span></span></div><div class="policy-log-content"><div class="policy-log-action">${esc(event.label)}${event.status==='ส่งคำขอ'?'':`<div class="hint">${esc(event.status)}</div>`}</div><a class="policy-log-link" href="?refund=${encodeURIComponent(event.requestId)}" target="_blank" rel="noopener" aria-label="เปิดรายละเอียดคำขอคืนเงิน ${esc(event.requestId)} ในแท็บใหม่">รายละเอียด</a></div></li>`).join('')}</ol>`:'<div class="empty" role="status">ยังไม่มีประวัติการขอคืนเงินของกรมธรรม์นี้</div>';
}
function selectPolicyTab(key,focus=false) {
  if(!policyTabs.some(([id])=>id===key))return;
  document.querySelectorAll('[data-policy-tab]').forEach(button=>{
    const selected=button.dataset.policyTab===key;
    button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;
    if(selected){$('policyTabPanel').setAttribute('aria-labelledby',button.id);if(focus)button.focus();}
  });
  const p=policyByApplication(activePolicyApplication);
  if(!p)return;
  if(key==='history'){renderPolicyActivity();return;}
  const sections={
    application:['ข้อมูลรถยนต์',[['เลขทะเบียน',p.plateNumber],['จังหวัดที่จดทะเบียน',p.province],['หมายเลขตัวถัง',p.chassis],['ประเภทการชำระ',p.paymentType],['วันที่เริ่มคุ้มครอง',longDate(p.coverageStart)],['วันที่สิ้นสุดคุ้มครอง',longDate(p.coverageEnd)]]],
    insured:['ข้อมูลผู้เอาประกัน',[['ชื่อผู้เอาประกัน',p.name],['เลขบัตรประชาชนผู้เอาประกัน',p.citizen],['เบอร์โทรศัพท์',p.insuredPhone]]],
    payer:['ข้อมูลผู้ชำระเบี้ย',[['ชื่อผู้ชำระเบี้ย',p.payer],['เลขบัตรประชาชนผู้ชำระเบี้ย',p.payerCitizen],['สาขาผู้ชำระเบี้ย',p.payerBranch],['เบอร์โทรศัพท์',p.payerPhone]]],
    coverage:['ความคุ้มครอง',[['แผนประกัน',p.plan],['วันที่เริ่มคุ้มครอง',longDate(p.coverageStart)],['วันที่สิ้นสุดคุ้มครอง',longDate(p.coverageEnd)]]],
    policy:['ข้อมูลกรมธรรม์',[['เลขที่ Application',p.application],['บริษัทประกัน',p.insurer],['แผน',p.plan],['สถานะ',p.applicationStatus],['วันที่ยกเลิก',longDate(p.cancelDate)]]],
    finance:['การเงิน',[['ประเภทการชำระ',p.paymentType],['เบี้ย',money(p.premium)+' บาท'],['จำนวนคำขอคืนเงิน',policyRefundEntries(p.application).length+' รายการ']]]
  };
  if(sections[key]){const [title,fields]=sections[key];$('policyTabPanel').innerHTML=`<h2 class="policy-section-heading">${esc(title)}</h2>${policyFactsMarkup(fields)}`;}
  else $('policyTabPanel').innerHTML=`<h2 class="policy-section-heading">${esc(policyTabs.find(([id])=>id===key)[1])}</h2><div class="empty">ยังไม่มีข้อมูลในส่วนนี้</div>`;
}
function openPolicyDetail(application,tab='application') {
  activePolicyApplication=application;
  const p=policyByApplication(application);
  show('policy');$('toolbarTitle').textContent='รายละเอียดกรมธรรม์';$('crumb').textContent='ค้นหากรมธรรม์ / รายละเอียดกรมธรรม์';
  $('policyDetailError').hidden=!!p;$('policyDetailBody').hidden=!p;
  if(!p){$('policyDetailError').textContent='ไม่พบข้อมูลกรมธรรม์ของ Application นี้';return;}
  renderPolicySummary(p,'policyDetailSummary');
  $('policyDetailTabs').innerHTML=policyTabs.map(([key,label])=>`<button type="button" role="tab" id="policy-tab-${key}" data-policy-tab="${key}" aria-controls="policyTabPanel" aria-selected="false" tabindex="-1">${esc(label)}</button>`).join('');
  selectPolicyTab(tab);
}
$('policyDetailTabs').addEventListener('click',event=>{const tab=event.target.closest('[data-policy-tab]');if(tab)selectPolicyTab(tab.dataset.policyTab)});
$('policyDetailTabs').addEventListener('keydown',event=>{
  const current=event.target.closest('[data-policy-tab]');if(!current||!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
  event.preventDefault();const i=policyTabs.findIndex(([id])=>id===current.dataset.policyTab);
  const next=event.key==='Home'?0:event.key==='End'?policyTabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+policyTabs.length)%policyTabs.length;
  selectPolicyTab(policyTabs[next][0],true);
});
window.addEventListener('storage',event=>{if(event.key===POLICY_REFUND_STORAGE&&!$('policyView').hidden&&document.querySelector('[data-policy-tab="history"]').getAttribute('aria-selected')==='true')renderPolicyActivity()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('policyView').hidden&&document.querySelector('[data-policy-tab="history"]').getAttribute('aria-selected')==='true')renderPolicyActivity()});
const policyRoute=new URLSearchParams(window.location.search);
function openRefundRequestDetail(id) {
  let record=records.find(row=>row.id===id);
  if(!record) {
    const saved=readPolicyRefundHistory().find(row=>row.id===id);
    if(saved) {
      const policy=saved.policySnapshot||policyByApplication(saved.application)||{};
      record={...policy,...saved,policySnapshot:saved.policySnapshot||policy,
        policy:saved.application, payer:saved.payer??policy.payer,
        plan:saved.plan??policy.plan, paymentType:saved.paymentType??policy.paymentType,
        cancelDate:saved.cancelDate??policy.cancelDate,
        updated:saved.updated||saved.date,updatedAt:saved.updatedAt||saved.submittedAt,
        files:Array.isArray(saved.files)?saved.files:[],
        paymentRowsSnapshot:saved.paymentRowsSnapshot||[],
        legacyHistoryOnly:!Array.isArray(saved.paymentRowsSnapshot)};
      records.push(record);
    }
  }
  if(record){
    detail(id);
    if(record.legacyHistoryOnly)$('detail-paymentEmpty').textContent='ยังไม่มีข้อมูลรายงวดที่บันทึกไว้สำหรับคำขอตัวอย่างเดิมนี้';
    return;
  }
  show('detail');
  $('detailView').innerHTML='<section class="card"><div class="content" role="alert">ไม่พบข้อมูลคำขอคืนเงิน กรุณาเปิดรายการจากประวัติทำรายการอีกครั้ง</div></section>';
}
if(policyRoute.has('refund'))openRefundRequestDetail(policyRoute.get('refund'));
else if(policyRoute.has('application'))openPolicyDetail(policyRoute.get('application'),policyRoute.get('tab')||'application');
