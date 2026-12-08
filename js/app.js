import { state } from './state.js';
import { setRenderAllHandler, setHistoryRenderHandler, closeConfirmModal } from './ui.js';
import { persistCurrentDay, persistGlobalSettings } from './storage.js';
import {
    bootFirebase,
    switchAuthMode,
    handleEmailAuthSubmit,
    handlePasswordReset,
    handleGoogleSignIn,
    handleSignOutOrLogin,
    enterLocalOfflineMode,
    openFirebaseConfigModal,
    closeFirebaseConfigModal,
    parsePastedFirebaseSnippet,
    handleSaveFirebaseConfig,
    clearSavedFirebaseConfig
} from './firebase-auth.js';
import {
    selectDate,
    shiftActiveDate,
    jumpToToday,
    addLoad,
    reduceLoad,
    deleteSingleLog,
    openCategoryModal,
    closeCategoryModal,
    selectModalColor,
    handleCategorySubmit,
    confirmDeleteCategory,
    restoreDefaultCategories,
    confirmClearDay
} from './counter.js';
import {
    renderAll,
    renderTripLogs,
    switchSideTab,
    setModalRefreshHandlers
} from './render.js';
import {
    openHistoryModal,
    closeHistoryModal,
    renderHistoryList,
    openDayFromHistory,
    confirmDeleteSavedDay,
    openEodModal,
    closeEodModal,
    copyEodTextSummary,
    openJsonModal,
    closeJsonModal,
    setJsonPreviewScope,
    refreshJsonPreview,
    downloadJsonFile,
    downloadAllDaysJsonFile,
    downloadCurrentScopeJson,
    handleJsonImport,
    copyRawJson
} from './modals.js';

// Wire UI & modal refresh callbacks without circular imports
setRenderAllHandler(renderAll);
setHistoryRenderHandler(renderHistoryList);
setModalRefreshHandlers({
    onHistoryRefresh: renderHistoryList,
    onJsonRefresh: refreshJsonPreview
});

// ==================== EXPOSE HANDLERS TO GLOBAL WINDOW ====================
Object.assign(window, {
    switchAuthMode,
    handleEmailAuthSubmit,
    handlePasswordReset,
    handleGoogleSignIn,
    handleSignOutOrLogin,
    enterLocalOfflineMode,
    openFirebaseConfigModal,
    closeFirebaseConfigModal,
    parsePastedFirebaseSnippet,
    handleSaveFirebaseConfig,
    clearSavedFirebaseConfig,
    addLoad,
    reduceLoad,
    deleteSingleLog,
    openCategoryModal,
    closeCategoryModal,
    selectModalColor,
    handleCategorySubmit,
    confirmDeleteCategory,
    restoreDefaultCategories,
    confirmClearDay,
    renderTripLogs,
    switchSideTab,
    selectDate,
    shiftActiveDate,
    jumpToToday,
    openHistoryModal,
    closeHistoryModal,
    openDayFromHistory,
    confirmDeleteSavedDay,
    openEodModal,
    closeEodModal,
    copyEodTextSummary,
    openJsonModal,
    closeJsonModal,
    setJsonPreviewScope,
    downloadJsonFile,
    downloadAllDaysJsonFile,
    downloadCurrentScopeJson,
    handleJsonImport,
    copyRawJson,
    closeConfirmModal
});

// ==================== INITIALIZATION & EVENT LISTENERS ====================
window.addEventListener('DOMContentLoaded', () => {
    bootFirebase();

    // Debounced auto-save for site name changes
    const siteInput = document.getElementById('siteNameInput');
    siteInput.addEventListener('input', (e) => {
        state.appState.siteName = e.target.value;
        clearTimeout(state.siteSaveDebounce);
        state.siteSaveDebounce = setTimeout(() => {
            persistGlobalSettings();
            persistCurrentDay();
        }, 400);
    });

    // Close open modals on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeFirebaseConfigModal();
            closeCategoryModal();
            closeHistoryModal();
            closeEodModal();
            closeJsonModal();
            closeConfirmModal();
        }
    });
});
