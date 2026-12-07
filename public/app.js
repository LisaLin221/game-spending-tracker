// 預設資料與分類
const DEFAULT_PACKAGES = [
    ['小月卡', 170],
    ['大月卡', 340],
    ['特惠禮包', 10],
    ['1000%特惠禮包', 15],
    ['特惠禮1', 60],
    ['特惠禮2', 90],
    ['十連禮1', 340],
    ['十連禮2', 640],
    ['十連禮3', 1690],
    ['登入背景', 190],
    ['神樹禮包', 140],
    ['今日體力養成禮包', 45],
    ['月度體力養成禮包', 140]
];
const MERCH_CATEGORIES = [
    '娃娃', '立牌', '徽章', '色紙', '小卡', '紙片', '實用類', '其他'
];

// 應用程式狀態
let db = {
    merch: [], cards: [], payments: [], packages: []
};
let merchSortable = null;
let selectedYear = new Date().getFullYear();
let selectedMonth = new Date().getMonth() + 1;
let selectedMerchCategory = '全部';
let editing = null;
let modalType = null;

// DOM、格式化及 API 工具
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const money = value => 'NT$ ' + Number(value || 0).toLocaleString('zh-TW');
async function api(path, options = {}) {
    if (window.demoApi) {
        return window.demoApi(path, options);
    }
    const r = await fetch(path, { ...options, headers: { ...(options.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(options.headers || {}) } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
        throw new Error(data.error || '操作失敗');
    return data;
}
async function loadData() {
    try {
        db = await api('/api/bootstrap');
        renderAll();
    }
    catch (e) {
        showToast(e.message);
    }
}
function uid() {
    return Date.now() + Math.floor(Math.random() * 1000);
}
function esc(s = '') {
    return String(s).replace(/[&<>'"]/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[c]));
}
function showToast(t = '已儲存') {
    const x = $('#toast');
    x.textContent = t;
    x.classList.add('show');
    setTimeout(() => x.classList.remove('show'), 1500);
}
// 頁面切換
$$('.nav-item').forEach(b => b.onclick = () => {
    $$('.nav-item').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    $$('.page').forEach(x => x.classList.remove('active'));
    $('#' + b.dataset.page + 'Page').classList.add('active');
    $('.sidebar').classList.remove('open');
});
$('#menuBtn').onclick = () => $('.sidebar').classList.toggle('open');
function empty(text) {
    return `<div class="empty">${text}<br><small>點右上角的新增按鈕開始記錄。</small></div>`;
}
// 週邊櫥櫃：統計、分類及卡片
function renderMerch() {
    if (merchSortable) {
        merchSortable.destroy();
        merchSortable = null;
    }
    const qty = x => Math.max(1, Number(x.quantity) || 1);
    $('#merchCount').textContent = db.merch.reduce((a, x) => a + qty(x), 0);
    $('#merchTotal').textContent = money(db.merch.reduce((a, x) => a + Number(x.price || 0) * qty(x), 0));
    const cats = ['全部', ...MERCH_CATEGORIES];
    $('#merchCategoryTabs').innerHTML = cats.map(c => {
        const items = c === '全部' ? db.merch : db.merch.filter(x => (x.category || '其他') === c);
        const count = items.reduce((a, x) => a + qty(x), 0);
        return `<button class="${selectedMerchCategory === c ? 'active' : ''}" data-category="${c}">${c}<span>${count}</span></button>`;
    }).join('');
    $$('#merchCategoryTabs button').forEach(b => b.onclick = () => {
        selectedMerchCategory = b.dataset.category;
        renderMerch();
    });
    const list = selectedMerchCategory === '全部' ? db.merch : db.merch.filter(x => (x.category || '其他') === selectedMerchCategory);
    $('#merchGrid').innerHTML = list.length ? list.map(x => `<article class="collection-card merch-card" data-merch-id="${x.id}">
            <div class="photo">${x.image ? `<img src="${x.image}" draggable="false">` : '<span class="placeholder">▦</span>'}
            </div>${qty(x) > 1 ? `<div class="quantity-badge">×${qty(x)}
            </div>` : ''}
            <div class="card-actions">
            <button class="mini-btn" onclick="editRecord('merch',${x.id})">✎</button>
            <button class="mini-btn" onclick="removeRecord('merch',${x.id})">×</button>
            </div>
            <div class="card-body">
            <div class="category-badge">${esc(x.category || '其他')}
            </div>
            <h3>${esc(x.name || '未命名週邊')}</h3>
            <div class="price">${money(x.price)}${qty(x) > 1 ? ` <small class="unit-price">/ 件</small>` : ''}
            </div>
            </div>
            </article>`).join('') : empty(selectedMerchCategory === '全部' ? '櫥櫃目前還是空的' : `${selectedMerchCategory}分類目前沒有收藏`);
    initMerchSort(list);
}
// 長按拖曳；分類內重新排序時保留其他分類的位置。
function initMerchSort(list) {
    const grid = $('#merchGrid');
    if (!grid || list.length < 2 || typeof Sortable === 'undefined')
        return;
    merchSortable = new Sortable(grid, {
        animation: 180,
        delay: 350,
        delayOnTouchOnly: false,
        touchStartThreshold: 5,
        draggable: '.merch-card',
        filter: '.card-actions,.card-actions *',
        preventOnFilter: false,
        ghostClass: 'merch-sort-ghost',
        chosenClass: 'merch-sort-chosen',
        dragClass: 'merch-sort-drag',
        forceFallback: true,
        fallbackOnBody: true,
        fallbackTolerance: 4,
        swapThreshold: .65,
        onStart: () => {
            if (navigator.vibrate)
                navigator.vibrate(20);
        },
        onEnd: async (e) => {
            if (e.oldIndex === e.newIndex)
                return;
            const visibleIds = $$('#merchGrid .merch-card').map(el => Number(el.dataset.merchId));
            const visibleSet = new Set(visibleIds);
            let n = 0;
            const allIds = db.merch.map(x => visibleSet.has(Number(x.id)) ? visibleIds[n++] : Number(x.id));
            try {
                await api('/api/merch/reorder', { method: 'PUT', body: JSON.stringify({ ids: allIds }) });
                await loadData();
                showToast('順序已儲存');
            }
            catch (err) {
                showToast(err.message || '排序儲存失敗');
                await loadData();
            }
        }
    });
}
// 滿花紀錄
function renderCards() {
    const total = db.cards.reduce((a, x) => a + Number(x.pulls), 0);
    $('#cardCount').textContent = db.cards.length;
    $('#pullTotal').textContent = total.toLocaleString();
    $('#pullAvg').textContent = db.cards.length ? Math.round(total / db.cards.length).toLocaleString() : '0';
    $('#cardGrid').innerHTML = db.cards.length ? db.cards.map(x => `<article class="collection-card">
            <div class="photo card-photo">${x.image ? `<img src="${x.image}">` : '<span class="placeholder">✿</span>'}
            </div>
            <div class="card-actions">
            <button class="mini-btn" onclick="editRecord('card',${x.id})">✎</button>
            <button class="mini-btn" onclick="removeRecord('card',${x.id})">×</button>
            </div>
            <div class="card-body">
            <h3>${esc(x.name || '未命名卡面')}</h3>
            <div class="pulls">✿ ${Number(x.pulls).toLocaleString()} 抽滿花</div>
            </div>
            </article>`).join('') : empty('還沒有滿花紀錄');
}
// 每月課金與年度趨勢
function renderPayments() {
    const years = [...new Set(db.payments.map(x => +x.date.slice(0, 4)))];
    if (!years.includes(new Date().getFullYear()))
        years.push(new Date().getFullYear());
    years.sort((a, b) => b - a);
    if (!years.includes(selectedYear))
        selectedYear = years[0];
    $('#yearSelect').innerHTML = years.map(y => `<option ${y === selectedYear ? 'selected' : ''}>${y}</option>`).join('');
    $('#monthTabs').innerHTML = Array.from({ length: 12 }, (_, i) => `<button class="${selectedMonth === i + 1 ? 'active' : ''}" data-month="${i + 1}">${i + 1}月</button>`).join('');
    $$('#monthTabs button').forEach(b => b.onclick = () => {
        selectedMonth = +b.dataset.month;
        renderPayments();
    });
    const ym = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const list = db.payments.filter(x => x.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date));
    const yearList = db.payments.filter(x => x.date.startsWith(String(selectedYear)));
    const mt = list.reduce((a, x) => a + Number(x.amount), 0);
    const yt = yearList.reduce((a, x) => a + Number(x.amount), 0);
    $('#monthLabel').textContent = `${selectedMonth} 月課金`;
    $('#monthTotal').textContent = money(mt);
    $('#monthCount').textContent = `${list.length} 次課金`;
    $('#yearTotal').textContent = money(yt);
    $('#paymentAvg').textContent = money(list.length ? Math.round(mt / list.length) : 0);
    $('#detailCount').textContent = `${list.length} 筆`;
    $('#paymentList').innerHTML = list.length ? list.map(x => `<div class="payment-row">
            <div class="date">${x.date.replaceAll('-', ' / ')}
            </div>
            <div class="pkg">${esc(x.packageName || '其他')}${x.note ? `<br>
            <small>${esc(x.note)}</small>` : ''}
            </div>
            <div class="amount">${money(x.amount)}
            </div>
            <div class="row-actions">
            <button class="mini-btn" onclick="editRecord('payment',${x.id})">✎</button>
            <button class="mini-btn" onclick="removeRecord('payment',${x.id})">×</button>
            </div>
            </div>`).join('') : `<div class="empty">${selectedYear} 年 ${selectedMonth} 月還沒有課金紀錄</div>`;
    renderSpendingChart();
}
function renderSpendingChart() {
    const totals = Array.from({ length: 12 }, (_, i) => db.payments.filter(x => x.date.startsWith(`${selectedYear}-${String(i + 1).padStart(2, '0')}`)).reduce((a, x) => a + Number(x.amount), 0));
    const max = Math.max(...totals, 1), yearTotal = totals.reduce((a, b) => a + b, 0);
    $('#chartYearLabel').textContent = `${selectedYear} 年 1–12 月`;
    $('#chartYearTotal').textContent = `全年 ${money(yearTotal)}`;
    $('#spendingChart').innerHTML = `<div class="chart-y">
            <span>${money(max)}</span>
            <span>${money(Math.round(max / 2))}</span>
            <span>NT$ 0</span>
            </div>
            <div class="chart-bars">${totals.map((v, i) => `<button class="chart-col ${selectedMonth === i + 1 ? 'active' : ''}" data-month="${i + 1}" title="${i + 1} 月：${money(v)}">
            <span class="chart-value">${v ? money(v).replace('NT$ ', '$') : ''}</span>
            <span class="bar-wrap">
            <i style="height:${v ? Math.max(5, v / max * 100) : 0}%">
            </i>
            </span>
            <b>${i + 1}月</b>
            </button>`).join('')}
            </div>`;
    $$('#spendingChart .chart-col').forEach(b => b.onclick = () => {
        selectedMonth = +b.dataset.month;
        renderPayments();
    });
}
$('#yearSelect').onchange = e => {
    selectedYear = +e.target.value;
    renderPayments();
};
function renderAll() {
    renderMerch();
    renderCards();
    renderPayments();
}
// 新增／編輯視窗及表單事件
$$('[data-add]').forEach(b => b.onclick = () => openModal(b.dataset.add));
$('#closeModal').onclick = $('#cancelModal').onclick = closeModal;
$('#modalBackdrop').onclick = e => {
    if (e.target.id === 'modalBackdrop')
        closeModal();
};
function closeModal() {
    $('#modalBackdrop').classList.remove('show');
    editing = null;
}
function imageField(value = '') {
    return `<div class="field">
            <label>圖片</label>
            <input id="imageInput" type="file" accept="image/*">
            <small>建議使用 JPG、PNG 或 WebP</small>
            <img id="imagePreview" class="image-preview" ${value ? `src="${value}" style="display:block"` : ''}></div>`;
}
function openModal(type, item = null) {
    modalType = type;
    editing = item;
    $('#modalBackdrop').classList.add('show');
    let f = '';
    if (type === 'merch') {
        $('#modalTitle').textContent = item ? '編輯週邊' : '新增週邊';
        f = imageField(item?.image) + `<div class="field">
            <label>週邊名稱</label>
            <input name="name" required value="${esc(item?.name || '')}" placeholder="例如：角色壓克力立牌">
            </div>
            <div class="field">
            <label>週邊分類</label>
            <select name="category">${MERCH_CATEGORIES.map(c => `<option ${c === (item?.category || '其他') ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
            </div>
            <div class="field">
            <label>購入單價</label>
            <input name="price" required min="0" type="number" value="${item?.price ?? ''}" placeholder="0">
            </div>
            <div class="field">
            <label>數量</label>
            <div class="quantity-stepper">
            <button type="button" id="qtyMinus" aria-label="減少數量">−</button>
            <input id="quantityInput" name="quantity" required min="1" step="1" inputmode="numeric" type="number" value="${Math.max(1, Number(item?.quantity) || 1)}">
            <button type="button" id="qtyPlus" aria-label="增加數量">＋</button>
            </div>
            </div>`;
    }
    else if (type === 'card') {
        $('#modalTitle').textContent = item ? '編輯卡面' : '新增卡面';
        f = imageField(item?.image) + `<div class="field"><label>卡片名稱</label><input name="name" required value="${esc(item?.name || '')}" placeholder="輸入卡片名稱">
            </div>
            <div class="field">
            <label>滿花抽數</label>
            <input name="pulls" required min="0" type="number" value="${item?.pulls ?? ''}" placeholder="例如：247"></div>`;
    }
    else if (type === 'payment') {
        $('#modalTitle').textContent = item ? '編輯課金' : '新增課金';
        const opts = db.packages.map(p => `<option value="${p.id}" ${item?.packageId == p.id ? 'selected' : ''}>${esc(p.name)} — ${money(p.price)}</option>`).join('');
        const custom = !!item && !db.packages.some(p => p.id === item.packageId);
        f = `<div class="field"><label>課金日期</label><input name="date" required type="date" value="${item?.date || new Date().toLocaleDateString('en-CA')}">
            </div>
            <div class="field">
            <label>輸入方式</label>
            <div class="payment-mode">
            <button type="button" id="modePackage" class="${custom ? '' : 'active'}">常用禮包</button>
            <button type="button" id="modeCustom" class="${custom ? 'active' : ''}">自行輸入</button>
            </div>
            <input type="hidden" id="paymentMode" name="paymentMode" value="${custom ? 'custom' : 'package'}">
            </div>
            <div id="packageFields" style="display:${custom ? 'none' : 'block'}">
            <div class="field">
            <label>常用禮包</label>
            <select id="packageSelect" name="packageId">
            <option value="" disabled ${!item?.packageId ? 'selected' : ''}>請選擇常用禮包</option>${opts}</select></div></div><div id="customFields" style="display:${custom ? 'block' : 'none'}">
            <div class="field">
            <label>禮包名稱</label>
            <input id="customPackageName" name="customPackageName" value="${custom ? esc(item?.packageName || '') : ''}" placeholder="輸入禮包名稱">
            </div>
            </div>
            <div class="field">
            <label>金額</label>
            <input id="amountInput" name="amount" required min="0" type="number" value="${item?.amount ?? ''}" placeholder="0">
            </div>
            <div class="field">
            <label>備註（選填）</label>
            <input name="note" value="${esc(item?.note || '')}" placeholder="例如：活動限定">
            </div>`;
    }
    else if (type === 'packages') {
        $('#modalTitle').textContent = '管理常用禮包';
        f = `<div id="packageEditor">${db.packages.map((p, i) => `<div class="payment-row" style="grid-template-columns:1fr 110px 36px">
            <input data-pname="${i}" value="${esc(p.name)}">
            <input data-pprice="${i}" type="number" min="0" value="${p.price}">
            <button type="button" class="mini-btn" onclick="deletePackage(${i})">×</button>
            </div>`).join('')}
            </div>
            <button type="button" class="ghost" style="margin-top:12px" onclick="addPackageRow()">＋ 新增禮包</button>`;
    }
    $('#formFields').innerHTML = f;
    if (type === 'merch') {
        const q = $('#quantityInput'), minus = $('#qtyMinus'), plus = $('#qtyPlus');
        const setQty = v => {
            q.value = Math.max(1, Math.floor(Number(v) || 1));
        };
        minus.onclick = () => setQty(Number(q.value) - 1);
        plus.onclick = () => setQty(Number(q.value) + 1);
        q.onchange = () => setQty(q.value);
    }
    let inp = $('#imageInput');
    if (inp)
        inp.onchange = e => {
            let file = e.target.files[0];
            if (!file)
                return;
            let r = new FileReader;
            r.onload = () => {
                let p = $('#imagePreview');
                p.src = r.result;
                p.style.display = 'block';
            };
            r.readAsDataURL(file);
        };
    let ps = $('#packageSelect');
    if (ps) {
        ps.onchange = () => {
            let p = db.packages.find(x => String(x.id) === ps.value);
            if (p)
                $('#amountInput').value = p.price;
        };
        const setMode = mode => {
            const custom = mode === 'custom';
            $('#paymentMode').value = mode;
            $('#packageFields').style.display = custom ? 'none' : 'block';
            $('#customFields').style.display = custom ? 'block' : 'none';
            $('#modePackage').classList.toggle('active', !custom);
            $('#modeCustom').classList.toggle('active', custom);
            $('#customPackageName').required = custom;
            ps.required = !custom;
            if (!custom) {
                let p = db.packages.find(x => String(x.id) === ps.value);
                if (p)
                    $('#amountInput').value = p.price;
            }
            else if (!item || item.packageId) {
                $('#amountInput').value = '';
            }
        };
        $('#modePackage').onclick = () => setMode('package');
        $('#modeCustom').onclick = () => setMode('custom');
        setMode($('#paymentMode').value);
        if (item) {
            $('#amountInput').value = item.amount;
        }
    }
}
// 紀錄新增、編輯及刪除
window.editRecord = (type, id) => {
    let arr = type === 'merch' ? db.merch : type === 'card' ? db.cards : db.payments;
    openModal(type, arr.find(x => x.id === id));
};
window.removeRecord = async (type, id) => {
    if (!confirm('確定要刪除這筆紀錄嗎？'))
        return;
    try {
        const path = type === 'merch' ? '/api/merch/' : type === 'card' ? '/api/cards/' : '/api/payments/';
        await api(path + id, { method: 'DELETE' });
        await loadData();
        showToast('已刪除');
    }
    catch (e) {
        showToast(e.message);
    }
};
$('#recordForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
        if (modalType === 'packages') {
            const packages = $$('#packageEditor .payment-row').map(r => ({ name: r.querySelector('[data-pname]').value.trim(), price: +r.querySelector('[data-pprice]').value })).filter(x => x.name);
            await api('/api/packages', { method: 'PUT', body: JSON.stringify(packages) });
            closeModal();
            await loadData();
            showToast();
            return;
        }
        const fd = new FormData(e.target);
        if (modalType === 'merch' || modalType === 'card') {
            let imageKey = editing?.image_key || null;
            const file = $('#imageInput')?.files?.[0];
            if (file) {
                const form = new FormData();
                form.append('file', file);
                const up = await api(`/api/upload/${modalType === 'merch' ? 'merch' : 'card'}`, { method: 'POST', body: form });
                imageKey = up.key;
            }
            const obj = modalType === 'merch' ? {
                name: fd.get('name'), category: fd.get('category') || '其他', price: +fd.get('price'), quantity: Math.max(1, Math.floor(+fd.get('quantity') || 1)), image_key: imageKey
            } : {
                name: fd.get('name'), pulls: +fd.get('pulls'), image_key: imageKey
            };
            const base = modalType === 'merch' ? '/api/merch' : '/api/cards';
            await api(editing ? `${base}/${editing.id}` : base, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(obj) });
        }
        else {
            const mode = fd.get('paymentMode'), pid = fd.get('packageId'), p = db.packages.find(x => String(x.id) === pid), customName = String(fd.get('customPackageName') || '').trim();
            if (mode === 'package' && !p)
                throw new Error('請選擇常用禮包');
            if (mode === 'custom' && !customName)
                throw new Error('請輸入禮包名稱');
            const obj = {
                date: fd.get('date'), amount: +fd.get('amount'), note: fd.get('note'), packageId: mode === 'package' ? p.id : null, packageName: mode === 'package' ? p.name : customName
            };
            await api(editing ? `/api/payments/${editing.id}` : '/api/payments', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(obj) });
            selectedYear = +obj.date.slice(0, 4);
            selectedMonth = +obj.date.slice(5, 7);
        }
        closeModal();
        await loadData();
        showToast();
    }
    catch (err) {
        showToast(err.message);
    }
};
// 常用禮包管理
$('#managePackages').onclick = () => openModal('packages');
function readPackageEditor() {
    return $$('#packageEditor .payment-row').map((row, i) => ({
        id: db.packages[i]?.id || uid(),
        name: row.querySelector('[data-pname]').value,
        price: Number(row.querySelector('[data-pprice]').value)
    }));
}

window.deletePackage = i => {
    db.packages = readPackageEditor();
    db.packages.splice(i, 1);
    openModal('packages');
};
window.addPackageRow = () => {
    db.packages = readPackageEditor();
    db.packages.push({
        id: uid(), name: '', price: 0
    });
    openModal('packages');
};

// 所有事件綁定完成後，載入初始資料。
loadData();
