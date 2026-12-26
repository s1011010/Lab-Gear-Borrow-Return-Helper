/* 信通实训室 · 设备借还助手前端 */
const $ = (id) => document.getElementById(id);
const state = {
  overview: null, devices: [], records: [], modelMode: 'offline_stub',
  teachers: [], quickAction: 'checkout', draft: null,
};

/* ---------- 国际化词典（界面语言，业务台账数据保持原文） ---------- */
const I18N = {
  zh: {
    appTitle: '信通实训室 · 设备借还助手', handoverAt: '接班时点', asOf: '核对基准',
    modelOnline: '课程大模型已接入', modelOffline: '离线替身 · 真实模型未验证',
    panelAi: '自然语言整理 · 老师核对', panelAiTag: '先整理 → 再核对 → 后办理',
    aiLabel: '把同学的话或值班线索粘贴给助手', btnParse: '整理草稿', btnSample: '填入示例',
    aiHint: '整理只生成草稿，不会自动改账',
    panelQuick: '快捷办理', panelQuickTag: '单件签认', tabCheckout: '借出登记', tabCheckin: '点收归还',
    btnQuickSubmit: '确认交付并借出', btnQuickCheckin: '确认点收并归还',
    panelDevices: '设备矩阵', panelRecords: '登记簿流水',
    legendIn: '在柜', legendOut: '在外', legendOverdue: '逾期',
    stateAll: '全部状态', stateOverdue: '已逾期', stateReturned: '已点收',
    thRef: '页码行号', thAsset: '资产编号', thDevice: '设备 / 型号', thBorrower: '借用人',
    thPurpose: '用途', thCheckoutAt: '借出签认', thDue: '约定归还', thCheckinAt: '点收签认',
    thStatus: '状态', thOp: '操作',
    cluesTitle: '值班线索（只读 · 不单独改账）', clueNote: '交班便笺', clueChat: '实训室群聊节选',
    modalTitle: '设备详情', btnClose: '关闭', restoreBtn: '显示助手',
    labelBorrower: '借用人（化名）', labelDue: '约定归还日', labelPurpose: '用途',
    labelTeacher: '经手老师', labelCheckinTeacher: '点收老师', labelCheckinAt: '点收时间',
    labelCheckoutAt: '借出签认时间',
    compMenuHead: '值班助手 · 组件菜单', menuSkin: '🎨 更换皮肤', menuSize: '📐 显示大小',
    menuHide: '🙈 隐藏组件', menuCursor: '🖱️ 鼠标皮肤',
    menuBubble: '💬 气泡提示', menuReset: '↺ 恢复默认皮肤',
    menuSettings: '⚙️ 系统设置', pageMenuHead: '界面快捷菜单', pageRefresh: '🔄 刷新页面',
    pageCompact: '▦ 紧凑布局', pageReducedMotion: '✨ 减少动效（护眼）',
    cursorGalleryBtn: '🔍 查看全部光标状态', cursorGalleryTitle: '鼠标皮肤 · 全部光标状态',
    cursorGalleryHint: '当前皮肤的全部指针形态，均按完整角色等比呈现，无裁切。',
    skinPanelTitle: '选择 Q 版角色（9 款）', sizePanelTitle: '选择角色显示大小',
    sizeSmall: '小', sizeMedium: '中', sizeLarge: '大',
    menuFixed: '📌 固定位置', menuResetPos: '↩ 回到右上角',
    settingsTitle: '⚙ 系统设置', setTheme: '外观主题', setLang: '界面语言',
    setCursor: '鼠标皮肤', setCursorSize: '光标大小', cursorPreview: '当前指针预览', setCompanion: '右上角角色',
    setCharSize: '角色大小', setExtra: '实用选项', setReset: '↺ 恢复默认设置',
    optAnimations: '角色动作特效', optBubble: '气泡提示',
    optCursor: '鼠标皮肤', optMovable: '角色可拖动', optCompact: '紧凑布局',
    optClues: '显示值班线索', optReducedMotion: '减少动效（护眼）',
    kpiTotal: '台账设备总数', kpiTotalSub: '按资产编号认实物',
    kpiOut: '当前在外（未点收）', kpiOutSub: '未收回不可再借',
    kpiOverdue: '约定日已过', kpiOverdueSub: '到期不等于已归还', kpiToday: '当日办理笔数',
    aiInputPh: '例：黄博远想借 ESP32，DK-06，串口联调，下周一送回',
    borrowerPh: '如：林婉晴', purposePh: '如：串口调试',
    deviceFilterPh: '筛选编号 / 型号 / 借用人', recordQPh: '搜索编号 / 借用人 / 用途 / 页码行号',
    todaySub: (a, b) => `借出 ${a} · 点收 ${b}`,
    times: (n) => `${n} 次`,
    edit: '更正', noRecords: '无匹配记录', unknown: '未知', notCheckedIn: '未点收',
    unknownDue: '归期未知',
  },
  hant: {
    appTitle: '信通實訓室 · 設備借還助手', handoverAt: '接班時點', asOf: '核對基準',
    modelOnline: '課程大模型已接入', modelOffline: '離線替身 · 真實模型未驗證',
    panelAi: '自然語言整理 · 老師核對', panelAiTag: '先整理 → 再核對 → 後辦理',
    aiLabel: '把同學的話或值班線索貼給助手', btnParse: '整理草稿', btnSample: '填入示例',
    aiHint: '整理只生成草稿，不會自動改賬',
    panelQuick: '快捷辦理', panelQuickTag: '單件簽認', tabCheckout: '借出登記', tabCheckin: '點收歸還',
    btnQuickSubmit: '確認交付並借出', btnQuickCheckin: '確認點收並歸還',
    panelDevices: '設備矩陣', panelRecords: '登記簿流水',
    legendIn: '在櫃', legendOut: '在外', legendOverdue: '逾期',
    stateAll: '全部狀態', stateOverdue: '已逾期', stateReturned: '已點收',
    thRef: '頁碼行號', thAsset: '資產編號', thDevice: '設備 / 型號', thBorrower: '借用人',
    thPurpose: '用途', thCheckoutAt: '借出簽認', thDue: '約定歸還', thCheckinAt: '點收簽認',
    thStatus: '狀態', thOp: '操作',
    cluesTitle: '值班線索（只讀 · 不單獨改賬）', clueNote: '交班便箋', clueChat: '實訓室群聊節選',
    modalTitle: '設備詳情', btnClose: '關閉', restoreBtn: '顯示助手',
    labelBorrower: '借用人（化名）', labelDue: '約定歸還日', labelPurpose: '用途',
    labelTeacher: '經手老師', labelCheckinTeacher: '點收老師', labelCheckinAt: '點收時間',
    labelCheckoutAt: '借出簽認時間',
    compMenuHead: '值班助手 · 組件選單', menuSkin: '🎨 更換皮膚', menuSize: '📐 顯示大小',
    menuHide: '🙈 隱藏組件', menuCursor: '🖱️ 滑鼠皮膚',
    menuBubble: '💬 氣泡提示', menuReset: '↺ 恢復預設皮膚',
    menuSettings: '⚙️ 系統設定', pageMenuHead: '介面快捷選單', pageRefresh: '🔄 重新整理頁面',
    pageCompact: '▦ 緊湊版面', pageReducedMotion: '✨ 減少動效（護眼）',
    cursorGalleryBtn: '🔍 查看全部游標狀態', cursorGalleryTitle: '滑鼠皮膚 · 全部游標狀態',
    cursorGalleryHint: '目前皮膚的全部指標形態，均以完整角色等比例呈現，無裁切。',
    skinPanelTitle: '選擇 Q 版角色（9 款）', sizePanelTitle: '選擇角色顯示大小',
    sizeSmall: '小', sizeMedium: '中', sizeLarge: '大',
    menuFixed: '📌 固定位置', menuResetPos: '↩ 回到右上角',
    settingsTitle: '⚙ 系統設定', setTheme: '外觀主題', setLang: '介面語言',
    setCursor: '滑鼠皮膚', setCursorSize: '游標大小', cursorPreview: '目前指標預覽', setCompanion: '右上角角色',
    setCharSize: '角色大小', setExtra: '實用選項', setReset: '↺ 恢復預設設定',
    optAnimations: '角色動作特效', optBubble: '氣泡提示',
    optCursor: '滑鼠皮膚', optMovable: '角色可拖曳', optCompact: '緊湊版面',
    optClues: '顯示值班線索', optReducedMotion: '減少動效（護眼）',
    kpiTotal: '臺賬設備總數', kpiTotalSub: '按資產編號認實物',
    kpiOut: '目前在外（未點收）', kpiOutSub: '未收回不可再借',
    kpiOverdue: '約定日已過', kpiOverdueSub: '到期不等於已歸還', kpiToday: '當日辦理筆數',
    aiInputPh: '例：黃博遠想借 ESP32，DK-06，串口聯調，下週一送回',
    borrowerPh: '如：林婉晴', purposePh: '如：串口調試',
    deviceFilterPh: '篩選編號 / 型號 / 借用人', recordQPh: '搜尋編號 / 借用人 / 用途 / 頁碼行號',
    todaySub: (a, b) => `借出 ${a} · 點收 ${b}`,
    times: (n) => `${n} 次`,
    edit: '更正', noRecords: '無匹配記錄', unknown: '未知', notCheckedIn: '未點收',
    unknownDue: '歸期未知',
  },
  en: {
    appTitle: 'Lab Equipment Checkout Assistant', handoverAt: 'Handover', asOf: 'As of',
    modelOnline: 'Course LLM connected', modelOffline: 'Offline stub · model unverified',
    panelAi: 'Natural Language Draft · Teacher Review', panelAiTag: 'Draft → Review → Confirm',
    aiLabel: 'Paste a student message or duty note', btnParse: 'Parse Draft', btnSample: 'Sample',
    aiHint: 'Parsing only creates a draft; no ledger changes',
    panelQuick: 'Quick Action', panelQuickTag: 'Per-item sign-off', tabCheckout: 'Check Out', tabCheckin: 'Check In',
    btnQuickSubmit: 'Confirm Checkout', btnQuickCheckin: 'Confirm Check-in',
    panelDevices: 'Device Matrix', panelRecords: 'Ledger Records',
    legendIn: 'In Cabinet', legendOut: 'Checked Out', legendOverdue: 'Overdue',
    stateAll: 'All Status', stateOverdue: 'Overdue', stateReturned: 'Returned',
    thRef: 'Page / Line', thAsset: 'Asset ID', thDevice: 'Device / Model', thBorrower: 'Borrower',
    thPurpose: 'Purpose', thCheckoutAt: 'Checkout', thDue: 'Due Date', thCheckinAt: 'Check-in',
    thStatus: 'Status', thOp: 'Action',
    cluesTitle: 'Duty Clues (Read-only)', clueNote: 'Handover Note', clueChat: 'Group Chat',
    modalTitle: 'Device Details', btnClose: 'Close', restoreBtn: 'Show Assistant',
    labelBorrower: 'Borrower (alias)', labelDue: 'Due Date', labelPurpose: 'Purpose',
    labelTeacher: 'Handling Teacher', labelCheckinTeacher: 'Check-in Teacher', labelCheckinAt: 'Check-in Time',
    labelCheckoutAt: 'Checkout Time',
    compMenuHead: 'Companion · Context Menu', menuSkin: '🎨 Skins', menuSize: '📐 Size',
    menuHide: '🙈 Hide', menuCursor: '🖱️ Cursor Skin',
    menuBubble: '💬 Speech Bubble', menuReset: '↺ Reset Skin',
    menuSettings: '⚙️ Settings', pageMenuHead: 'Page Context Menu', pageRefresh: '🔄 Reload Page',
    pageCompact: '▦ Compact layout', pageReducedMotion: '✨ Reduce motion',
    cursorGalleryBtn: '🔍 View All Cursor States', cursorGalleryTitle: 'Cursor Skin · All States',
    cursorGalleryHint: 'All pointer states of the selected skin, shown complete with no cropping.',
    skinPanelTitle: 'Choose a Chibi (9)', sizePanelTitle: 'Companion Size',
    sizeSmall: 'Small', sizeMedium: 'Medium', sizeLarge: 'Large',
    menuFixed: '📌 Pin Position', menuResetPos: '↩ Back to Corner',
    settingsTitle: '⚙ Settings', setTheme: 'Theme', setLang: 'Language',
    setCursor: 'Cursor Skin', setCursorSize: 'Cursor Size', cursorPreview: 'Live Cursor Preview', setCompanion: 'Companion',
    setCharSize: 'Character Size', setExtra: 'More Options', setReset: '↺ Restore Defaults',
    optAnimations: 'Character animations',
    optBubble: 'Speech bubble', optCursor: 'Custom cursor', optMovable: 'Draggable character',
    optCompact: 'Compact layout', optClues: 'Show duty clues', optReducedMotion: 'Reduce motion',
    kpiTotal: 'Total Devices', kpiTotalSub: 'Identify by asset tag',
    kpiOut: 'Checked Out (Unreturned)', kpiOutSub: 'Cannot re-lend before check-in',
    kpiOverdue: 'Past Due', kpiOverdueSub: 'Due date ≠ returned',
    kpiToday: "Today's Transactions",
    aiInputPh: 'e.g. Borrower wants ESP32 DK-06, serial test, returns Monday',
    borrowerPh: 'e.g. Lin Wanqing', purposePh: 'e.g. Serial debugging',
    deviceFilterPh: 'Filter ID / model / borrower', recordQPh: 'Search ID / borrower / purpose / ref',
    todaySub: (a, b) => `Out ${a} · In ${b}`,
    times: (n) => `${n}×`,
    edit: 'Edit', noRecords: 'No matching records', unknown: 'Unknown', notCheckedIn: 'Not checked in',
    unknownDue: 'No due date',
  },
};
let CUR_LANG = 'zh';
let i18nAppliedFor = '';
function t(key) { return (I18N[CUR_LANG] && I18N[CUR_LANG][key]) || I18N.zh[key] || key; }
function tri(zh, hant, en) { return CUR_LANG === 'en' ? en : CUR_LANG === 'hant' ? hant : zh; }
function applyI18n(force) {
  if (!force && i18nAppliedFor === CUR_LANG) return;
  i18nAppliedFor = CUR_LANG;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = t(el.dataset.i18n);
    if (typeof val !== 'string') return;
    // 只替换文本节点，避免清空 <label> 内嵌的 input/select
    const node = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (node) node.textContent = val;
    else if (!el.children.length) el.textContent = val;
    else el.insertBefore(document.createTextNode(val), el.firstChild);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const val = t(el.dataset.i18nPh);
    if (typeof val === 'string') el.placeholder = val;
  });
  document.title = t('appTitle');
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || tri(`请求失败（${res.status}）`, `請求失敗（${res.status}）`, `Request failed (${res.status})`));
  return data;
}

function toast(message, kind = 'info') {
  if (!message) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function dtLocalNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function toDbDateTime(v) { return (v || '').replace('T', ' ').slice(0, 16); }

function stateLabel(s) {
  return { in_stock: t('legendIn'), active: t('legendOut'), overdue: t('stateOverdue'), returned: t('stateReturned') }[s] || s;
}

/* ---------- 数据与渲染 ---------- */
async function loadAll() {
  const asOf = $('as-of-select').value === 'today' ? '' : `?as_of=${$('as-of-select').value}`;
  const [boot, rec] = await Promise.all([api('/api/bootstrap' + asOf), api('/api/records' + asOf)]);
  state.overview = boot.overview;
  state.devices = boot.devices;
  state.records = rec.records;
  state.modelMode = boot.model_mode;
  state.teachers = boot.teachers;
  renderHeader();
  renderKPI();
  renderQuickOptions();
  renderDevices();
  renderRecords();
}

function renderHeader() {
  const o = state.overview;
  $('handover-at').textContent = o.handover_at;
  $('model-mode').textContent = state.modelMode === 'course_model'
    ? t('modelOnline') : t('modelOffline');
  $('model-pill').querySelector('.dot').className = 'dot ' + (state.modelMode === 'course_model' ? 'dot-cyan' : 'dot-amber');
}

function renderKPI() {
  const o = state.overview;
  const set = (id, ring, val, max) => {
    $(id).textContent = val;
    const ratio = max ? Math.min(val / max, 1) : 0;
    $(ring).style.strokeDashoffset = (251.3 * (1 - ratio)).toFixed(1);
  };
  set('kpi-total', 'ring-total', o.total_devices, o.total_devices);
  set('kpi-out', 'ring-out', o.out, o.total_devices);
  set('kpi-overdue', 'ring-overdue', o.overdue, Math.max(o.out, 1));
  set('kpi-today', 'ring-today', o.checkout_today + o.checkin_today, 12);
  $('kpi-today-sub').textContent = t('todaySub')(o.checkout_today, o.checkin_today);
}

function renderQuickOptions() {
  const sel = $('q-asset');
  const keyword = ($('device-filter').value || '').trim().toLowerCase();
  const filtered = state.devices.filter((d) => !keyword ||
    [d.asset_id, d.name, d.model, d.borrower || ''].some((v) => (v || '').toLowerCase().includes(keyword)));
  const prev = sel.value;
  sel.innerHTML = filtered.map((d) => {
    const tag = d.state === 'in_stock' ? t('legendIn') : d.state === 'overdue'
      ? `${t('legendOverdue')} · ${d.borrower}` : `${t('legendOut')} · ${d.borrower}`;
    return `<option value="${d.asset_id}">${d.asset_id} · ${d.name} (${tag})</option>`;
  }).join('');
  if (prev && filtered.some((d) => d.asset_id === prev)) {
    sel.value = prev;
  } else {
    const firstAvailable = filtered.find((d) => d.state === 'in_stock') || filtered[0];
    if (firstAvailable) sel.value = firstAvailable.asset_id;
  }
  updateQuickStatus();

  const teacherOpts = state.teachers.map((t) => `<option value="${t}">${t}</option>`).join('');
  $('q-teacher').innerHTML = teacherOpts;
  $('q-checkin-teacher').innerHTML = teacherOpts;
  if (!$('q-at').value) $('q-at').value = dtLocalNow();
  if (!$('q-checkout-at').value) $('q-checkout-at').value = dtLocalNow();
}

function updateQuickStatus() {
  const d = state.devices.find((x) => x.asset_id === $('q-asset').value);
  const box = $('quick-status');
  box.className = 'quick-status';
  if (!d) { box.textContent = ''; return; }
  if (state.quickAction === 'checkout') {
    if (d.state !== 'in_stock') {
      box.className = 'quick-status err';
      box.textContent = `${d.asset_id} 由 ${d.borrower} 持有且尚未点收，不能再次借出`;
    } else {
      box.className = 'quick-status ok';
      box.textContent = `${d.asset_id} 当前在柜，可办理借出（归位：${d.home_location}）`;
    }
  } else {
    if (d.state === 'in_stock') {
      box.className = 'quick-status err';
      box.textContent = `${d.asset_id} 没有未点收记录，无需点收`;
    } else {
      box.textContent = `${d.asset_id} 在外：${d.borrower} / ${d.ledger_ref} / 约定 ${d.due_date || '未知'}`;
    }
  }
}

function renderDevices() {
  const keyword = ($('device-filter').value || '').trim().toLowerCase();
  const filtered = state.devices.filter((d) => !keyword ||
    [d.asset_id, d.name, d.model, d.home_location, d.borrower || ''].some((v) => (v || '').toLowerCase().includes(keyword)));
  $('device-grid').innerHTML = filtered.map((d) => `
    <button class="device-cell ${d.state}" data-asset="${d.asset_id}">
      <div class="device-id">${d.asset_id}</div>
      <div class="device-name">${escapeHtml(d.name)} · ${escapeHtml(d.model)}</div>
      <div class="device-state">
        <span class="state-${d.state}">● ${d.state === 'in_stock' ? t('legendIn') : d.state === 'overdue' ? t('stateOverdue') : t('legendOut')}</span>
        <span class="mono">${t('times')(d.history_count)}</span>
      </div>
      <div class="device-borrower">${d.borrower ? escapeHtml(d.borrower) + (d.due_date ? ' · ' + d.due_date : ' · ' + t('unknownDue')) : escapeHtml(d.home_location)}</div>
    </button>`).join('');
  $('device-grid').querySelectorAll('.device-cell').forEach((btn) => {
    btn.onclick = () => openDevice(btn.dataset.asset);
  });
}

function filteredRecords() {
  const q = ($('record-q').value || '').trim().toLowerCase();
  const st = $('record-state').value;
  return state.records.filter((r) => {
    if (st && r.state !== st) return false;
    if (!q) return true;
    return [r.ledger_ref, r.asset_id, r.borrower, r.purpose, r.device_name, r.model, r.checkout_teacher]
      .some((v) => (v || '').toLowerCase().includes(q));
  });
}

function renderRecords() {
  const rows = filteredRecords();
  $('records-body').innerHTML = rows.map((r) => `
    <tr class="row-${r.state}">
      <td class="mono">${r.ledger_ref}</td>
      <td class="mono">${r.asset_id}</td>
      <td>${escapeHtml(r.device_name)} / ${escapeHtml(r.model)}</td>
      <td>${escapeHtml(r.borrower)}</td>
      <td>${escapeHtml(r.purpose || '—')}</td>
      <td class="mono">${r.checkout_at} <span style="color:var(--muted)">${escapeHtml(r.checkout_teacher || '')}</span></td>
      <td class="mono">${r.due_date || `<span style="color:var(--muted)">${t('unknown')}</span>`}</td>
      <td class="mono">${r.checkin_at ? r.checkin_at + ' ' + escapeHtml(r.checkin_teacher || '') : `<span style="color:var(--amber)">${t('notCheckedIn')}</span>`}</td>
      <td><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></td>
      <td><button class="btn btn-ghost btn-sm" data-edit="${r.id}">${t('edit')}</button></td>
    </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;color:var(--muted)">${t('noRecords')}</td></tr>`;
  $('records-body').querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => openRecordEdit(Number(btn.dataset.edit));
  });
}

/* ---------- 快捷办理 ---------- */
function switchQuick(action) {
  state.quickAction = action;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.action === action));
  const out = action === 'checkout';
  $('q-borrower-wrap').style.display = out ? '' : 'none';
  $('q-purpose-wrap').style.display = out ? '' : 'none';
  $('q-due').closest('.form-row').style.display = out ? '' : 'none';
  $('q-checkin-teacher-wrap').style.display = out ? 'none' : '';
  $('q-checkout-at-wrap').style.display = out ? '' : 'none';
  $('btn-quick-submit').textContent = out ? t('btnQuickSubmit') : t('btnQuickCheckin');
  updateQuickStatus();
}

$('quick-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const asset_id = $('q-asset').value;
  const teacher = state.quickAction === 'checkout' ? $('q-teacher').value : $('q-checkin-teacher').value;
  const payload = { asset_id, teacher };
  if (state.quickAction === 'checkout') {
    Object.assign(payload, {
      borrower: $('q-borrower').value.trim(),
      purpose: $('q-purpose').value.trim(),
      due_date: $('q-due').value || null,
      at: toDbDateTime($('q-checkout-at').value) || undefined,
    });
  } else {
    payload.at = toDbDateTime($('q-at').value) || undefined;
  }
  try {
    const res = await api(state.quickAction === 'checkout' ? '/api/checkout' : '/api/checkin', {
      method: 'POST', body: JSON.stringify(payload),
    });
    toast(`${state.quickAction === 'checkout' ? tri('借出', '借出', 'Checkout') : tri('点收', '點收', 'Check-in')}${tri('已登记：', '已登記：', ' saved: ')}${res.record.ledger_ref} · ${asset_id}`, 'info');
    $('q-borrower').value = ''; $('q-purpose').value = ''; $('q-due').value = '';
    await loadAll();
  } catch (err) {
    toast(err.message, 'err');
  }
});

/* ---------- AI 整理与核对 ---------- */
const SAMPLES = [
  '黄博远想借 ESP32，DK-06，串口联调，下周一送回',
  '韦可欣把 DK-08 放在值班台上了，请老师点收',
  '周老师，下午排迎宾动作，能把 Yanshee 那台 RB-03 带走吗？下周五拿回来',
  '上次那块 ESP32 借我一下',
];

$('btn-sample').onclick = () => {
  $('ai-input').value = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
  $('ai-input').focus();
};

$('btn-parse').onclick = async () => {
  const text = $('ai-input').value.trim();
  if (!text) return toast(tri('请先输入需要整理的话', '請先輸入需要整理的話', 'Please paste a message first'), 'warn');
  const btn = $('btn-parse');
  btn.disabled = true; btn.textContent = '整理中…';
  document.body.classList.add('is-busy');
  try {
    const res = await api('/api/parse', { method: 'POST', body: JSON.stringify({ text }) });
    state.draft = res;
    renderDraft();
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false; btn.textContent = '整理草稿';
    document.body.classList.remove('is-busy');
  }
};

function renderDraft() {
  const r = state.draft;
  const box = $('ai-result');
  box.classList.remove('hidden');
  const badge = r.status === 'ok'
    ? '<span class="badge badge-ok">依据充分 · 待老师核对</span>'
    : r.status === 'needs_review'
      ? '<span class="badge badge-warn">需核对补充 · 未改账</span>'
      : '<span class="badge badge-err">整理失败 · 未改账</span>';
  const source = r.source === 'course_model' ? '课程大模型' : '离线替身';
  const intentName = { checkout: '借出', checkin: '点收归还', query: '查询', unknown: '未识别' }[r.intent] || r.intent;
  const evidence = r.evidence.length
    ? `<div class="evidence-box"><b>原文依据：</b>${r.evidence.map(escapeHtml).join(' ｜ ')}</div>` : '';
  const issues = r.issues.length
    ? `<ul class="issue-list">${r.issues.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : '';
  const candidates = r.candidates.length
    ? `<div class="candidate-list">候选编号：${r.candidates.map((c) => `<button class="candidate-btn" data-cand="${c}">${c}</button>`).join('')}</div>` : '';

  let form = '';
  if (r.status !== 'failed' && (r.intent === 'checkout' || r.intent === 'checkin')) {
    const d = r.draft;
    const options = state.devices.map((x) => `<option value="${x.asset_id}" ${x.asset_id === d.asset_id ? 'selected' : ''}>${x.asset_id} · ${x.name} (${x.state === 'in_stock' ? '在柜' : '在外'})</option>`).join('');
    form = `
      <div class="draft-grid">
        <label>办理意图<select id="d-intent">
          <option value="checkout" ${r.intent === 'checkout' ? 'selected' : ''}>借出</option>
          <option value="checkin" ${r.intent === 'checkin' ? 'selected' : ''}>点收归还</option>
        </select></label>
        <label>资产编号（按实物贴纸）<select id="d-asset"><option value="">请选择</option>${options}</select></label>
        <label>借用人（化名）<input id="d-borrower" value="${escapeHtml(d.borrower || '')}" /></label>
        <label>用途<input id="d-purpose" value="${escapeHtml(d.purpose || '')}" /></label>
        <label>约定归还日<input id="d-due" type="date" value="${escapeHtml(d.due_date || '')}" /></label>
        <label>经手老师<select id="d-teacher"><option value="">请选择</option>${state.teachers.map((t) => `<option value="${t}" ${t === d.teacher ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <div class="result-actions">
        <button class="btn btn-primary" id="d-confirm">核对无误，确认办理</button>
        <button class="btn btn-ghost" id="d-clear">清空草稿</button>
      </div>`;
  }
  box.innerHTML = `
    <div class="result-head">${badge}
      <span class="badge badge-ok">${source}</span>
      <span class="result-note">识别意图：<b>${intentName}</b> · ${escapeHtml(r.message)}</span>
    </div>
    ${evidence}${candidates}${issues}${form}`;

  box.querySelectorAll('[data-cand]').forEach((btn) => {
    btn.onclick = () => { if ($('d-asset')) $('d-asset').value = btn.dataset.cand; };
  });
  if ($('d-clear')) $('d-clear').onclick = () => box.classList.add('hidden');
  if ($('d-confirm')) $('d-confirm').onclick = confirmDraft;
}

async function confirmDraft() {
  const intent = $('d-intent').value;
  const asset_id = $('d-asset').value;
  const teacher = $('d-teacher').value;
  if (!asset_id) return toast(tri('请先确认资产编号（按实物贴纸）', '請先確認資產編號（按實物貼紙）', 'Please confirm the asset ID first'), 'warn');
  if (!teacher) return toast(tri('请填写经手老师', '請填寫經手老師', 'Please select the handling teacher'), 'warn');
  const payload = { asset_id, teacher };
  if (intent === 'checkout') {
    payload.borrower = $('d-borrower').value.trim();
    payload.purpose = $('d-purpose').value.trim();
    payload.due_date = $('d-due').value || null;
    if (!payload.borrower) return toast(tri('请填写借用人（化名）', '請填寫借用人（化名）', 'Please enter the borrower alias'), 'warn');
  }
  try {
    const res = await api(intent === 'checkout' ? '/api/checkout' : '/api/checkin', {
      method: 'POST', body: JSON.stringify(payload),
    });
    toast(`${intent === 'checkout' ? tri('借出', '借出', 'Checkout') : tri('点收', '點收', 'Check-in')}${tri('已签认：', '已簽認：', ' confirmed: ')}${res.record.ledger_ref} · ${asset_id}`);
    $('ai-result').classList.add('hidden');
    $('ai-input').value = '';
    await loadAll();
  } catch (err) {
    toast(err.message, 'err');
  }
}

/* ---------- 弹窗：设备详情与更正 ---------- */
function openModal(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  $('modal').classList.remove('hidden');
}
$('modal-close').onclick = () => $('modal').classList.add('hidden');
$('modal').onclick = (e) => { if (e.target === $('modal')) $('modal').classList.add('hidden'); };

async function openDevice(asset_id) {
  const d = state.devices.find((x) => x.asset_id === asset_id);
  if (!d) return;
  const history = state.records.filter((r) => r.asset_id === asset_id);
  const rows = history.map((r) => `
    <tr>
      <td class="mono">${r.ledger_ref}</td><td>${escapeHtml(r.borrower)}</td>
      <td>${escapeHtml(r.purpose || '—')}</td><td class="mono">${r.checkout_at}</td>
      <td class="mono">${r.due_date || '未知'}</td>
      <td class="mono">${r.checkin_at || '未点收'}</td>
      <td><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></td>
      <td><button class="btn btn-ghost btn-sm" data-edit="${r.id}">更正</button></td>
    </tr>`).join('');
  openModal(`${asset_id} · ${d.name}（${d.model}）`, `
    <div class="kv-grid">
      <div class="kv"><span>资产编号 / 归位位置</span><b>${asset_id} · ${escapeHtml(d.home_location)}</b></div>
      <div class="kv"><span>当前状态</span><b>${stateLabel(d.state)}${d.borrower ? ' · ' + escapeHtml(d.borrower) : ''}</b></div>
      <div class="kv"><span>借出签认 / 约定归还</span><b>${d.checkout_at || '—'} / ${d.due_date || '未知'}</b></div>
      <div class="kv"><span>累计登记</span><b>${d.history_count} 笔</b></div>
    </div>
    <div class="table-wrap" style="padding:0">
      <table class="ledger-table" style="min-width:640px">
        <thead><tr><th>页码行号</th><th>借用人</th><th>用途</th><th>借出签认</th><th>约定归还</th><th>点收签认</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`);
  $('modal-body').querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => openRecordEdit(Number(btn.dataset.edit));
  });
}

function openRecordEdit(id) {
  const r = state.records.find((x) => x.id === id);
  if (!r) return;
  openModal(`核对更正 · ${r.ledger_ref}（${r.asset_id}）`, `
    <div class="kv-grid">
      <div class="kv"><span>设备</span><b>${r.asset_id} · ${escapeHtml(r.device_name)}</b></div>
      <div class="kv"><span>当前状态</span><b><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></b></div>
    </div>
    <div class="edit-form">
      <label>借用人（化名）<input id="e-borrower" value="${escapeHtml(r.borrower)}" /></label>
      <label>用途<input id="e-purpose" value="${escapeHtml(r.purpose)}" /></label>
      <label>约定归还日<input id="e-due" type="date" value="${escapeHtml(r.due_date || '')}" /></label>
      <label>借出签认时间<input id="e-checkout-at" value="${escapeHtml(r.checkout_at)}" /></label>
      <label>点收签认时间（留空=未点收）<input id="e-checkin-at" value="${escapeHtml(r.checkin_at || '')}" placeholder="YYYY-MM-DD HH:MM" /></label>
      <label>点收老师<input id="e-checkin-teacher" value="${escapeHtml(r.checkin_teacher || '')}" /></label>
    </div>
    <div style="margin-top:14px;display:flex;gap:8px">
      <button class="btn btn-primary" id="e-save">保存更正（留痕）</button>
      <button class="btn btn-ghost" id="e-cancel">取消</button>
    </div>`);
  $('e-cancel').onclick = () => $('modal').classList.add('hidden');
  $('e-save').onclick = async () => {
    const changes = {
      borrower: $('e-borrower').value.trim(),
      purpose: $('e-purpose').value.trim(),
      due_date: $('e-due').value || null,
      checkout_at: $('e-checkout-at').value.trim(),
      checkin_at: $('e-checkin-at').value.trim() || null,
      checkin_teacher: $('e-checkin-teacher').value.trim(),
    };
    try {
      await api(`/api/records/${id}`, { method: 'PATCH', body: JSON.stringify({ changes }) });
      toast(tri('更正已保存并写入审计日志', '更正已儲存並寫入審計日誌', 'Correction saved to audit log'));
      $('modal').classList.add('hidden');
      await loadAll();
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

/* ---------- 系统设置 + 右上角 Q 版角色组件（无眼睛跟随，事件委托 + 原位同步） ---------- */
const SETTINGS_KEY = 'duty_settings_v3';
const SETTINGS_DEFAULT = {
  theme: 'tech', lang: 'zh',
  cursorPack: 'dafeiyu', cursorEnabled: true, cursorSize: 64,
  charSkin: 'deepseek', charSize: 'medium', hidden: false,
  animations: true, bubble: true, movable: false,
  charX: null, charY: null,
  compact: false, showClues: true, reducedMotion: false,
};
const THEMES = [
  { id: 'tech', name: '科技风格', hant: '科技風格', en: 'Tech', swatch: 'linear-gradient(135deg,#061d33,#24e6ff)', fg: '#24e6ff' },
  { id: 'business', name: '商务风格', hant: '商務風格', en: 'Business', swatch: 'linear-gradient(135deg,#f1f4f8,#1d3a63)', fg: '#1d3a63' },
  { id: 'cartoon', name: '卡通风格', hant: '卡通風格', en: 'Cartoon', swatch: 'linear-gradient(135deg,#ffe8c8,#ff9a62)', fg: '#e86b3c' },
  { id: 'healing', name: '治愈风格', hant: '療癒風格', en: 'Healing', swatch: 'linear-gradient(135deg,#e3f1e8,#6bbf90)', fg: '#4a9d72' },
  { id: 'minimal', name: '简洁风格', hant: '簡潔風格', en: 'Minimal', swatch: 'linear-gradient(135deg,#ffffff,#d8d8dc)', fg: '#22242a' },
  { id: 'night', name: '夜间风格', hant: '夜間風格', en: 'Night', swatch: 'linear-gradient(135deg,#151326,#b69cff)', fg: '#b69cff' },
];
const SIZE_PX = { small: 108, medium: 144, large: 196 };
const CUR_SIZES = [48, 64, 80];
const CUR_STATE_LABELS = {
  zh: ['正常选择', '后台运行', '帮助选择', '忙', '精确选择', '文本选择', '手写',
    '不可用', '垂直调整大小', '水平调整大小', '沿对角线调整大小1', '沿对角线调整大小2',
    '移动', '候选', '链接选择', '位置选择', '个人选择'],
  hant: ['正常選擇', '後台運行', '幫助選擇', '忙', '精確選擇', '文字選擇', '手寫',
    '不可用', '垂直調整大小', '水平調整大小', '沿對角線調整大小1', '沿對角線調整大小2',
    '移動', '候選', '連結選擇', '位置選擇', '個人選擇'],
  en: ['Normal', 'Background', 'Help', 'Busy', 'Precision', 'Text', 'Handwriting',
    'Unavailable', 'Vertical resize', 'Horizontal resize', 'Diagonal resize 1', 'Diagonal resize 2',
    'Move', 'Alternate', 'Link select', 'Position', 'Person select'],
};
const CUR_CACHE = new Map();
let S = { ...SETTINGS_DEFAULT };
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  if (saved && typeof saved === 'object') {
    S = { ...SETTINGS_DEFAULT, ...saved };
    // 只保留合法值，避免旧偏好导致异常
    if (!THEMES.some((x) => x.id === S.theme)) S.theme = 'tech';
    if (!['zh', 'zh-Hant', 'en'].includes(S.lang)) S.lang = 'zh';
    if (!SIZE_PX[S.charSize]) S.charSize = 'medium';
    if (!CUR_SIZES.includes(Number(S.cursorSize))) S.cursorSize = 64;
    if (!Number.isFinite(S.charX) || !Number.isFinite(S.charY)) { S.charX = null; S.charY = null; }
    delete S.eyeFollow;
  }
} catch (e) { S = { ...SETTINGS_DEFAULT }; }
let SKINS = [], CURSOR_PACKS = [], CURSOR_STATES = [];
let lastMenuPos = { x: 0, y: 0 };
let lastCursorKey = '';
const COMP_TOGGLES = [
  ['animations', 'optAnimations'], ['bubble', 'optBubble'],
  ['cursorEnabled', 'optCursor'], ['movable', 'optMovable'],
];
const EXTRA_TOGGLES = [
  ['compact', 'optCompact'], ['showClues', 'optClues'], ['reducedMotion', 'optReducedMotion'],
];
const BUBBLE_LINES = {
  zh: [
    '按资产编号核对贴纸哦～',
    '群里说已还，也要老师点收才算归还！',
    '同型号有好几台，不能只凭"上次那块"判断呢。',
    '约定日到了也别急，先点收再销账～',
    '登记簿可以查以前借给谁、什么时候还的。',
    '右键我可以换皮肤、调大小或切换固定/移动哦～',
  ],
  hant: [
    '按資產編號核對貼紙哦～',
    '群裡說已還，也要老師點收才算歸還！',
    '同型號有好幾台，不能只憑「上次那塊」判斷呢。',
    '約定日到了也別急，先點收再銷賬～',
    '登記簿可以查以前借給誰、什麼時候還的。',
    '右鍵我可以換皮膚、調大小或切換固定／移動哦～',
  ],
  en: [
    'Check the asset tag before logging~',
    'A chat "returned" still needs teacher check-in!',
    'Several units share a model — never guess by memory.',
    'Past due? Check in first, then close the record.',
    'The ledger keeps past borrowers and return times.',
    'Right-click me to change skin, size, or pin/move.',
  ],
};

function saveS() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) { /* 无痕模式忽略 */ }
}

function applyCharPos() {
  const el = $('whale');
  if (!el) return;
  if (Number.isFinite(S.charX) && Number.isFinite(S.charY)) {
    el.style.left = S.charX + 'px';
    el.style.top = S.charY + 'px';
    el.style.right = 'auto';
  } else {
    el.style.left = ''; el.style.top = ''; el.style.right = '';
  }
}

function applySettings(opts = {}) {
  CUR_LANG = S.lang === 'en' ? 'en' : S.lang === 'zh-Hant' ? 'hant' : 'zh';
  document.body.dataset.theme = S.theme;
  document.body.classList.toggle('compact', !!S.compact);
  document.body.classList.toggle('no-anim', !S.animations || !!S.reducedMotion);
  document.body.classList.toggle('cursor-skin', !!S.cursorEnabled);
  document.body.classList.toggle('bubble-off', !S.bubble);
  const clues = document.querySelector('.clues-panel');
  if (clues) clues.classList.toggle('hidden', !S.showClues);
  document.documentElement.style.setProperty('--whale-width', (SIZE_PX[S.charSize] || SIZE_PX.medium) + 'px');
  $('whale').classList.toggle('movable', !!S.movable);
  $('whale').classList.toggle('hidden', !!S.hidden);
  $('whale-restore').classList.toggle('hidden', !S.hidden);
  applyCharPos();
  applyI18n();
  syncMenu();
  syncPageMenu();
  syncSettingsUI();
  if (opts.cursor !== false) applyCursorIfNeeded();
}

/* ---------- 鼠标皮肤：仅当皮肤/尺寸/开关变化时重建，避免每次点击卡顿 ---------- */
function loadCursorImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
// CSS 中实际引用的 13 个指针状态（其余状态无样式规则，生成只会浪费性能）
const USED_CURSOR_STATES = ['default', 'pointer', 'text', 'not-allowed', 'grabbing', 'alias',
  'move', 'progress', 'help', 'crosshair', 'grab', 'cell', 'wait'];
async function buildCursorUrls(pack, size) {
  const key = pack.id + ':' + size;
  if (CUR_CACHE.has(key)) return CUR_CACHE.get(key);
  const urls = {};
  await Promise.all(USED_CURSOR_STATES.map(async (st) => {
    try {
      const img = await loadCursorImage(`${pack.dir}/${st}.png`);
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // 等比 contain 居中，保证任意纵横比素材都完整不裁切
      const scale = Math.min(size / img.width, size / img.height);
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      urls[st] = canvas.toDataURL('image/png');
    } catch (e) { /* 单状态失败保留默认 */ }
  }));
  CUR_CACHE.set(key, urls);
  return urls;
}
function writeCursorVars(urls, size) {
  const root = document.documentElement.style;
  root.setProperty('--cur-hot', `${Math.round(size * 0.06)} ${Math.round(size * 0.06)}`);
  Object.entries(urls).forEach(([st, url]) => root.setProperty('--cur-' + st, `url("${url}")`));
}
async function applyCursorIfNeeded() {
  if (!CURSOR_PACKS.length || !CURSOR_STATES.length) return;
  const size = CUR_SIZES.includes(Number(S.cursorSize)) ? Number(S.cursorSize) : 64;
  const key = `${S.cursorPack}:${size}:${!!S.cursorEnabled}`;
  if (key === lastCursorKey) return;
  lastCursorKey = key;
  if (!S.cursorEnabled) return;
  const pack = CURSOR_PACKS.find((p) => p.id === S.cursorPack) || CURSOR_PACKS[0];
  try {
    const urls = await buildCursorUrls(pack, size);
    // 防止异步期间用户又切换了皮肤
    if (lastCursorKey !== key) return;
    writeCursorVars(urls, size);
    updateCursorPreview();
  } catch (e) { /* 保留上一套可用光标 */ }
}
function updateCursorPreview() {
  const box = $('cursor-preview');
  const label = $('cursor-preview-label');
  if (!box || !label) return;
  const pack = CURSOR_PACKS.find((p) => p.id === S.cursorPack);
  label.textContent = `${pack ? pack.name : '大肥鱼'} · ${S.cursorSize}px`;
  box.style.cursor = S.cursorEnabled ? 'var(--cur-pointer, pointer)' : 'pointer';
  // 仅当全部状态弹窗处于打开状态时才同步刷新，避免每次设置变化重建 17 张图片 DOM
  if (!$('cursor-gallery-modal').classList.contains('hidden')) renderCursorGallery();
}

/* ---------- 当前鼠标皮肤的全部光标状态预览（按需渲染 + 缓存） ---------- */
let galleryBuiltKey = '';
function renderCursorGallery(force) {
  const grid = $('cursor-gallery-grid');
  const hint = $('cursor-gallery-hint');
  if (!grid || !CURSOR_PACKS.length || !CURSOR_STATES.length) return;
  const pack = CURSOR_PACKS.find((p) => p.id === S.cursorPack) || CURSOR_PACKS[0];
  const key = `${pack.id}:${CUR_LANG}`;
  if (hint) hint.textContent = `${pack.name} · ${S.cursorSize}px · ${t('cursorGalleryHint')}`;
  if (!force && key === galleryBuiltKey) return;
  galleryBuiltKey = key;
  const labels = CUR_STATE_LABELS[CUR_LANG] || CUR_STATE_LABELS.zh;
  grid.innerHTML = CURSOR_STATES.map((st, i) => `
    <div class="cursor-gallery-item">
      <img src="${pack.dir}/${st}.png" alt="${escapeHtml(labels[i] || st)}" loading="lazy" />
      <span>${escapeHtml(labels[i] || st)}</span>
      <small>${escapeHtml(st)}</small>
    </div>`).join('');
}
function openCursorGallery() {
  renderCursorGallery();
  $('cursor-gallery-modal').classList.remove('hidden');
}

/* ---------- 界面右键菜单同步 ---------- */
function syncPageMenu() {
  const menu = $('page-menu');
  if (!menu) return;
  menu.querySelectorAll('[data-page-toggle]').forEach((el) => {
    const on = !!S[el.dataset.pageToggle];
    el.classList.toggle('off', !on);
    const check = el.querySelector('.check');
    if (check) check.textContent = on ? '✓' : '—';
  });
  const refresh = $('page-menu-refresh');
  if (refresh) refresh.querySelector('span').textContent = t('pageRefresh');
}

/* ---------- 角色皮肤（完整原画，无叠加眼睛层） ---------- */
function setSkin(id) {
  const cfg = SKINS.find((s) => s.id === id) || SKINS[0];
  if (!cfg) return;
  $('whale-art').src = cfg.file;
  $('whale-art').alt = cfg.name;
  $('whale-name').textContent = cfg.name;
  $('whale-stage').style.aspectRatio = `${cfg.width} / ${cfg.height}`;
  S.charSkin = cfg.id;
  saveS();
  document.querySelectorAll('.skin-option').forEach((el) => el.classList.toggle('active', el.dataset.skin === cfg.id));
}
function renderSkinList() {
  $('skin-list').innerHTML = SKINS.map((s) => `
    <button type="button" class="skin-option" data-skin="${s.id}" title="${escapeHtml(s.name)}">
      <img src="${s.file}" alt="${escapeHtml(s.name)}" loading="lazy" />
      <div>${escapeHtml(s.name)}</div>
    </button>`).join('');
  $('skin-list').querySelectorAll('.skin-option').forEach((el) => {
    el.onclick = () => { setSkin(el.dataset.skin); hideMenu(); };
  });
}
function renderSizeOptions() {
  const labels = { small: t('sizeSmall'), medium: t('sizeMedium'), large: t('sizeLarge') };
  $('size-options').innerHTML = Object.entries(labels).map(([k, v]) =>
    `<button type="button" class="size-opt ${S.charSize === k ? 'active' : ''}" data-size="${k}">${v}</button>`).join('');
  $('size-options').querySelectorAll('.size-opt').forEach((el) => {
    el.onclick = () => {
      S.charSize = el.dataset.size; saveS(); applySettings();
      renderSizeOptions(); hideMenu();
    };
  });
}

/* ---------- 右键菜单同步 ---------- */
const MENU_TO_SETTING = { cursor: 'cursorEnabled', bubble: 'bubble', fixed: 'movable' };
function syncMenu() {
  document.querySelectorAll('#comp-menu [data-toggle]').forEach((el) => {
    const key = el.dataset.toggle;
    const on = key === 'fixed' ? !S.movable : !!S[MENU_TO_SETTING[key] || key];
    el.classList.toggle('off', !on);
    const check = el.querySelector('.check');
    if (check) check.textContent = on ? '✓' : '—';
  });
  $('menu-size-val').textContent = t('size' + S.charSize.charAt(0).toUpperCase() + S.charSize.slice(1));
}
function positionMenu(x, y) {
  const m = $('comp-menu');
  const h = m.offsetHeight || 340;
  m.style.left = Math.max(6, Math.min(x, window.innerWidth - 222)) + 'px';
  m.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 8)) + 'px';
}
function showMenu(x, y) {
  lastMenuPos = { x, y };
  $('comp-menu').classList.remove('hidden');
  $('skin-panel').classList.add('hidden');
  $('size-panel').classList.add('hidden');
  syncMenu();
  positionMenu(x, y);
}
function hideMenu() {
  $('comp-menu').classList.add('hidden');
  $('skin-panel').classList.add('hidden');
  $('size-panel').classList.add('hidden');
}
function setHidden(v) { S.hidden = !!v; saveS(); applySettings(); hideMenu(); }

/* ---------- 设置面板：只构建一次 DOM，点击只同步状态（不重建节点） ---------- */
function themeLabel(th) { return CUR_LANG === 'en' ? th.en : CUR_LANG === 'hant' ? th.hant : th.name; }
function buildSettingsUI() {
  $('theme-grid').innerHTML = THEMES.map((th) => `
    <button type="button" class="theme-opt" data-setting="theme" data-value="${th.id}">
      <span class="theme-swatch" style="background:${th.swatch};color:${th.fg}">A</span>
      <span class="theme-name">${themeLabel(th)}</span>
    </button>`).join('');
  $('lang-row').innerHTML = [['zh', '简体中文'], ['zh-Hant', '繁體中文'], ['en', 'English']].map(([k, label]) =>
    `<button type="button" class="choice-opt" data-setting="lang" data-value="${k}">${label}</button>`).join('');
  $('cursor-pack-grid').innerHTML = CURSOR_PACKS.map((p) => `
    <button type="button" class="cursor-opt" data-setting="cursorPack" data-value="${p.id}" title="${escapeHtml(p.name)}">
      <img src="${p.dir}/default.png" alt="${escapeHtml(p.name)}" loading="lazy" />
      <div>${escapeHtml(p.name)}</div>
    </button>`).join('');
  $('cursor-size-row').innerHTML = CUR_SIZES.map((v) => {
    const label = v === 48 ? t('sizeSmall') : v === 64 ? t('sizeMedium') : t('sizeLarge');
    return `<button type="button" class="choice-opt" data-setting="cursorSize" data-value="${v}">${label} ${v}px</button>`;
  }).join('');
  $('char-size-row').innerHTML = ['small', 'medium', 'large'].map((k) => {
    const label = k === 'small' ? t('sizeSmall') : k === 'medium' ? t('sizeMedium') : t('sizeLarge');
    return `<button type="button" class="choice-opt" data-setting="charSize" data-value="${k}">${label}</button>`;
  }).join('');
  const renderToggles = (container, items) => {
    container.innerHTML = items.map(([key, labelKey]) =>
      `<button type="button" class="toggle-opt" data-setting="toggle" data-key="${key}">
        <span data-i18n="${labelKey}">${t(labelKey)}</span><span class="switch">—</span>
      </button>`).join('');
  };
  renderToggles($('companion-toggles'), COMP_TOGGLES);
  renderToggles($('extra-toggles'), EXTRA_TOGGLES);
  uiCache.clear();
  syncSettingsUI();
}
let settingsI18nLang = '';
const uiCache = new Map();
function qsa(selector) {
  let list = uiCache.get(selector);
  if (!list || !list.length || !document.contains(list[0])) {
    list = Array.from(document.querySelectorAll(selector));
    uiCache.set(selector, list);
  }
  return list;
}
function syncSettingsUI() {
  const mark = (selector, attr, val) => {
    qsa(selector).forEach((el) => el.classList.toggle('active', el.dataset[attr] === String(val)));
  };
  mark('#theme-grid [data-setting="theme"]', 'value', S.theme);
  mark('#lang-row [data-setting="lang"]', 'value', S.lang);
  mark('#cursor-pack-grid [data-setting="cursorPack"]', 'value', S.cursorPack);
  mark('#cursor-size-row [data-setting="cursorSize"]', 'value', Number(S.cursorSize));
  mark('#char-size-row [data-setting="charSize"]', 'value', S.charSize);
  qsa('#settings-modal [data-setting="toggle"]').forEach((el) => {
    const on = !!S[el.dataset.key];
    el.classList.toggle('on', on);
    const sw = el.querySelector('.switch');
    if (sw) sw.textContent = on ? '✓' : '—';
  });
  qsa('#theme-grid .theme-name').forEach((el) => {
    const th = THEMES.find((x) => x.id === el.closest('[data-theme]')?.dataset.value);
    if (th) el.textContent = themeLabel(th);
  });
  if (settingsI18nLang !== CUR_LANG) {
    settingsI18nLang = CUR_LANG;
    qsa('#settings-modal [data-i18n]').forEach((el) => {
      const txt = t(el.dataset.i18n);
      if (typeof txt === 'string' && !el.children.length) el.textContent = txt;
    });
  }
  updateCursorPreview();
}
function showBubble(text, duration = 3600) {
  if (!S.bubble) return;
  const whale = $('whale');
  $('whale-bubble').textContent = text || (BUBBLE_LINES[CUR_LANG] || BUBBLE_LINES.zh)[Math.floor(Math.random() * BUBBLE_LINES.zh.length)];
  whale.classList.add('bubble-on');
  clearTimeout(whale._bubbleTimer);
  whale._bubbleTimer = setTimeout(() => whale.classList.remove('bubble-on'), duration);
}
function handleSettingClick(e) {
  const opt = e.target.closest('[data-setting]');
  if (!opt) return;
  try {
    const kind = opt.dataset.setting;
    if (kind === 'toggle') {
      const key = opt.dataset.key;
      S[key] = !S[key];
      saveS(); applySettings();
      if (key === 'bubble' && S.bubble) showBubble(tri('气泡提示已开启，点我试试～', '氣泡提示已開啟，點我試試～', 'Speech bubble is on — click me!'), 2800);
      if (key === 'cursorEnabled') toast(S.cursorEnabled ? tri('已启用鼠标皮肤', '已啟用滑鼠皮膚', 'Cursor skin enabled') : tri('已关闭鼠标皮肤，恢复系统指针', '已關閉滑鼠皮膚，恢復系統游標', 'Cursor skin off, using system cursor'));
    } else if (kind === 'cursorPack') {
      S.cursorPack = opt.dataset.value;
      saveS(); applySettings();
      const p = CURSOR_PACKS.find((x) => x.id === S.cursorPack);
      toast(`${tri('鼠标皮肤已切换：', '滑鼠皮膚已切換：', 'Cursor skin switched: ')}${p ? p.name : S.cursorPack}`);
    } else {
      S[kind] = kind === 'cursorSize' ? Number(opt.dataset.value) : opt.dataset.value;
      saveS(); applySettings();
      if (kind === 'charSize') renderSizeOptions();
    }
  } catch (err) {
    toast(tri('设置失败：', '設定失敗：', 'Setting failed: ') + err.message, 'err');
  }
}
function initSettings() {
  $('settings-btn').onclick = () => $('settings-modal').classList.remove('hidden');
  $('settings-close').onclick = () => $('settings-modal').classList.add('hidden');
  $('settings-modal').addEventListener('click', (e) => {
    if (e.target === $('settings-modal')) { $('settings-modal').classList.add('hidden'); return; }
    if (e.target.closest('#cursor-gallery-btn')) { openCursorGallery(); return; }
    handleSettingClick(e);
  });
  $('cursor-gallery-close').onclick = () => $('cursor-gallery-modal').classList.add('hidden');
  $('cursor-gallery-modal').addEventListener('click', (e) => {
    if (e.target === $('cursor-gallery-modal')) $('cursor-gallery-modal').classList.add('hidden');
  });
  $('settings-reset').onclick = () => {
    try {
      S = { ...SETTINGS_DEFAULT };
      saveS(); applySettings(); setSkin('deepseek'); renderSizeOptions();
      toast(tri('已恢复默认设置', '已恢復預設設定', 'Settings restored to defaults'));
    } catch (err) { toast(tri('恢复默认失败：', '恢復預設失敗：', 'Restore failed: ') + err.message, 'err'); }
  };
}

/* ---------- 角色交互：右键菜单 / 拖动固定 / 点击气泡 ---------- */
function initCompanion() {
  const menu = $('comp-menu');
  $('whale').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showMenu(e.clientX, e.clientY);
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target) && !e.target.closest('#whale')) hideMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideMenu();
      $('page-menu').classList.add('hidden');
      $('settings-modal').classList.add('hidden');
      $('cursor-gallery-modal').classList.add('hidden');
    }
    if (e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); setHidden(!S.hidden); }
  });

  $('menu-skins-toggle').onclick = () => {
    const panel = $('skin-panel');
    const show = panel.classList.contains('hidden');
    $('size-panel').classList.add('hidden');
    panel.classList.toggle('hidden', !show);
    positionMenu(lastMenuPos.x, lastMenuPos.y);
  };
  $('menu-size-toggle').onclick = () => {
    const panel = $('size-panel');
    const show = panel.classList.contains('hidden');
    $('skin-panel').classList.add('hidden');
    renderSizeOptions();
    panel.classList.toggle('hidden', !show);
    positionMenu(lastMenuPos.x, lastMenuPos.y);
  };
  $('menu-reset-pos').onclick = () => {
    S.charX = null; S.charY = null; saveS(); applyCharPos(); hideMenu();
    toast(tri('已回到右上角', '已回到右上角', 'Back to the corner'));
  };
  $('menu-hide').onclick = () => setHidden(true);
  $('menu-reset').onclick = () => { setSkin('deepseek'); hideMenu(); toast(tri('已恢复默认皮肤：DeepSeek / 大肥鱼', '已恢復預設皮膚：DeepSeek / 大肥魚', 'Default skin restored: DeepSeek')); };
  $('menu-open-settings').onclick = () => { hideMenu(); $('settings-modal').classList.remove('hidden'); };
  $('whale-restore').onclick = () => setHidden(false);
  menu.querySelectorAll('[data-toggle]').forEach((el) => {
    el.onclick = () => {
      const key = el.dataset.toggle;
      try {
        if (key === 'fixed') S.movable = !S.movable;
        else {
          const settingKey = MENU_TO_SETTING[key] || key;
          S[settingKey] = !S[settingKey];
          if (settingKey === 'bubble' && S.bubble) showBubble('气泡提示已开启，点我试试～', 2800);
          if (settingKey === 'cursorEnabled') toast(S.cursorEnabled ? '已启用鼠标皮肤' : '已关闭鼠标皮肤，恢复系统指针');
        }
        saveS(); applySettings();
      } catch (err) { toast(tri('操作失败：', '操作失敗：', 'Action failed: ') + err.message, 'err'); }
    };
  });

  // 拖动（仅「可移动」模式下生效）
  let drag = null;
  $('whale').addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !S.movable) return;
    const r = $('whale').getBoundingClientRect();
    drag = { sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, moved: false };
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    const x = Math.max(0, Math.min(drag.x + dx, window.innerWidth - $('whale').offsetWidth));
    const y = Math.max(0, Math.min(drag.y + dy, window.innerHeight - 60));
    $('whale').style.left = x + 'px';
    $('whale').style.top = y + 'px';
    $('whale').style.right = 'auto';
    S.charX = Math.round(x); S.charY = Math.round(y);
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    $('whale')._suppressClick = drag.moved;
    if (drag.moved) saveS();
    drag = null;
  });

  $('whale').addEventListener('click', () => {
    if ($('whale')._suppressClick) { $('whale')._suppressClick = false; return; }
    if (S.animations && !S.reducedMotion) {
      $('whale').classList.remove('pop');
      void $('whale').offsetWidth;
      $('whale').classList.add('pop');
      setTimeout(() => $('whale').classList.remove('pop'), 600);
    }
    showBubble();
  });

  // 首次进入显示一次欢迎气泡，让气泡功能可见
  setTimeout(() => { if (!S.hidden) showBubble(); }, 1200);

  Promise.all([
    fetch('/static/assets/chars/config.json').then((r) => r.json()),
    fetch('/static/assets/cursors/packs.json').then((r) => r.json()),
  ]).then(([chars, cursors]) => {
    SKINS = chars;
    CURSOR_PACKS = cursors.packs;
    CURSOR_STATES = cursors.states;
    renderSkinList();
    setSkin(S.charSkin);
    buildSettingsUI();
    applySettings();
    renderSizeOptions();
  }).catch(() => { buildSettingsUI(); applySettings(); });
}

/* ---------- 界面右键菜单（全局，独立于角色菜单） ---------- */
function initPageMenu() {
  const menu = $('page-menu');
  const hide = () => menu.classList.add('hidden');
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('#whale, #comp-menu, #page-menu')) return;
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    hideMenu();
    syncPageMenu();
    menu.classList.remove('hidden');
    const h = menu.offsetHeight || 230;
    menu.style.left = Math.max(6, Math.min(e.clientX, window.innerWidth - 222)) + 'px';
    menu.style.top = Math.max(6, Math.min(e.clientY, window.innerHeight - h - 8)) + 'px';
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) hide();
  });
  menu.querySelectorAll('[data-page-toggle]').forEach((el) => {
    el.onclick = () => {
      const key = el.dataset.pageToggle;
      S[key] = !S[key];
      saveS(); applySettings(); hide();
      if (key === 'cursorEnabled') toast(S.cursorEnabled ? tri('已启用鼠标皮肤', '已啟用滑鼠皮膚', 'Cursor skin enabled') : tri('已关闭鼠标皮肤，恢复系统指针', '已關閉滑鼠皮膚，恢復系統游標', 'Cursor skin off, using system cursor'));
      if (key === 'bubble' && S.bubble) showBubble(tri('气泡提示已开启，点我试试～', '氣泡提示已開啟，點我試試～', 'Speech bubble is on — click me!'), 2800);
    };
  });
  $('page-menu-refresh').onclick = () => { hide(); window.location.reload(); };
  $('page-menu-settings').onclick = () => { hide(); $('settings-modal').classList.remove('hidden'); };
}

/* ---------- 事件绑定与启动 ---------- */
document.querySelectorAll('.quick-tabs .tab').forEach((t) => {
  t.onclick = () => switchQuick(t.dataset.action);
});
$('q-asset').onchange = updateQuickStatus;
function debounce(fn, wait = 120) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}
$('device-filter').oninput = debounce(() => { renderQuickOptions(); renderDevices(); });
$('record-q').oninput = debounce(renderRecords);
$('record-state').onchange = renderRecords;
$('as-of-select').onchange = () => loadAll().catch((err) => toast(err.message, 'err'));

async function loadClues() {
  try {
    const data = await api('/api/clues');
    $('clue-note').textContent = data.handover_note;
    $('clue-chat').textContent = data.group_chat;
  } catch (e) { /* 线索面板为可选 */ }
}

initSettings();
initCompanion();
initPageMenu();
applySettings();
loadAll().then(loadClues).catch((err) => toast(`${tri('加载失败：', '載入失敗：', 'Load failed: ')}${err.message}`, 'err'));
