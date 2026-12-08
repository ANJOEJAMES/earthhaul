import { formatCurrency, escapeHtml, formatFriendlyDate } from './utils.js';
import {
    state,
    recalculateDayTotals,
    getVehicleNumberBreakdown
} from './state.js';
import { copyTextToClipboard, openConfirmModal, showToast } from './ui.js';
import { deleteDayRecord } from './storage.js';
import { selectDate } from './counter.js';

// ==================== MULTI-DAY HISTORY MODAL ====================

export function openHistoryModal() {
    renderHistoryList();
    document.getElementById('historyModal').classList.remove('hidden');
}

export function closeHistoryModal() {
    document.getElementById('historyModal').classList.add('hidden');
}

export function renderHistoryList() {
    const container = document.getElementById('historyListContainer');
    const sortedDates = Object.keys(state.daysStore).sort((a, b) => b.localeCompare(a));

    let grandLoads = 0;
    let grandAmount = 0;
    sortedDates.forEach(d => {
        const rec = recalculateDayTotals(state.daysStore[d]);
        grandLoads += rec.totals.totalLoads;
        grandAmount += rec.totals.totalAmount;
    });

    document.getElementById('histTotalDays').textContent = sortedDates.length;
    document.getElementById('histTotalLoads').textContent = grandLoads;
    document.getElementById('histTotalAmount').textContent = formatCurrency(grandAmount);

    if (sortedDates.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 bg-[#F6F5F0] rounded-2xl border border-dashed border-[#E2E0D8]">
                <p class="text-sm font-semibold text-stone-700">No saved days yet.</p>
                <p class="text-xs text-stone-500 mt-1">Start logging loads on today's dashboard and each day's record will appear here automatically.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = sortedDates.map(dateKey => {
        const day = state.daysStore[dateKey];
        const isSelected = dateKey === state.activeDate;
        const catPills = (day.categories || [])
            .filter(c => c.loads > 0)
            .map(c => `<span class="text-[11px] font-semibold bg-[#F6F5F0] border border-[#E2E0D8] text-stone-800 px-2 py-0.5 rounded-md">${escapeHtml(c.name)}: ${c.loads}</span>`)
            .join(' ');

        return `
            <div class="rounded-2xl border p-4 transition ${isSelected ? 'border-amber-500 bg-amber-50/50 ring-1 ring-amber-300' : 'border-[#E2E0D8] bg-white hover:border-stone-400'}">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-sm sm:text-base font-extrabold text-[#1C1917]">${formatFriendlyDate(dateKey)}</span>
                            <span class="font-mono text-[11px] bg-[#1C1917] text-amber-400 px-2 py-0.5 rounded-md">${dateKey}</span>
                            ${isSelected ? '<span class="text-[11px] font-bold bg-amber-500 text-[#1C1917] px-2 py-0.5 rounded-full">Viewing</span>' : ''}
                        </div>
                        <p class="text-xs text-stone-500 mt-0.5">${escapeHtml(day.siteName || 'Excavation Site')}</p>
                        ${catPills ? `<div class="flex items-center gap-1.5 flex-wrap mt-2">${catPills}</div>` : '<p class="text-xs text-stone-400 italic mt-1.5">0 loads logged</p>'}
                    </div>

                    <div class="flex items-center justify-between sm:justify-end gap-4 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-[#E2E0D8]">
                        <div class="text-left sm:text-right">
                            <p class="text-sm font-extrabold font-mono text-[#1C1917] tabular-nums">${day.totals.totalLoads} loads</p>
                            <p class="text-sm font-extrabold font-mono text-[#15803D] tabular-nums">${formatCurrency(day.totals.totalAmount)}</p>
                        </div>
                        <div class="flex items-center gap-1.5">
                            <button
                                onclick="openDayFromHistory('${dateKey}')"
                                class="px-3 py-2 rounded-xl text-xs font-bold bg-[#1C1917] hover:bg-stone-800 text-white transition cursor-pointer"
                            >
                                Open Day
                            </button>
                            <button
                                onclick="confirmDeleteSavedDay('${dateKey}')"
                                title="Delete this day's record"
                                class="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

export function openDayFromHistory(dateKey) {
    selectDate(dateKey);
    closeHistoryModal();
}

export function confirmDeleteSavedDay(dateKey) {
    openConfirmModal(
        `Delete ${dateKey}?`,
        `Permanently remove all saved loads and records for ${formatFriendlyDate(dateKey)}?`,
        () => {
            deleteDayRecord(dateKey);
            showToast(`Deleted record for ${dateKey}`, 'info');
        }
    );
}

// ==================== END OF DAY REPORT ====================

export function openEodModal() {
    recalculateDayTotals(state.appState);
    const site = state.appState.siteName || 'Soil Excavation Site';
    document.getElementById('eodSubtitle').textContent = `${site} • ${formatFriendlyDate(state.activeDate)} (${state.activeDate})`;
    document.getElementById('eodGrandLoads').textContent = state.appState.totals.totalLoads;
    document.getElementById('eodGrandAmount').textContent = formatCurrency(state.appState.totals.totalAmount);
    document.getElementById('eodTableTotalLoads').textContent = state.appState.totals.totalLoads;
    document.getElementById('eodTableTotalAmount').textContent = formatCurrency(state.appState.totals.totalAmount);

    const catBody = document.getElementById('eodCategoryTableBody');
    if (state.appState.categories.length === 0) {
        catBody.innerHTML = `<tr><td colspan="4" class="py-4 px-4 text-center text-stone-400">No vehicle categories configured.</td></tr>`;
    } else {
        catBody.innerHTML = state.appState.categories.map(cat => `
            <tr class="hover:bg-[#F6F5F0]/50">
                <td class="py-3 px-4 font-semibold text-[#1C1917]">
                    ${escapeHtml(cat.name)}
                    ${cat.capacity ? `<span class="block text-xs font-normal text-stone-400">${escapeHtml(cat.capacity)}</span>` : ''}
                </td>
                <td class="py-3 px-4 text-right font-mono text-stone-600 tabular-nums">${formatCurrency(cat.price)}</td>
                <td class="py-3 px-4 text-right font-mono font-bold text-[#1C1917] tabular-nums">${cat.loads}</td>
                <td class="py-3 px-4 text-right font-mono font-bold text-[#15803D] tabular-nums">${formatCurrency(cat.subtotal)}</td>
            </tr>
        `).join('');
    }

    const vehSection = document.getElementById('eodVehicleRegSection');
    const vehBody = document.getElementById('eodVehicleRegTableBody');
    const vehList = getVehicleNumberBreakdown();

    if (vehList.length > 0) {
        vehSection.classList.remove('hidden');
        vehBody.innerHTML = vehList.map(v => `
            <tr class="hover:bg-[#F6F5F0]/50">
                <td class="py-2.5 px-4 font-mono font-bold text-[#1C1917]">${escapeHtml(v.vehicleNumber)}</td>
                <td class="py-2.5 px-4 text-stone-600 text-xs">${escapeHtml(v.typesList)}</td>
                <td class="py-2.5 px-4 text-right font-mono font-bold text-[#1C1917] tabular-nums">${v.loads}</td>
                <td class="py-2.5 px-4 text-right font-mono font-bold text-[#15803D] tabular-nums">${formatCurrency(v.amount)}</td>
            </tr>
        `).join('');
    } else {
        vehSection.classList.add('hidden');
    }

    document.getElementById('eodModal').classList.remove('hidden');
}

export function closeEodModal() {
    document.getElementById('eodModal').classList.add('hidden');
}

export function copyEodTextSummary() {
    const lines = [];
    lines.push(`*EARTHHAUL — END OF DAY SOIL REPORT*`);
    lines.push(`Site: ${state.appState.siteName || 'Excavation Site'}`);
    lines.push(`Date: ${formatFriendlyDate(state.activeDate)} (${state.activeDate})`);
    lines.push(`--------------------------------`);
    lines.push(`*Category Breakdown:*`);
    state.appState.categories.forEach(cat => {
        lines.push(`• ${cat.name}: ${cat.loads} loads × ${formatCurrency(cat.price)} = ${formatCurrency(cat.subtotal)}`);
    });

    const vehList = getVehicleNumberBreakdown();
    if (vehList.length > 0) {
        lines.push(`--------------------------------`);
        lines.push(`*By Vehicle Number:*`);
        vehList.forEach(v => {
            lines.push(`• ${v.vehicleNumber}: ${v.loads} trips (${formatCurrency(v.amount)})`);
        });
    }

    lines.push(`--------------------------------`);
    lines.push(`*TOTAL LOADS: ${state.appState.totals.totalLoads}*`);
    lines.push(`*FINAL AMOUNT: ${formatCurrency(state.appState.totals.totalAmount)}*`);

    copyTextToClipboard(lines.join('\n'), 'WhatsApp summary copied!');
}
