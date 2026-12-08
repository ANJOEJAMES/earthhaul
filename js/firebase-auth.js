import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getAuth,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithCustomToken,
    signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import {
    USER_FIREBASE_CONFIG,
    LS_FIREBASE_CONFIG_KEY,
    LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY
} from './constants.js';
import { state } from './state.js';
import {
    markFirebaseConfiguredForAccount,
    updateAuthConfigBanner,
    updateFooterCloudConfigVisibility,
    showAuthScreen,
    showAppShell,
    updateAccountHeaderUI,
    showToast,
    triggerRenderAll
} from './ui.js';
import {
    getClientEnvConfig,
    fetchRuntimeNetlifyEnvIfNeeded,
    verifyEnvCredentials,
    saveEnvSession,
    loadEnvSession,
    clearEnvSession
} from './env-auth.js';
import {
    loadLocalArchiveFromBrowser,
    migrateLocalDataIfCloudEmpty,
    detachFirestoreListeners,
    attachFirestoreListeners
} from './storage.js';

export function isValidConfigObject(cfg) {
    return Boolean(
        cfg &&
        typeof cfg === 'object' &&
        cfg.apiKey &&
        !String(cfg.apiKey).startsWith('PASTE_') &&
        cfg.projectId &&
        !String(cfg.projectId).startsWith('PASTE_')
    );
}

/**
 * Resolves Firebase config in priority order:
 * 1. Hardcoded USER_FIREBASE_CONFIG in code (if user replaced PASTE_* placeholders)
 * 2. Netlify / .env build-time or runtime firebaseConfig
 * 3. localStorage 'earthhaul_firebase_config' (entered via in-app modal)
 * 4. Environment __firebase_config (if running inside a hosted sandbox)
 */
export function resolveFirebaseConfig() {
    if (isValidConfigObject(USER_FIREBASE_CONFIG)) {
        state.activeConfigSource = 'code';
        return USER_FIREBASE_CONFIG;
    }

    const envCfg = getClientEnvConfig();
    if (isValidConfigObject(envCfg.firebaseConfig)) {
        state.activeConfigSource = 'netlify_env';
        return envCfg.firebaseConfig;
    }

    try {
        const savedRaw = localStorage.getItem(LS_FIREBASE_CONFIG_KEY);
        if (savedRaw) {
            const parsed = JSON.parse(savedRaw);
            if (isValidConfigObject(parsed)) {
                state.activeConfigSource = 'localStorage';
                return parsed;
            }
        }
    } catch (e) {
        console.warn('Could not read saved Firebase config from localStorage:', e);
    }

    if (typeof __firebase_config !== 'undefined' && __firebase_config) {
        try {
            const sandboxCfg = JSON.parse(__firebase_config);
            if (isValidConfigObject(sandboxCfg)) {
                state.activeConfigSource = 'env';
                return sandboxCfg;
            }
        } catch (e) {
            console.warn('Invalid __firebase_config:', e);
        }
    }

    state.activeConfigSource = 'none';
    return null;
}

export function enterEnvAuthenticatedSession(email, options = {}) {
    const { silent = false } = options;
    state.envSessionUser = { email: String(email || '').trim() };
    state.isLocalOfflineMode = false;
    saveEnvSession(state.envSessionUser.email);
    loadLocalArchiveFromBrowser();
    showAppShell();
    updateAccountHeaderUI();
    updateFooterCloudConfigVisibility();
    triggerRenderAll();
    if (!silent) {
        showToast(`Signed in as ${state.envSessionUser.email}`, 'success');
    }
}

export async function bootFirebase() {
    await fetchRuntimeNetlifyEnvIfNeeded();
    const cfg = resolveFirebaseConfig();
    updateAuthConfigBanner();
    updateFooterCloudConfigVisibility();

    if (!cfg) {
        const savedEnv = loadEnvSession();
        if (savedEnv && savedEnv.email) {
            enterEnvAuthenticatedSession(savedEnv.email, { silent: true });
            return;
        }
        showAuthScreen();
        return;
    }

    try {
        if (getApps().length > 0) {
            for (const existingApp of getApps()) {
                await deleteApp(existingApp);
            }
        }

        state.fbApp = initializeApp(cfg);
        state.auth = getAuth(state.fbApp);
        state.db = getFirestore(state.fbApp);

        if (state.activeConfigSource === 'env' && typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(state.auth, __initial_auth_token);
        }

        onAuthStateChanged(state.auth, async (user) => {
            if (user) {
                state.currentUser = user;
                state.envSessionUser = null;
                clearEnvSession();
                state.isLocalOfflineMode = false;
                markFirebaseConfiguredForAccount(user.email || user.uid);
                showAppShell();
                updateAccountHeaderUI();
                updateFooterCloudConfigVisibility();
                await migrateLocalDataIfCloudEmpty(user.uid);
                attachFirestoreListeners(user.uid);
            } else {
                state.currentUser = null;
                detachFirestoreListeners();
                const savedEnv = loadEnvSession();
                if (savedEnv && savedEnv.email) {
                    enterEnvAuthenticatedSession(savedEnv.email, { silent: true });
                } else if (!state.isLocalOfflineMode) {
                    showAuthScreen();
                }
            }
        });
    } catch (err) {
        console.error('Firebase boot error:', err);
        const savedEnv = loadEnvSession();
        if (savedEnv && savedEnv.email) {
            enterEnvAuthenticatedSession(savedEnv.email, { silent: true });
        } else {
            showAuthAlert('Could not initialize Firebase with the provided keys. Check your config and try again.', 'error', true);
            showAuthScreen();
        }
    }
}

export function switchAuthMode(mode) {
    state.authMode = mode;
    const signInTab = document.getElementById('authTabSignIn');
    const signUpTab = document.getElementById('authTabSignUp');
    const submitBtn = document.getElementById('authSubmitBtn');
    const forgotBtn = document.getElementById('forgotPasswordBtn');

    hideAuthAlert();

    if (mode === 'signin') {
        signInTab.className = 'py-2 rounded-lg text-sm font-bold bg-white text-[#1C1917] shadow-2xs transition cursor-pointer';
        signUpTab.className = 'py-2 rounded-lg text-sm font-semibold text-stone-500 hover:text-[#1C1917] transition cursor-pointer';
        submitBtn.textContent = 'Sign In';
        forgotBtn.classList.remove('hidden');
    } else {
        signUpTab.className = 'py-2 rounded-lg text-sm font-bold bg-white text-[#1C1917] shadow-2xs transition cursor-pointer';
        signInTab.className = 'py-2 rounded-lg text-sm font-semibold text-stone-500 hover:text-[#1C1917] transition cursor-pointer';
        submitBtn.textContent = 'Create Cloud Account';
        forgotBtn.classList.add('hidden');
    }
}

export function showAuthAlert(message, type = 'error', showConfigureButton = false) {
    const box = document.getElementById('authAlertBox');
    box.textContent = '';

    const textEl = document.createElement('span');
    textEl.textContent = message;
    box.appendChild(textEl);

    if (showConfigureButton) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Configure Firebase Keys';
        btn.className = 'mt-2 inline-block bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 font-semibold px-2.5 py-1 rounded-lg transition cursor-pointer';
        btn.onclick = () => openFirebaseConfigModal();
        box.appendChild(document.createElement('br'));
        box.appendChild(btn);
    }

    box.classList.remove('hidden');
    if (type === 'success') {
        box.className = 'rounded-xl p-3 text-xs font-medium border bg-emerald-50 border-emerald-200 text-emerald-900';
    } else {
        box.className = 'rounded-xl p-3 text-xs font-medium border bg-rose-50 border-rose-200 text-rose-900';
    }
}

export function hideAuthAlert() {
    document.getElementById('authAlertBox').classList.add('hidden');
}

export function formatFirebaseAuthError(err) {
    const code = err && err.code ? err.code : '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        return 'Incorrect email or password. Please try again or click "Forgot Password?".';
    }
    if (code === 'auth/email-already-in-use') {
        return 'An account with this email already exists. Switch to "Sign In" instead.';
    }
    if (code === 'auth/weak-password') {
        return 'Password is too weak. Please enter at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
        return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user') {
        return 'Google sign-in popup was closed before completing.';
    }
    if (code === 'auth/operation-not-allowed') {
        return 'This sign-in provider is not enabled in your Firebase Console Authentication settings.';
    }
    return err.message || 'Authentication failed. Please check your Firebase configuration.';
}

export async function handleEmailAuthSubmit(event) {
    event.preventDefault();
    hideAuthAlert();

    const email = document.getElementById('authEmailInput').value.trim();
    const password = document.getElementById('authPasswordInput').value;
    const submitBtn = document.getElementById('authSubmitBtn');
    const originalLabel = submitBtn.textContent;

    try {
        submitBtn.disabled = true;
        submitBtn.textContent = state.authMode === 'signin' ? 'Signing in...' : 'Creating account...';

        if (state.authMode === 'signin') {
            const envCheck = await verifyEnvCredentials(email, password);

            if (state.auth) {
                try {
                    await signInWithEmailAndPassword(state.auth, email, password);
                    markFirebaseConfiguredForAccount(email);
                    showToast('Signed in! Syncing your cloud days...', 'success');
                    return;
                } catch (fbErr) {
                    const code = fbErr && fbErr.code ? fbErr.code : '';
                    const canProvisionEnvUser = envCheck.ok && (
                        code === 'auth/user-not-found' ||
                        code === 'auth/invalid-credential'
                    );

                    if (canProvisionEnvUser) {
                        try {
                            await createUserWithEmailAndPassword(state.auth, email, password);
                            markFirebaseConfiguredForAccount(email);
                            showToast('Signed in & connected to cloud!', 'success');
                            return;
                        } catch (createErr) {
                            enterEnvAuthenticatedSession(envCheck.email || email);
                            return;
                        }
                    }

                    if (envCheck.ok) {
                        enterEnvAuthenticatedSession(envCheck.email || email);
                        return;
                    }

                    throw fbErr;
                }
            }

            if (envCheck.ok) {
                enterEnvAuthenticatedSession(envCheck.email || email);
                return;
            }

            showAuthAlert('Incorrect email/username or password.', 'error');
            return;
        }

        if (!state.auth) {
            showAuthAlert('Creating a new cloud account requires Firebase project keys.', 'error', true);
            return;
        }

        await createUserWithEmailAndPassword(state.auth, email, password);
        markFirebaseConfiguredForAccount(email);
        showToast('Account created! Your daily JSON records will sync automatically.', 'success');
    } catch (err) {
        console.error('Email auth error:', err);
        showAuthAlert(formatFirebaseAuthError(err), 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
    }
}

export async function handlePasswordReset() {
    hideAuthAlert();
    if (!state.auth) {
        showAuthAlert('Password reset emails require Firebase project keys.', 'error', true);
        return;
    }

    const email = document.getElementById('authEmailInput').value.trim();
    if (!email) {
        showAuthAlert('Enter your email address in the box above, then click "Forgot Password?".', 'error');
        document.getElementById('authEmailInput').focus();
        return;
    }

    try {
        await sendPasswordResetEmail(state.auth, email);
        showAuthAlert(`Password reset email sent to ${email}. Check your inbox.`, 'success');
    } catch (err) {
        console.error('Password reset error:', err);
        showAuthAlert(formatFirebaseAuthError(err), 'error');
    }
}

export async function handleGoogleSignIn() {
    hideAuthAlert();
    if (!state.auth) {
        showAuthAlert('Google Sign-In requires Firebase project keys once.', 'error', true);
        return;
    }

    try {
        const provider = new GoogleAuthProvider();
        const result = await signInWithPopup(state.auth, provider);
        if (result && result.user) {
            markFirebaseConfiguredForAccount(result.user.email || result.user.uid);
        }
        showToast('Signed in with Google!', 'success');
    } catch (err) {
        console.error('Google sign-in error:', err);
        showAuthAlert(formatFirebaseAuthError(err), 'error');
    }
}

export async function handleSignOutOrLogin() {
    clearEnvSession();
    state.envSessionUser = null;
    if (state.currentUser && state.auth && !state.isLocalOfflineMode) {
        try {
            await signOut(state.auth);
            showToast('Signed out of cloud account.', 'info');
        } catch (err) {
            console.error('Sign out error:', err);
            showToast('Error signing out.', 'error');
        }
    } else {
        state.isLocalOfflineMode = false;
        showAuthScreen();
        showToast('Signed out.', 'info');
    }
}

export function enterLocalOfflineMode() {
    clearEnvSession();
    state.envSessionUser = null;
    state.isLocalOfflineMode = true;
    loadLocalArchiveFromBrowser();
    showAppShell();
    updateAccountHeaderUI();
    triggerRenderAll();
    showToast('Running in Local Offline Mode (saved in this browser).', 'info');
}

// ==================== IN-APP FIREBASE CONFIG MODAL ====================

export function openFirebaseConfigModal() {
    const cfg = resolveFirebaseConfig() || {};
    document.getElementById('fbPasteRawInput').value = '';
    document.getElementById('fbApiKey').value = cfg.apiKey && !cfg.apiKey.startsWith('PASTE_') ? cfg.apiKey : '';
    document.getElementById('fbAuthDomain').value = cfg.authDomain && !cfg.authDomain.startsWith('PASTE_') ? cfg.authDomain : '';
    document.getElementById('fbProjectId').value = cfg.projectId && !cfg.projectId.startsWith('PASTE_') ? cfg.projectId : '';
    document.getElementById('fbStorageBucket').value = cfg.storageBucket && !cfg.storageBucket.startsWith('PASTE_') ? cfg.storageBucket : '';
    document.getElementById('fbMessagingSenderId').value = cfg.messagingSenderId && !cfg.messagingSenderId.startsWith('PASTE_') ? cfg.messagingSenderId : '';
    document.getElementById('fbAppId').value = cfg.appId && !cfg.appId.startsWith('PASTE_') ? cfg.appId : '';
    document.getElementById('firebaseConfigModal').classList.remove('hidden');
}

export function closeFirebaseConfigModal() {
    document.getElementById('firebaseConfigModal').classList.add('hidden');
}

export function parsePastedFirebaseSnippet(rawText) {
    if (!rawText) return;
    const keys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
    const fieldIds = {
        apiKey: 'fbApiKey',
        authDomain: 'fbAuthDomain',
        projectId: 'fbProjectId',
        storageBucket: 'fbStorageBucket',
        messagingSenderId: 'fbMessagingSenderId',
        appId: 'fbAppId'
    };

    keys.forEach(key => {
        const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
        const match = rawText.match(regex);
        if (match && match[1]) {
            document.getElementById(fieldIds[key]).value = match[1].trim();
        }
    });
}

export async function handleSaveFirebaseConfig(event) {
    event.preventDefault();
    const cfg = {
        apiKey: document.getElementById('fbApiKey').value.trim(),
        authDomain: document.getElementById('fbAuthDomain').value.trim(),
        projectId: document.getElementById('fbProjectId').value.trim(),
        storageBucket: document.getElementById('fbStorageBucket').value.trim(),
        messagingSenderId: document.getElementById('fbMessagingSenderId').value.trim(),
        appId: document.getElementById('fbAppId').value.trim()
    };

    if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId || !cfg.appId) {
        showToast('Please enter at least apiKey, authDomain, projectId, and appId.', 'error');
        return;
    }

    try {
        localStorage.setItem(LS_FIREBASE_CONFIG_KEY, JSON.stringify(cfg));
        if (state.envSessionUser && state.envSessionUser.email) {
            markFirebaseConfiguredForAccount(state.envSessionUser.email);
        }
        closeFirebaseConfigModal();
        hideAuthAlert();
        showToast('Firebase keys saved! Connecting...', 'success');
        await bootFirebase();
    } catch (err) {
        console.error('Error saving Firebase config:', err);
        showToast('Could not save Firebase config.', 'error');
    }
}

export async function clearSavedFirebaseConfig() {
    localStorage.removeItem(LS_FIREBASE_CONFIG_KEY);
    localStorage.removeItem(LS_FIREBASE_CONFIGURED_ACCOUNTS_KEY);
    state.auth = null;
    state.db = null;
    state.fbApp = null;
    closeFirebaseConfigModal();
    await bootFirebase();
    showToast('Cleared browser-saved Firebase keys.', 'info');
}
