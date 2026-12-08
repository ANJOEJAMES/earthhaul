import { COLOR_THEMES } from './constants.js';
import { getTodayIsoDate, formatCurrency, escapeHtml, formatTime, formatFriendlyDate } from './utils.js';
import { state, recalculateDayTotals, getVehicleNumberBreakdown } from './state.js';

let historyModalRefreshFn = () => {};
let jsonModalRefreshFn = () => {};

export function setModalRefreshHandlers({ onHistoryRefresh, onJsonRefresh }) {
    if (typeof onHistoryRefresh === 'function') historyModalRefreshFn = onHistoryRefresh;
    if (typeof onJsonRefresh === 'function') jsonModalRefreshFn = onJsonRefresh;
}

export function renderAll() {
    recalculateDayTotals(state.appState);
    renderHeaderAndKpis();
    renderCategoryCards();
    renderVehicleNumberDatalist();
    renderTripLogs();
    renderVehicleNumberSummary();

    if (!document.getElementById('historyModal').classList.contains('hidden')) {
        historyModalRefreshFn();
    }
    if (!document.getElementById('jsonModal').classList.contains('hidden')) {
        jsonModalRefreshFn();
    }
}

export function renderHeaderAndKpis() {
    const todayIso = getTodayIsoDate();
    const isToday = state.activeDate === todayIso;

    document.getElementById('activeDatePicker').value = state.activeDate;
    document.getElementById('dateFriendlyLabel').textContent = formatFriendlyDate(state.activeDate);
    document.getElementById('kpiDateLabel').textContent = isToday ? 'Today' : state.activeDate;

    const siteInput = document.getElementById('siteNameInput');
    if (document.activeElement !== siteInput) {
        siteInput.value = state.appState.siteName || '';
    }

    const totalLoads = state.appState.totals.totalLoads;
    const totalAmount = state.appState.totals.totalAmount;
    const avg = totalLoads > 0 ? Math.round(totalAmount / totalLoads) : 0;
    const uniqueRegs = Object.keys(state.appState.totals.byVehicleNumber || {});

    document.getElementById('kpiTotalLoads').textContent = totalLoads;
    document.getElementById('kpiUniqueVehicles').textContent =
        `${uniqueRegs.length} unique vehicle ${uniqueRegs.length === 1 ? 'number' : 'numbers'} logged`;
    document.getElementById('kpiTotalAmount').textContent = formatCurrency(totalAmount);
    document.getElementById('kpiAvgLoad').textContent = `Avg ${formatCurrency(avg)} / load`;
    document.getElementById('tabLogCount').textContent = state.appState.entries.length;

    const allDates = Object.keys(state.daysStore);
    let cumLoads = 0;
    let cumAmount = 0;
    let activeDaysCount = 0;

    allDates.forEach(d => {
        const rec = state.daysStore[d];
        if (rec && rec.totals) {
            cumLoads += rec.totals.totalLoads || 0;
            cumAmount += rec.totals.totalAmount || 0;
            if ((rec.totals.totalLoads || 0) > 0) activeDaysCount++;
        }
    });

    document.getElementById('savedDaysCountBadge').textContent = allDates.length;
    document.getElementById('kpiAllDaysAmount').textContent = formatCurrency(cumAmount);
    document.getElementById('kpiAllDaysSub').textContent =
        `${cumLoads} loads across ${activeDaysCount} active ${activeDaysCount === 1 ? 'day' : 'days'}`;
}

export function renderCategoryCards() {
    const grid = document.getElementById('categoryGrid');
    const emptyState = document.getElementById('emptyCategoriesState');

    if (state.appState.categories.length === 0) {
        grid.innerHTML = '';
        emptyState.classList.remove('hidden');
        return;
    }
    emptyState.classList.add('hidden');

    const savedInputs = {};
    let focusedInputId = null;
    if (document.activeElement && document.activeElement.id && document.activeElement.id.startsWith('vehInput_')) {
        focusedInputId = document.activeElement.id;
    }
    state.appState.categories.forEach(cat => {
        const el = document.getElementById(`vehInput_${cat.id}`);
        if (el && el.value) savedInputs[cat.id] = el.value;
    });

    grid.innerHTML = state.appState.categories.map(cat => {
        const theme = COLOR_THEMES[cat.color] || COLOR_THEMES.amber;
        const safeName = escapeHtml(cat.name);
        const safeCap = escapeHtml(cat.capacity || '');
        const canReduce = cat.loads > 0;
        const currentTyped = escapeHtml(savedInputs[cat.id] || '');

        return `
            <article class="bg-white rounded-2xl border border-[#E2E0D8] shadow-2xs hover:shadow-md transition-shadow flex flex-col justify-between overflow-hidden">
                <div class="p-4 pb-3 border-b border-[#E2E0D8]/70 flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="w-2.5 h-2.5 rounded-full ${theme.dot} shrink-0"></span>
                            <h3 class="text-base font-bold text-[#1C1917] truncate">${safeName}</h3>
                        </div>
                        <div class="flex items-center gap-2 mt-1.5 flex-wrap">
                            <button
                                type="button"
                                onclick="openCategoryModal('${cat.id}')"
                                title="Click to edit rate"
                                class="inline-flex items-center text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border cursor-pointer hover:opacity-85 ${theme.badge}"
                            >
                                ${formatCurrency(cat.price)} / load
                            </button>
                            ${safeCap ? `<span class="text-xs text-stone-500 font-medium">${safeCap}</span>` : ''}
                        </div>
                    </div>

                    <div class="flex items-center gap-1 shrink-0">
                        <button
                            onclick="openCategoryModal('${cat.id}')"
                            title="Edit vehicle type & price"
                            class="p-2 rounded-lg text-stone-400 hover:text-[#1C1917] hover:bg-[#F6F5F0] transition cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button
                            onclick="confirmDeleteCategory('${cat.id}')"
                            title="Delete vehicle type"
                            class="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </div>

                <div class="px-4 py-3.5 bg-[#F6F5F0]/60 grid grid-cols-2 gap-3">
                    <div>
                        <span class="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Loads</span>
                        <p class="text-2xl sm:text-3xl font-extrabold font-mono text-[#1C1917] tabular-nums leading-tight mt-0.5">${cat.loads}</p>
                    </div>
                    <div class="text-right">
                        <span class="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Amount</span>
                        <p class="text-xl sm:text-2xl font-extrabold font-mono text-[#15803D] tabular-nums leading-tight mt-1">${formatCurrency(cat.subtotal)}</p>
                    </div>
                </div>

                <div class="p-4 pt-3 space-y-3">
                    <div>
                        <input
                            id="vehInput_${cat.id}"
                            type="text"
                            value="${currentTyped}"
                            list="recentVehicleNumbers"
                            maxlength="20"
                            placeholder="Vehicle No. (optional, e.g. KL-07-AB-1234)"
                            onkeydown="if(event.key==='Enter'){ event.preventDefault(); addLoad('${cat.id}'); }"
                            class="w-full text-xs sm:text-sm font-mono uppercase placeholder:font-sans placeholder:normal-case bg-[#F6F5F0]/60 border border-[#E2E0D8] rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                        />
                    </div>

                    <div class="flex items-center gap-2">
                        <button
                            onclick="reduceLoad('${cat.id}')"
                            ${canReduce ? '' : 'disabled'}
                            title="Reduce 1 load (fix mistake)"
                            class="px-4 py-3 rounded-xl font-bold text-sm border transition flex items-center justify-center gap-1 shrink-0 ${
                                canReduce
                                    ? 'bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-700 border-rose-200 cursor-pointer'
                                    : 'bg-stone-100 text-stone-300 border-[#E2E0D8] cursor-not-allowed'
                            }"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8"><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            <span>1</span>
                        </button>

                        <button
                            onclick="addLoad('${cat.id}')"
                            class="flex-1 py-3 px-4 rounded-xl font-bold text-sm shadow-2xs active:scale-[0.98] transition flex items-center justify-center gap-1.5 cursor-pointer ${theme.btn}"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            <span>Add Load</span>
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join('');

    if (focusedInputId) {
        const el = document.getElementById(focusedInputId);
        if (el) {
            el.focus();
            const len = el.value.length;
            el.setSelectionRange(len, len);
        }
    }
}

export function renderVehicleNumberDatalist() {
    const datalist = document.getElementById('recentVehicleNumbers');
    const numSet = new Set();

    Object.values(state.daysStore).forEach(day => {
        (day.entries || []).forEach(e => {
            const num = (e.vehicleNumber || '').trim().toUpperCase();
            if (num) numSet.add(num);
        });
    });
    state.appState.entries.forEach(e => {
        const num = (e.vehicleNumber || '').trim().toUpperCase();
        if (num) numSet.add(num);
    });

    datalist.innerHTML = [...numSet].map(num => `<option value="${escapeHtml(num)}"></option>`).join('');
}

export function renderTripLogs() {
    const container = document.getElementById('tripLogContainer');
    const query = (document.getElementById('logSearchInput').value || '').trim().toLowerCase();

    const filtered = state.appState.entries.filter(entry => {
        if (!query) return true;
        return (
            (entry.categoryName || '').toLowerCase().includes(query) ||
            (entry.vehicleNumber || '').toLowerCase().includes(query)
        );
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 px-4">
                <p class="text-sm font-medium text-stone-600">${state.appState.entries.length === 0 ? `No loads recorded for ${state.activeDate}.` : 'No matching loads found.'}</p>
                <p class="text-xs text-stone-400 mt-1">${state.appState.entries.length === 0 ? 'Tap "+ Add Load" on any vehicle card to begin.' : 'Try clearing your search filter.'}</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map((entry) => {
        const tripNumber = state.appState.entries.length - state.appState.entries.indexOf(entry);
        const vehBadge = entry.vehicleNumber
            ? `<span class="inline-block font-mono text-[11px] font-bold bg-[#1C1917] text-amber-400 px-2 py-0.5 rounded-md">${escapeHtml(entry.vehicleNumber)}</span>`
            : `<span class="text-[11px] text-stone-400 italic">No Vehicle No.</span>`;

        return `
            <div class="group bg-[#F6F5F0]/70 hover:bg-white border border-[#E2E0D8] rounded-xl p-3 flex items-center justify-between gap-2 transition">
                <div class="min-w-0 space-y-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[11px] font-mono font-bold text-stone-400">#${tripNumber}</span>
                        <span class="text-xs sm:text-sm font-bold text-[#1C1917] truncate">${escapeHtml(entry.categoryName)}</span>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                        ${vehBadge}
                        <span class="text-[11px] text-stone-500">${formatTime(entry.timestamp)}</span>
                    </div>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-xs sm:text-sm font-extrabold font-mono text-[#15803D] tabular-nums">${formatCurrency(entry.price)}</span>
                    <button
                        onclick="deleteSingleLog('${entry.id}')"
                        title="Remove this load entry"
                        class="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

export function renderVehicleNumberSummary() {
    const container = document.getElementById('vehicleSummaryContainer');
    const list = getVehicleNumberBreakdown();

    if (list.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 px-4">
                <p class="text-sm font-medium text-stone-600">No vehicle numbers entered on ${state.activeDate}.</p>
                <p class="text-xs text-stone-400 mt-1">Type a registration number (like KL-07-AB-1234) on a vehicle card before clicking "+ Add Load" to track trips per truck.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(item => `
        <div class="bg-[#F6F5F0]/70 border border-[#E2E0D8] rounded-xl p-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
                <span class="font-mono text-xs font-bold bg-[#1C1917] text-amber-400 px-2 py-0.5 rounded-md">${escapeHtml(item.vehicleNumber)}</span>
                <p class="text-xs text-stone-500 mt-1 truncate">${escapeHtml(item.typesList)}</p>
            </div>
            <div class="text-right shrink-0">
                <p class="text-sm font-extrabold font-mono text-[#1C1917] tabular-nums">${item.loads} ${item.loads === 1 ? 'load' : 'loads'}</p>
                <p class="text-xs font-bold font-mono text-[#15803D] tabular-nums">${formatCurrency(item.amount)}</p>
            </div>
        </div>
    `).join('');
}

export function switchSideTab(tab) {
    state.activeSideTab = tab;
    const logsPanel = document.getElementById('sideTabLogs');
    const vehPanel = document.getElementById('sideTabVehicles');
    const logsBtn = document.getElementById('tabLogsBtn');
    const vehBtn = document.getElementById('tabVehiclesBtn');

    if (tab === 'logs') {
        logsPanel.classList.remove('hidden');
        vehPanel.classList.add('hidden');
        logsBtn.className = 'py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer bg-white text-[#1C1917] shadow-2xs';
        vehBtn.className = 'py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer text-stone-500 hover:text-[#1C1917]';
    } else {
        logsPanel.classList.add('hidden');
        vehPanel.classList.remove('hidden');
        vehBtn.className = 'py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer bg-white text-[#1C1917] shadow-2xs';
        logsBtn.className = 'py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer text-stone-500 hover:text-[#1C1917]';
    }
}
