import { LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY } from './constants.js';
import { state } from './state.js';

let renderAllHandler = () => {};
let renderHistoryHandler = () => {};

export function setRenderAllHandler(fn) {
    renderAllHandler = typeof fn === 'function' ? fn : () => {};
}

export function setHistoryRenderHandler(fn) {
    renderHistoryHandler = typeof fn === 'function' ? fn : () => {};
}

export function triggerRenderAll() {
    renderAllHandler();
}

export function triggerHistoryRender() {
    renderHistoryHandler();
}

export function markFirebaseConfiguredForAccount(accountKey) {
    const normalized = String(accountKey || '').trim().toLowerCase();
    if (!normalized) return;
    try {
        const raw = localStorage.getItem(LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY);
        const accounts = raw ? JSON.parse(raw) : [];
        if (Array.isArray(accounts) && !accounts.includes(normalized)) {
            accounts.push(normalized);
            localStorage.setItem(LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY, JSON.stringify(accounts));
        }
    } catch (e) {
        console.warn('Could not record Firebase configured account:', e);
    }
}

export function hasAnyConfiguredFirebaseAccount() {
    try {
        const raw = localStorage.getItem(LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY);
        const accounts = raw ? JSON.parse(raw) : [];
        return Array.isArray(accounts) && accounts.length > 0;
    } catch (e) {
        return false;
    }
}

export function updateAuthConfigBanner() {
    const notice = document.getElementById('authConfigNotice');
    if (!notice) return;
    // Never prompt for Firebase configuration before signing in,
    // and never ask again once Firebase is configured for an email or Google Sign-In.
    notice.classList.add('hidden');
}

export function updateFooterCloudConfigVisibility() {
    const wrap = document.getElementById('footerCloudConfigWrap');
    if (!wrap) return;
    const isConfigured = state.activeConfigSource !== 'none' || hasAnyConfiguredFirebaseAccount();
    if (isConfigured) {
        wrap.classList.add('hidden');
    } else {
        wrap.classList.remove('hidden');
    }
}

export function showAuthScreen() {
    document.getElementById('authScreen').classList.remove('hidden');
    document.getElementById('appShell').classList.add('hidden');
    updateAuthConfigBanner();
}

export function showAppShell() {
    document.getElementById('authScreen').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    updateFooterCloudConfigVisibility();
    triggerRenderAll();
}

export function setSyncStatus(syncState, text) {
    const dot = document.getElementById('syncStatusDot');
    const label = document.getElementById('syncStatusText');
    if (!dot || !label) return;

    label.textContent = text;
    if (syncState === 'synced') {
        dot.className = 'w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400';
    } else if (syncState === 'syncing') {
        dot.className = 'w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-400 animate-pulse';
    } else if (syncState === 'error') {
        dot.className = 'w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-400';
    } else {
        dot.className = 'w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-stone-400';
    }
}

export function updateAccountHeaderUI() {
    const badges = [
        document.getElementById('userAccountBadge'),
        document.getElementById('userAccountBadgeDesktop')
    ].filter(Boolean);
    const btns = [
        document.getElementById('headerSignOutBtn'),
        document.getElementById('headerSignOutBtnDesktop')
    ].filter(Boolean);

    let text = 'Local Offline Mode';
    let title = 'Saved only in this browser';
    let btnLabel = 'Sign In / Cloud';

    if (state.currentUser && !state.isLocalOfflineMode) {
        text = state.currentUser.displayName || state.currentUser.email || `User (${state.currentUser.uid.slice(0, 8)}...)`;
        title = state.currentUser.email || state.currentUser.uid;
        btnLabel = 'Sign Out';
        setSyncStatus('synced', 'Cloud Synced');
    } else if (state.envSessionUser && !state.isLocalOfflineMode) {
        text = state.envSessionUser.email;
        title = `Signed in (${state.envSessionUser.email})`;
        btnLabel = 'Sign Out';
        setSyncStatus('synced', 'Signed In');
    } else {
        setSyncStatus('offline', 'Offline');
    }

    badges.forEach(badge => {
        badge.textContent = text;
        badge.title = title;
    });
    btns.forEach(btn => {
        btn.textContent = btnLabel;
    });
}

export function copyTextToClipboard(text, successMsg) {
    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) {
            showToast(successMsg || 'Copied to clipboard!', 'success');
        } else {
            showToast('Could not copy automatically.', 'error');
        }
    } catch (err) {
        console.error('Clipboard copy failed:', err);
        showToast('Clipboard copy is unavailable.', 'error');
    }
}

export function openConfirmModal(title, message, onConfirm) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    state.pendingConfirmCallback = onConfirm;

    const btn = document.getElementById('confirmActionBtn');
    btn.onclick = () => {
        const cb = state.pendingConfirmCallback;
        closeConfirmModal();
        if (typeof cb === 'function') cb();
    };

    document.getElementById('confirmModal').classList.remove('hidden');
}

export function closeConfirmModal() {
    document.getElementById('confirmModal').classList.add('hidden');
    state.pendingConfirmCallback = null;
}

export function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');

    const styles = {
        success: 'bg-[#1C1917] text-white border-l-4 border-emerald-400',
        error:   'bg-rose-950 text-rose-50 border-l-4 border-rose-400',
        info:    'bg-stone-800 text-stone-100 border-l-4 border-amber-400'
    };

    toast.className = `pointer-events-auto rounded-xl px-4 py-3 text-xs sm:text-sm font-medium shadow-lg transition-all duration-300 opacity-0 translate-y-2 ${styles[type] || styles.info}`;
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.remove('opacity-0', 'translate-y-2');
    });

    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, 2800);
}
