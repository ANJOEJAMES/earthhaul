import { DEFAULT_CATEGORIES } from './constants.js';
import { getTodayIsoDate } from './utils.js';

const initialDate = getTodayIsoDate();

export const state = {
    // Firebase & auth runtime handles
    fbApp: null,
    auth: null,
    db: null,
    currentUser: null,
    envSessionUser: null,
    isLocalOfflineMode: false,
    activeConfigSource: 'none', // 'code' | 'netlify_env' | 'localStorage' | 'env' | 'none'
    runtimeNetlifyEnv: null,
    unsubSettings: null,
    unsubDays: null,
    permissionErrorNotified: false,

    // Multi-day JSON state
    globalSettings: {
        siteName: 'Main Excavation Site',
        categories: DEFAULT_CATEGORIES.map(c => ({ ...c }))
    },
    daysStore: {},
    activeDate: initialDate,
    appState: null,

    // UI control state
    authMode: 'signin', // 'signin' | 'signup'
    selectedModalColor: 'amber',
    activeSideTab: 'logs',
    jsonPreviewScope: 'day',
    pendingConfirmCallback: null,
    siteSaveDebounce: null
};

/**
 * Recalculates per-category counts, subtotals, vehicle-number summaries, and day totals
 * so the daily JSON record is always 100% consistent.
 */
export function recalculateDayTotals(dayObj) {
    if (!dayObj || !Array.isArray(dayObj.categories)) return dayObj;
    if (!Array.isArray(dayObj.entries)) {
        dayObj.entries = Array.isArray(dayObj.logs) ? dayObj.logs : [];
    }
    delete dayObj.logs;

    const catMap = {};
    const byCategory = {};
    const byVehicleNumber = {};

    dayObj.categories.forEach(cat => {
        cat.loads = 0;
        cat.subtotal = 0;
        catMap[cat.id] = cat;
        byCategory[cat.id] = {
            name: cat.name,
            price: Number(cat.price) || 0,
            loads: 0,
            amount: 0
        };
    });

    let totalLoads = 0;
    let totalAmount = 0;

    dayObj.entries.forEach(entry => {
        const price = Number(entry.price) || 0;
        totalLoads += 1;
        totalAmount += price;

        if (catMap[entry.categoryId]) {
            catMap[entry.categoryId].loads += 1;
            catMap[entry.categoryId].subtotal += price;
            byCategory[entry.categoryId].loads += 1;
            byCategory[entry.categoryId].amount += price;
        }

        const reg = (entry.vehicleNumber || '').trim().toUpperCase();
        if (reg) {
            if (!byVehicleNumber[reg]) {
                byVehicleNumber[reg] = { loads: 0, amount: 0, types: [] };
            }
            byVehicleNumber[reg].loads += 1;
            byVehicleNumber[reg].amount += price;
            if (!byVehicleNumber[reg].types.includes(entry.categoryName)) {
                byVehicleNumber[reg].types.push(entry.categoryName);
            }
        }
    });

    dayObj.currency = '₹';
    dayObj.totals = {
        totalLoads,
        totalAmount,
        byCategory,
        byVehicleNumber
    };
    dayObj.updatedAt = new Date().toISOString();
    return dayObj;
}

/**
 * Creates a clean daily JSON record matching the exact schema:
 * { date, currency, categories, entries, totals: { totalLoads, totalAmount, byCategory, byVehicleNumber }, updatedAt }
 */
export function createDayState(dateStr) {
    return recalculateDayTotals({
        date: dateStr,
        siteName: state.globalSettings.siteName || 'Main Excavation Site',
        currency: '₹',
        categories: state.globalSettings.categories.map(c => ({
            id: c.id,
            name: c.name,
            price: Number(c.price) || 0,
            capacity: c.capacity || '',
            color: c.color || 'amber',
            loads: 0,
            subtotal: 0
        })),
        entries: [],
        totals: {
            totalLoads: 0,
            totalAmount: 0,
            byCategory: {},
            byVehicleNumber: {}
        },
        updatedAt: new Date().toISOString()
    });
}

export function buildMasterAllDaysJson() {
    const sortedDates = Object.keys(state.daysStore).sort((a, b) => b.localeCompare(a));
    let totalLoadsAllDays = 0;
    let totalAmountAllDays = 0;
    const daysMap = {};

    sortedDates.forEach(dateKey => {
        const record = recalculateDayTotals(state.daysStore[dateKey]);
        daysMap[dateKey] = record;
        totalLoadsAllDays += record.totals.totalLoads;
        totalAmountAllDays += record.totals.totalAmount;
    });

    return {
        app: 'EarthHaul Soil Load Counter — Multi-Day Archive',
        exportedAt: new Date().toISOString(),
        totalDays: sortedDates.length,
        grandTotals: {
            totalLoads: totalLoadsAllDays,
            totalAmount: totalAmountAllDays
        },
        days: daysMap
    };
}

export function getVehicleNumberBreakdown() {
    const byVeh = state.appState.totals.byVehicleNumber || {};
    return Object.entries(byVeh)
        .map(([reg, data]) => ({
            vehicleNumber: reg,
            loads: data.loads,
            amount: data.amount,
            typesList: (data.types || []).join(', ')
        }))
        .sort((a, b) => b.loads - a.loads);
}

export function normalizeImportedDay(parsed, fallbackDate) {
    const rawEntries = Array.isArray(parsed.entries)
        ? parsed.entries
        : (Array.isArray(parsed.logs) ? parsed.logs : []);

    const entries = [...rawEntries];
    if (entries.length === 0 && Array.isArray(parsed.categories)) {
        parsed.categories.forEach(cat => {
            const count = Math.max(0, parseInt(cat.loads, 10) || 0);
            for (let i = 0; i < count; i++) {
                entries.push({
                    id: 'load_imp_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 5),
                    categoryId: cat.id,
                    categoryName: cat.name,
                    price: Number(cat.price) || 0,
                    vehicleNumber: '',
                    timestamp: new Date().toISOString()
                });
            }
        });
    }

    return recalculateDayTotals({
        date: parsed.date || fallbackDate || getTodayIsoDate(),
        siteName: parsed.siteName || state.globalSettings.siteName || 'Imported Site',
        currency: '₹',
        categories: parsed.categories || [],
        entries,
        totals: parsed.totals || {},
        updatedAt: new Date().toISOString()
    });
}

state.appState = createDayState(state.activeDate);
