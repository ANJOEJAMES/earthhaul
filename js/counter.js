import { COLOR_THEMES, DEFAULT_CATEGORIES } from './constants.js';
import { getTodayIsoDate, formatCurrency, formatFriendlyDate } from './utils.js';
import { state, createDayState } from './state.js';
import { openConfirmModal, showToast, triggerRenderAll } from './ui.js';
import { persistCurrentDay, persistGlobalSettings } from './storage.js';

// ==================== DATE NAVIGATION ====================

export function selectDate(newDate) {
    if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    state.activeDate = newDate;
    if (state.daysStore[state.activeDate]) {
        state.appState = JSON.parse(JSON.stringify(state.daysStore[state.activeDate]));
    } else {
        state.appState = createDayState(state.activeDate);
    }
    triggerRenderAll();
    showToast(`Viewing ${formatFriendlyDate(state.activeDate)}`, 'info');
}

export function shiftActiveDate(deltaDays) {
    const [y, m, d] = state.activeDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    selectDate(`${yyyy}-${mm}-${dd}`);
}

export function jumpToToday() {
    selectDate(getTodayIsoDate());
}

// ==================== CORE COUNTER OPERATIONS ====================

export function addLoad(categoryId) {
    const category = state.appState.categories.find(c => c.id === categoryId);
    if (!category) return;

    const regInput = document.getElementById(`vehInput_${categoryId}`);
    const vehicleNumber = regInput ? regInput.value.trim().toUpperCase() : '';

    const entry = {
        id: 'load_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        categoryId: category.id,
        categoryName: category.name,
        price: Number(category.price) || 0,
        vehicleNumber,
        timestamp: new Date().toISOString()
    };

    state.appState.entries.unshift(entry);
    if (regInput) regInput.value = '';

    persistCurrentDay();
    triggerRenderAll();

    const label = vehicleNumber ? `${category.name} (${vehicleNumber})` : category.name;
    showToast(`+1 Load: ${label} • ${formatCurrency(category.price)}`, 'success');
}

export function reduceLoad(categoryId) {
    const category = state.appState.categories.find(c => c.id === categoryId);
    if (!category) return;

    const idx = state.appState.entries.findIndex(e => e.categoryId === categoryId);
    if (idx === -1) {
        showToast(`No loads to reduce for ${category.name}.`, 'info');
        return;
    }

    const removed = state.appState.entries.splice(idx, 1)[0];
    persistCurrentDay();
    triggerRenderAll();

    const vehText = removed.vehicleNumber ? ` (${removed.vehicleNumber})` : '';
    showToast(`Reduced 1 load from ${category.name}${vehText}`, 'info');
}

export function deleteSingleLog(entryId) {
    const idx = state.appState.entries.findIndex(e => e.id === entryId);
    if (idx === -1) return;

    const removed = state.appState.entries.splice(idx, 1)[0];
    persistCurrentDay();
    triggerRenderAll();
    showToast(`Removed entry: ${removed.categoryName} (${formatCurrency(removed.price)})`, 'info');
}

// ==================== CATEGORY MANAGEMENT ====================

export function openCategoryModal(categoryId = null) {
    const modal = document.getElementById('categoryModal');
    const titleEl = document.getElementById('categoryModalTitle');
    const idInput = document.getElementById('editCategoryId');
    const nameInput = document.getElementById('catNameInput');
    const priceInput = document.getElementById('catPriceInput');
    const capInput = document.getElementById('catCapacityInput');
    const updateWrap = document.getElementById('updateExistingPriceWrap');
    const updateCheck = document.getElementById('updateExistingPriceCheck');

    if (categoryId) {
        const cat = state.appState.categories.find(c => c.id === categoryId);
        if (!cat) return;
        titleEl.textContent = 'Edit Vehicle Category';
        idInput.value = cat.id;
        nameInput.value = cat.name;
        priceInput.value = cat.price;
        capInput.value = cat.capacity || '';
        state.selectedModalColor = cat.color || 'amber';
        if (cat.loads > 0) {
            updateWrap.classList.remove('hidden');
            updateCheck.checked = true;
        } else {
            updateWrap.classList.add('hidden');
        }
    } else {
        titleEl.textContent = 'Add Vehicle Category';
        idInput.value = '';
        nameInput.value = '';
        priceInput.value = '';
        capInput.value = '';
        state.selectedModalColor = 'amber';
        updateWrap.classList.add('hidden');
    }

    renderColorPicker();
    modal.classList.remove('hidden');
    setTimeout(() => nameInput.focus(), 50);
}

export function closeCategoryModal() {
    document.getElementById('categoryModal').classList.add('hidden');
}

export function renderColorPicker() {
    const group = document.getElementById('colorPickerGroup');
    group.innerHTML = Object.entries(COLOR_THEMES).map(([key, theme]) => {
        const isSelected = key === state.selectedModalColor;
        return `
            <button
                type="button"
                onclick="selectModalColor('${key}')"
                title="${theme.label}"
                class="w-8 h-8 rounded-full ${theme.dot} flex items-center justify-center transition cursor-pointer ${isSelected ? 'ring-2 ring-offset-2 ring-[#1C1917] scale-110' : 'opacity-75 hover:opacity-100'}"
            >
                ${isSelected ? '<svg class="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
            </button>
        `;
    }).join('');
}

export function selectModalColor(colorKey) {
    state.selectedModalColor = colorKey;
    renderColorPicker();
}

export function handleCategorySubmit(event) {
    event.preventDefault();
    const editId = document.getElementById('editCategoryId').value;
    const name = document.getElementById('catNameInput').value.trim();
    const price = parseFloat(document.getElementById('catPriceInput').value);
    const capacity = document.getElementById('catCapacityInput').value.trim();
    const updateExisting = document.getElementById('updateExistingPriceCheck').checked;

    if (!name || isNaN(price) || price < 0) {
        showToast('Please enter a valid vehicle name and load price.', 'error');
        return;
    }

    if (editId) {
        const cat = state.appState.categories.find(c => c.id === editId);
        if (cat) {
            cat.name = name;
            cat.price = price;
            cat.capacity = capacity;
            cat.color = state.selectedModalColor;

            state.appState.entries.forEach(entry => {
                if (entry.categoryId === editId) {
                    entry.categoryName = name;
                    if (updateExisting) {
                        entry.price = price;
                    }
                }
            });
            showToast(`Updated "${name}" (${formatCurrency(price)}/load)`, 'success');
        }
    } else {
        const newCat = {
            id: 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            name,
            price,
            capacity,
            color: state.selectedModalColor,
            loads: 0,
            subtotal: 0
        };
        state.appState.categories.push(newCat);
        showToast(`Added "${name}" (${formatCurrency(price)}/load)`, 'success');
    }

    persistGlobalSettings();
    persistCurrentDay();
    closeCategoryModal();
    triggerRenderAll();
}

export function confirmDeleteCategory(categoryId) {
    const cat = state.appState.categories.find(c => c.id === categoryId);
    if (!cat) return;

    const extraWarning = cat.loads > 0
        ? ` This will also clear its ${cat.loads} recorded load(s) (${formatCurrency(cat.subtotal)}) on ${state.activeDate}.`
        : '';

    openConfirmModal(
        `Delete "${cat.name}"?`,
        `Are you sure you want to remove this vehicle category?${extraWarning}`,
        () => {
            state.appState.categories = state.appState.categories.filter(c => c.id !== categoryId);
            state.appState.entries = state.appState.entries.filter(e => e.categoryId !== categoryId);
            persistGlobalSettings();
            persistCurrentDay();
            triggerRenderAll();
            showToast(`Deleted category "${cat.name}"`, 'info');
        }
    );
}

export function restoreDefaultCategories() {
    state.appState.categories = DEFAULT_CATEGORIES.map(c => ({ ...c, loads: 0, subtotal: 0 }));
    persistGlobalSettings();
    persistCurrentDay();
    triggerRenderAll();
    showToast('Default tipper & taurus categories restored.', 'success');
}

export function confirmClearDay() {
    openConfirmModal(
        `Clear Loads for ${state.activeDate}?`,
        'This will reset all load counters and trip entries for the selected date to 0. Your other saved days and vehicle categories will stay safe.',
        () => {
            state.appState.entries = [];
            persistCurrentDay();
            triggerRenderAll();
            showToast(`Counters cleared for ${state.activeDate}`, 'success');
        }
    );
}
