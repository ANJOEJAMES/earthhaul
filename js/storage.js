import {
    doc,
    getDoc,
    getDocs,
    setDoc,
    deleteDoc,
    onSnapshot,
    collection
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import { LS_LOCAL_ARCHIVE_KEY } from './constants.js';
import { state, createDayState, recalculateDayTotals } from './state.js';
import { setSyncStatus, showToast, triggerRenderAll, triggerHistoryRender } from './ui.js';

/**
 * Resolves Firestore document and collection references based on the active Firebase environment:
 * - Preview sandbox ('env'): uses /artifacts/{appId}/users/{uid}/... to satisfy sandbox security rules.
 * - User's own Firebase project ('code' | 'netlify_env' | 'localStorage'): uses /users/{uid}/...
 */
export function getEnvAppId() {
    return typeof __app_id !== 'undefined' && __app_id ? __app_id : 'default-app-id';
}

export function getSettingsDocRef(uid) {
    if (state.activeConfigSource === 'env') {
        return doc(state.db, 'artifacts', getEnvAppId(), 'users', uid, 'meta', 'settings');
    }
    return doc(state.db, 'users', uid, 'meta', 'settings');
}

export function getDaysCollectionRef(uid) {
    if (state.activeConfigSource === 'env') {
        return collection(state.db, 'artifacts', getEnvAppId(), 'users', uid, 'days');
    }
    return collection(state.db, 'users', uid, 'days');
}

export function getDayDocRef(uid, dateKey) {
    if (state.activeConfigSource === 'env') {
        return doc(state.db, 'artifacts', getEnvAppId(), 'users', uid, 'days', dateKey);
    }
    return doc(state.db, 'users', uid, 'days', dateKey);
}

export function loadLocalArchiveFromBrowser() {
    try {
        const raw = localStorage.getItem(LS_LOCAL_ARCHIVE_KEY);
        if (!raw) {
            state.daysStore = {};
            state.appState = createDayState(state.activeDate);
            return;
        }
        const parsed = JSON.parse(raw);
        if (parsed.settings && Array.isArray(parsed.settings.categories)) {
            state.globalSettings = {
                siteName: parsed.settings.siteName || 'Main Excavation Site',
                categories: parsed.settings.categories
            };
        }
        state.daysStore = {};
        if (parsed.days && typeof parsed.days === 'object') {
            Object.entries(parsed.days).forEach(([dateKey, dayObj]) => {
                state.daysStore[dateKey] = recalculateDayTotals({ ...dayObj, date: dateKey });
            });
        }
        state.appState = state.daysStore[state.activeDate]
            ? JSON.parse(JSON.stringify(state.daysStore[state.activeDate]))
            : createDayState(state.activeDate);
    } catch (e) {
        console.warn('Could not load local archive:', e);
        state.daysStore = {};
        state.appState = createDayState(state.activeDate);
    }
}

export function saveLocalArchiveToBrowser() {
    try {
        const payload = {
            settings: state.globalSettings,
            days: state.daysStore
        };
        localStorage.setItem(LS_LOCAL_ARCHIVE_KEY, JSON.stringify(payload));
    } catch (e) {
        console.warn('Could not persist local archive:', e);
    }
}

/**
 * When a user signs in for the first time after using Local Mode,
 * automatically migrate any existing local days/categories into Firestore if their cloud account is empty.
 */
export async function migrateLocalDataIfCloudEmpty(uid) {
    if (!state.db || !uid) return;
    try {
        const rawLocal = localStorage.getItem(LS_LOCAL_ARCHIVE_KEY);
        if (!rawLocal) return;

        const localParsed = JSON.parse(rawLocal);
        const localDays = localParsed && localParsed.days ? Object.keys(localParsed.days) : [];
        const hasCustomLocalSettings = localParsed && localParsed.settings && Array.isArray(localParsed.settings.categories);

        if (localDays.length === 0 && !hasCustomLocalSettings) return;

        const existingDaysSnap = await getDocs(getDaysCollectionRef(uid));
        const existingSettingsSnap = await getDoc(getSettingsDocRef(uid));

        if (existingDaysSnap.empty && !existingSettingsSnap.exists()) {
            setSyncStatus('syncing', 'Migrating local data...');
            if (hasCustomLocalSettings) {
                await setDoc(getSettingsDocRef(uid), localParsed.settings);
            }
            for (const dateKey of localDays) {
                const normalized = recalculateDayTotals({ ...localParsed.days[dateKey], date: dateKey });
                await setDoc(getDayDocRef(uid, dateKey), normalized);
            }
            if (localDays.length > 0) {
                showToast(`Migrated ${localDays.length} local day(s) to your Cloud account!`, 'success');
            }
        }
    } catch (err) {
        console.warn('Local-to-cloud migration skipped:', err.message || err);
    }
}

export function handleFirestorePermissionFallback(err) {
    const isPermissionErr = err && (err.code === 'permission-denied' || String(err.message || '').includes('Missing or insufficient permissions'));
    if (isPermissionErr) {
        setSyncStatus('error', 'Rules Needed (Saved Locally)');
        if (Object.keys(state.daysStore).length === 0) {
            loadLocalArchiveFromBrowser();
            triggerRenderAll();
        }
        if (!state.permissionErrorNotified) {
            state.permissionErrorNotified = true;
            showToast('Firestore permission denied. Data is saving locally—publish your Firestore security rules in Firebase Console to enable cloud sync.', 'error');
        }
    } else {
        setSyncStatus('error', 'Sync Error');
    }
}

export function detachFirestoreListeners() {
    if (typeof state.unsubSettings === 'function') {
        state.unsubSettings();
        state.unsubSettings = null;
    }
    if (typeof state.unsubDays === 'function') {
        state.unsubDays();
        state.unsubDays = null;
    }
}

/**
 * Subscribes to Firestore settings and daily JSON records
 * for real-time cross-device updates.
 */
export function attachFirestoreListeners(uid) {
    detachFirestoreListeners();
    if (!state.db || !uid) return;

    state.permissionErrorNotified = false;
    setSyncStatus('syncing', 'Syncing...');

    const settingsDocRef = getSettingsDocRef(uid);
    state.unsubSettings = onSnapshot(
        settingsDocRef,
        (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                if (data && Array.isArray(data.categories)) {
                    state.globalSettings = {
                        siteName: data.siteName || 'Main Excavation Site',
                        categories: data.categories.map(c => ({
                            id: c.id,
                            name: c.name,
                            price: Number(c.price) || 0,
                            capacity: c.capacity || '',
                            color: c.color || 'amber'
                        }))
                    };
                    if (!state.daysStore[state.activeDate]) {
                        state.appState = createDayState(state.activeDate);
                        triggerRenderAll();
                    }
                }
            }
        },
        (err) => {
            console.warn('Firestore settings listener error:', err);
            handleFirestorePermissionFallback(err);
        }
    );

    const daysColRef = getDaysCollectionRef(uid);
    state.unsubDays = onSnapshot(
        daysColRef,
        (querySnap) => {
            const nextStore = {};
            querySnap.forEach(dSnap => {
                const data = dSnap.data();
                const dateKey = data.date || dSnap.id;
                nextStore[dateKey] = recalculateDayTotals({
                    date: dateKey,
                    siteName: data.siteName || state.globalSettings.siteName || 'Main Excavation Site',
                    currency: data.currency || '₹',
                    categories: Array.isArray(data.categories) ? data.categories : [],
                    entries: Array.isArray(data.entries) ? data.entries : (Array.isArray(data.logs) ? data.logs : []),
                    totals: data.totals || {},
                    updatedAt: data.updatedAt || new Date().toISOString()
                });
            });

            state.daysStore = nextStore;
            if (state.daysStore[state.activeDate]) {
                state.appState = JSON.parse(JSON.stringify(state.daysStore[state.activeDate]));
            } else {
                state.appState = createDayState(state.activeDate);
            }

            saveLocalArchiveToBrowser();
            setSyncStatus('synced', 'Cloud Synced');
            triggerRenderAll();
        },
        (err) => {
            console.warn('Firestore days listener error:', err);
            handleFirestorePermissionFallback(err);
        }
    );
}

/**
 * Saves the current day's complete JSON document to Firestore
 * and mirrors it to localStorage as a safety backup.
 */
export async function persistCurrentDay() {
    recalculateDayTotals(state.appState);
    state.appState.date = state.activeDate;
    state.daysStore[state.activeDate] = JSON.parse(JSON.stringify(state.appState));
    saveLocalArchiveToBrowser();

    if (state.isLocalOfflineMode || !state.currentUser || !state.db) {
        return;
    }

    try {
        setSyncStatus('syncing', 'Syncing...');
        const dayRef = getDayDocRef(state.currentUser.uid, state.activeDate);
        await setDoc(dayRef, JSON.parse(JSON.stringify(state.appState)));
        setSyncStatus('synced', 'Cloud Synced');
    } catch (err) {
        console.warn('Error saving day to Firestore:', err);
        handleFirestorePermissionFallback(err);
    }
}

/**
 * Saves global vehicle categories & site name to Firestore
 * and mirrors them to localStorage as a safety backup.
 */
export async function persistGlobalSettings() {
    state.globalSettings = {
        siteName: state.appState.siteName || 'Main Excavation Site',
        categories: state.appState.categories.map(c => ({
            id: c.id,
            name: c.name,
            price: Number(c.price) || 0,
            capacity: c.capacity || '',
            color: c.color || 'amber'
        }))
    };
    saveLocalArchiveToBrowser();

    if (state.isLocalOfflineMode || !state.currentUser || !state.db) {
        return;
    }

    try {
        const settingsRef = getSettingsDocRef(state.currentUser.uid);
        await setDoc(settingsRef, state.globalSettings);
    } catch (err) {
        console.warn('Error saving settings to Firestore:', err);
    }
}

export async function deleteDayRecord(dateKey) {
    delete state.daysStore[dateKey];
    if (dateKey === state.activeDate) {
        state.appState = createDayState(state.activeDate);
    }
    saveLocalArchiveToBrowser();
    triggerRenderAll();
    triggerHistoryRender();

    if (state.isLocalOfflineMode || !state.currentUser || !state.db) {
        return;
    }

    try {
        setSyncStatus('syncing', 'Deleting...');
        await deleteDoc(getDayDocRef(state.currentUser.uid, dateKey));
        setSyncStatus('synced', 'Cloud Synced');
    } catch (err) {
        console.warn('Error deleting day from Firestore:', err);
        handleFirestorePermissionFallback(err);
    }
}
