// =========================================================================
// 1. PASTE YOUR FIREBASE PROJECT CONFIG KEYS BELOW (OR USE IN-APP MODAL / .ENV)
// =========================================================================
export const USER_FIREBASE_CONFIG = {
    apiKey: "PASTE_API_KEY",
    authDomain: "PASTE_AUTH_DOMAIN",
    projectId: "PASTE_PROJECT_ID",
    storageBucket: "PASTE_STORAGE_BUCKET",
    messagingSenderId: "PASTE_MESSAGING_SENDER_ID",
    appId: "PASTE_APP_ID"
};

// Storage keys for browser-configured Firebase keys, env session, & local offline backup
export const LS_FIREBASE_CONFIG_KEY = 'earthhaul_firebase_config';
export const LS_LOCAL_ARCHIVE_KEY = 'earthhaul_local_archive_v2';
export const LS_ENV_SESSION_KEY = 'earthhaul_env_session_v1';
export const LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY = 'earthhaul_firebase_configured_accounts_v1';

// ==================== DESIGN & DEFAULT VEHICLE CONFIG ====================
export const COLOR_THEMES = {
    amber:   { label: 'Amber',   badge: 'bg-amber-100 text-amber-900 border-amber-300',       dot: 'bg-amber-600',   btn: 'bg-amber-600 hover:bg-amber-700 text-white' },
    emerald: { label: 'Emerald', badge: 'bg-emerald-100 text-emerald-900 border-emerald-300', dot: 'bg-emerald-700', btn: 'bg-[#15803D] hover:bg-emerald-800 text-white' },
    blue:    { label: 'Blue',    badge: 'bg-blue-100 text-blue-900 border-blue-300',          dot: 'bg-blue-600',    btn: 'bg-blue-700 hover:bg-blue-800 text-white' },
    orange:  { label: 'Orange',  badge: 'bg-orange-100 text-orange-900 border-orange-300',    dot: 'bg-orange-600',  btn: 'bg-orange-600 hover:bg-orange-700 text-white' },
    indigo:  { label: 'Indigo',  badge: 'bg-indigo-100 text-indigo-900 border-indigo-300',    dot: 'bg-indigo-600',  btn: 'bg-indigo-700 hover:bg-indigo-800 text-white' },
    stone:   { label: 'Stone',   badge: 'bg-stone-200 text-stone-900 border-stone-300',       dot: 'bg-stone-700',   btn: 'bg-[#1C1917] hover:bg-stone-800 text-white' }
};

export const DEFAULT_CATEGORIES = [
    { id: 'cat_mini_tipper', name: 'Mini Tipper',     price: 1200, capacity: 'Small Load',  color: 'amber'   },
    { id: 'cat_6w_tipper',   name: '6-Wheel Tipper',  price: 2500, capacity: 'Standard',    color: 'orange'  },
    { id: 'cat_10w_taurus',  name: '10-Wheel Taurus', price: 4200, capacity: 'Heavy Load',  color: 'blue'    },
    { id: 'cat_12w_taurus',  name: '12-Wheel Taurus', price: 5000, capacity: 'Extra Heavy', color: 'emerald' }
];
