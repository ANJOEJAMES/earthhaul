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

state.appState = createDayState(state.activeDate);
