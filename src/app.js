import { readJson, writeJson } from './state/storage.js';
import { createMetronomeControls } from './audio/metronome-controls.js';
import { renderDirectory, renderFavorites, updateActiveDirectoryLetter } from './views/directory.js';
import { renderHelpView } from './views/help.js';
import { renderConfig } from './views/config.js';
import { renderAddUpdateSongPage } from './views/add-update-song.js';
import { renderSongContent } from './views/song.js';
import { createFavoritesStore } from './state/favorites.js';
import { createSongHistoryStore } from './state/history.js';
import { createLocalSongStore } from './state/local-songs.js';
import { createAppRouter } from './state/app-router.js';
import { createAutoScrollController, SCROLL_SPEEDS } from './controllers/auto-scroll.js';
import { createAppLifecycle } from './controllers/lifecycle.js';
import { createAddUpdateSongWorkflow } from './controllers/add-update-song-workflow.js';
import { createStrummingController } from './controllers/strumming.js';
import { createTanpuraController } from './controllers/tanpura.js';
import { createSurMeterController } from './controllers/sur-meter.js';
import { createRhythmSamplerController } from './controllers/rhythm-samplers.js';
import { createSongDirectoryController } from './controllers/song-directory.js';
import { createChordModalController } from './controllers/chord-modals.js';
import { createScreenWakeLockController } from './controllers/screen-wake-lock.js';
import { NOTES_SHARP, transposeChord } from './music/chords.js';

let songs = [];
const FAVORITES_STORAGE_KEY = 'nepali-guitar-chords-favorites';
const favoritesStore = createFavoritesStore(FAVORITES_STORAGE_KEY);
const favoriteSongs = favoritesStore.indices;
const songHistory = createSongHistoryStore('nepali-guitar-chords-song-history');
const localSongStore = createLocalSongStore();
const SAMPLER_SETTINGS_STORAGE_KEY = 'nepali-guitar-chords-sampler-settings';
const TANPURA_CACHE_NAME = 'nepali-guitar-chords-tanpura-v1';
const APP_SETTINGS_STORAGE_KEY = 'nepali-guitar-chords-app-settings';
const DEFAULT_APP_SETTINGS = { theme: 'light', defaultTextSize: 13, scrollDelaySeconds: 10, defaultScrollSpeed: 1, showRhythmSamplers: false, allowSongEditing: false };
const appSettings = { ...DEFAULT_APP_SETTINGS, ...readJson(APP_SETTINGS_STORAGE_KEY, {}) };
appSettings.theme = appSettings.theme === 'dark' ? 'dark' : 'light';
appSettings.defaultTextSize = Math.max(10, Math.min(24, Number(appSettings.defaultTextSize) || 13));
appSettings.scrollDelaySeconds = Math.max(5, Math.min(60, Number(appSettings.scrollDelaySeconds) || 10));
appSettings.showRhythmSamplers = appSettings.showRhythmSamplers !== false;
appSettings.allowSongEditing = appSettings.allowSongEditing === true;
delete appSettings.showControls;
let currentSongIndex = -1;
let returnLetter = null;
let helpReturnSongIndex = null;
let transposeOffset = 0;
let currentFontSize = appSettings.defaultTextSize;
appSettings.defaultScrollSpeed = SCROLL_SPEEDS.includes(Number(appSettings.defaultScrollSpeed)) ? Number(appSettings.defaultScrollSpeed) : 1;

const metronomeControls = createMetronomeControls();
const screenWakeLockController = createScreenWakeLockController();
const dom = {};
const autoScrollController = createAutoScrollController({
    getDefaultSpeed: () => appSettings.defaultScrollSpeed,
    getDelaySeconds: () => appSettings.scrollDelaySeconds,
    getContentContainer: () => dom.contentContainer
});
const appRouter = createAppRouter({
    renderRoute: renderAppRoute,
    getScrollState: () => ({ windowX: window.scrollX, windowY: window.scrollY, contentTop: dom.contentContainer?.scrollTop || 0, sidebarTop: dom.songList?.scrollTop || 0 }),
    restoreScroll: savedScroll => {
        window.scrollTo(savedScroll.windowX || 0, savedScroll.windowY || 0);
        if (dom.contentContainer) dom.contentContainer.scrollTop = savedScroll.contentTop || 0;
        if (dom.songList) dom.songList.scrollTop = savedScroll.sidebarTop || 0;
    },
    showExitPrompt: showExitAppPrompt
});
const appLifecycle = createAppLifecycle();
const chordModalController = createChordModalController({ escapeHtml });
const strummingController = createStrummingController({ getSong: () => songs[currentSongIndex] });
const songDirectoryController = createSongDirectoryController({
    getSongs: () => songs,
    getCurrentSongIndex: () => currentSongIndex,
    getSongList: () => dom.songList,
    getContentContainer: () => dom.contentContainer,
    getSearchInput: () => dom.searchInput,
    selectSong,
    escapeHtml,
    showHome
});
const addUpdateSongWorkflow = createAddUpdateSongWorkflow({
    store: localSongStore,
    getSongs: () => songs,
    setSongs: value => { songs = value; },
    selectSong,
    applySearchFilters,
    updateLanguageFilterButtons,
    clearLanguageFilter: () => songDirectoryController.clearLanguageFilter(),
    getSearchInput: () => dom.searchInput
});
const tanpuraController = createTanpuraController({
    notes: NOTES_SHARP,
    cacheName: TANPURA_CACHE_NAME,
    saveSettings: saveSamplerSettings,
});
const surMeterController = createSurMeterController({
    setTanpuraNote: note => tanpuraController.setNote(note),
    playTanpura: () => tanpuraController.toggle(),
    stopTanpura: () => tanpuraController.stop(),
    isTanpuraPlaying: () => tanpuraController.isPlaying(),
    canPlayTanpura: () => tanpuraController.getAvailability() === 'ready',
});
const rhythmSamplerController = createRhythmSamplerController({
    storageKey: SAMPLER_SETTINGS_STORAGE_KEY,
    getTanpuraSettings: () => tanpuraController.getSettings(),
    loadTanpuraSettings: saved => tanpuraController.loadSettings(saved)
});


function cacheDom() {
    [
        'contentContainer', 'viewerHeader', 'songList', 'searchInput',
        'transposeDisplay', 'songTitleDisplay', 'badgeCapo', 'badgeGenre',
        'badgeStrummingText', 'strummingPlayBtn', 'scrollControls', 'scrollBtn',
        'scrollPlayPauseBtn', 'scrollSpeedLabel', 'installBtn'
    ].forEach(id => {
        dom[id] = document.getElementById(id);
    });
}

function bindEvents() {
    dom.searchInput.addEventListener('input', handleSearch);
    document.getElementById('languageFilters').addEventListener('click', event => {
        const button = event.target.closest('[data-language]');
        if (!button) return;
        const language = button.dataset.language;
        songDirectoryController.toggleLanguageFilter(language);
        dom.searchInput.focus();
    });
    dom.contentContainer.addEventListener('click', event => {
        const previewAddUpdateSong = event.target.closest('[data-add-update-song-preview]');
        if (previewAddUpdateSong) {
            previewSavedAddUpdateSong(previewAddUpdateSong.dataset.addUpdateSongPreview, previewAddUpdateSong);
            return;
        }
        const openAddUpdateSong = event.target.closest('[data-add-update-song-open]');
        if (openAddUpdateSong) {
            openSavedAddUpdateSong(openAddUpdateSong.dataset.addUpdateSongOpen);
            return;
        }
        const addUpdateSongReview = event.target.closest('[data-add-update-song-review]');
        if (addUpdateSongReview) {
            submitSavedAddUpdateSongForReview(addUpdateSongReview.dataset.addUpdateSongReview);
            return;
        }
        const letterLink = event.target.closest('.alphabet-btn');
        if (letterLink) {
            event.preventDefault();
            const target = dom.contentContainer.querySelector(decodeURIComponent(letterLink.hash));
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }
        const chord = event.target.closest('.chord[data-chord]');
        if (chord) showChordDiagram(chord.dataset.chord, chord);
    });
    dom.contentContainer.addEventListener('keydown', event => {
        const chord = event.target.closest('.chord[data-chord]');
        if (chord && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            showChordDiagram(chord.dataset.chord, chord);
        }
    });
    const invalidateSongPreview = event => {
        if (event.target.closest('#addUpdateSongForm')) invalidateAddUpdateSongPreview();
    };
    dom.contentContainer.addEventListener('input', invalidateSongPreview);
    dom.contentContainer.addEventListener('change', invalidateSongPreview);
    const checkScrollTop = () => {
        autoScrollController.handleTopChange();
        updateActiveDirectoryLetter(dom.contentContainer);
    };
    window.addEventListener('scroll', checkScrollTop, { passive: true });
    dom.contentContainer.addEventListener('scroll', checkScrollTop, { passive: true });
    window.addEventListener('popstate', appRouter.handlePopState);
}

async function init() {
    cacheDom();
    bindEvents();
    document.body.setAttribute('data-theme', appSettings.theme);
    updateScrollSpeedLabel();
    const { route: initialRoute, state: initialState } = appRouter.initialize();
    registerServiceWorker();
    setupInstallPrompt();

    try {
        const response = await fetch('songs.json');
        const builtInSongs = await response.json();
        builtInSongs.sort((left, right) => left.title.localeCompare(right.title));
        let localSongs = [];
        try {
            localSongs = await localSongStore.list();
        } catch (storageError) {
            console.warn('Locally saved songs could not be loaded:', storageError);
        }
        songs = [...builtInSongs, ...localSongs];
        loadSamplerSettings();
        loadFavoriteSongs();
        songHistory.load();
        renderSongList(songs);
        const sharedFilename = new URLSearchParams(location.search).get('song');
        const sharedSongIndex = sharedFilename ? songs.findIndex(song => song.filename === sharedFilename) : -1;
        if (sharedSongIndex >= 0) {
            const sharedRoute = { view: 'song', index: sharedSongIndex };
            history.replaceState({ ...history.state, appRoute: sharedRoute, appDepth: 0 }, '', location.href);
            appRouter.restore(sharedRoute, history.state);
        } else {
            appRouter.restore(initialRoute, initialState);
        }
    } catch (e) {
        console.error("Failed to load songs.json", e);
        dom.contentContainer.innerHTML = `
            <div class="content-card">
                <h3>Error loading songs</h3>
                <p>Please make sure songs.json exists in the directory.</p>
            </div>
        `;
    }
}

function pushAppRoute(route) { appRouter.push(route); }

function renderAppRoute(route) {
    if (route.view !== 'tools') surMeterController.stop();
    if (route.view === 'song' && Number.isInteger(route.index) && songs[route.index]) {
        selectSong(route.index, route.sourceLetter || null);
    } else if (route.view === 'favorites') {
        showFavorites();
    } else if (route.view === 'help') {
        showHelp(route.circleKey || null, route.returnSongIndex ?? null);
    } else if (route.view === 'config') {
        showConfig();
    } else if (route.view === 'add-update-song') {
        showAddUpdateSongPage(route.editIndex ?? null);
    } else if (route.view === 'tools') {
        showTools();
    } else {
        showHome();
    }
}

function goToPreviousAppRoute(fallback) { appRouter.goBack(fallback); }

function showExitAppPrompt() {
    const prompt = document.getElementById('exitAppPrompt');
    if (!prompt) return;
    prompt.hidden = false;
    document.body.classList.add('exit-app-prompt-open');
    prompt.querySelector('[data-exit-cancel]')?.focus();
}

function dismissExitAppPrompt() {
    const prompt = document.getElementById('exitAppPrompt');
    if (!prompt) return;
    prompt.hidden = true;
    document.body.classList.remove('exit-app-prompt-open');
}

function confirmExitApp() {
    dismissExitAppPrompt();
    appRouter.confirmExit();
}

function registerServiceWorker() { appLifecycle.registerServiceWorker(); }
function setupInstallPrompt() { appLifecycle.setupInstallPrompt(); }
function installApp() { return appLifecycle.installApp(); }
function showInstallHelp() { appLifecycle.showInstallHelp(); }
function closeInstallHelp() { appLifecycle.closeInstallHelp(); }

function renderSongList(list) { songDirectoryController.renderSongList(list); }
function handleSearch(event) { songDirectoryController.applySearchFilters(event.target.value); }
function applySearchFilters(searchTerm) { songDirectoryController.applySearchFilters(searchTerm); }
function updateLanguageFilterButtons() { songDirectoryController.updateLanguageFilterButtons(); }

function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
}

function invalidateAddUpdateSongPreview() { addUpdateSongWorkflow.invalidatePreview(); }
function previewAddUpdateSong() { addUpdateSongWorkflow.preview(); }
function submitAddUpdateSongForReview() { addUpdateSongWorkflow.submitForReview(); }
function submitSavedAddUpdateSongForReview(filename) { addUpdateSongWorkflow.submitSavedForReview(filename); }
function openSavedAddUpdateSong(filename) { addUpdateSongWorkflow.openSaved(filename); }
function previewSavedAddUpdateSong(filename, button) { addUpdateSongWorkflow.previewSaved(filename, button); }
function saveAddUpdateSong() { return addUpdateSongWorkflow.save(); }

function showHome() {
    pushAppRoute({ view: 'home' });
    helpReturnSongIndex = null;
    currentSongIndex = -1;
    stopStrummingPlayer();
    stopDrumMachine();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    dom.searchInput.value = '';
    songDirectoryController.clearLanguageFilter();
    updateLanguageFilterButtons();
    renderSongList(songs);
    
    document.querySelectorAll('.song-item').forEach(item => item.classList.remove('active'));
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();

    document.getElementById('contentContainer').innerHTML = renderDirectory({ songs, escapeHtml, title: 'Nepali Guitar Chords Collection', description: 'Welcome to the digital songbook containing chords and lyrics for over 200+ popular Nepali, and some Hindi, and English songs. Click any song below or search in the sidebar to view chords, transpose keys, and auto-scroll.' });
    document.getElementById('contentContainer').scrollTop = 0;
    updateActiveDirectoryLetter(dom.contentContainer);
}

function showConfig() {
    pushAppRoute({ view: 'config' });
    stopStrummingPlayer();
    stopDrumMachine();
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    dom.contentContainer.innerHTML = renderConfig(appSettings);
    dom.contentContainer.scrollTop = 0;
}

function showAddUpdateSongPage(editIndex = null) {
    const editingSong = Number.isInteger(editIndex) ? songs[editIndex] : null;
    const route = editingSong ? { view: 'add-update-song', editIndex } : { view: 'add-update-song' };
    pushAppRoute(route);
    helpReturnSongIndex = null;
    currentSongIndex = -1;
    stopStrummingPlayer();
    stopDrumMachine();
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    document.querySelectorAll('.song-item').forEach(item => item.classList.remove('active'));
    dom.contentContainer.innerHTML = renderAddUpdateSongPage({
        localSongs: songs.filter(song => song.isPersonal),
        escapeHtml,
        isEditing: Boolean(editingSong)
    });
    dom.contentContainer.scrollTop = 0;
    addUpdateSongWorkflow.clearEditing();
    if (editingSong) addUpdateSongWorkflow.loadForEdit(editingSong);
}

function editCurrentSong() {
    if (!appSettings.allowSongEditing || currentSongIndex < 0 || !songs[currentSongIndex]) return;
    showAddUpdateSongPage(currentSongIndex);
}

function cancelSongEdit() {
    goToPreviousAppRoute(() => showHome());
}

function showTools() {
    surMeterController.stop();
    pushAppRoute({ view: 'tools' });
    helpReturnSongIndex = null;
    currentSongIndex = -1;
    stopStrummingPlayer();
    stopDrumMachine();
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    document.querySelectorAll('.song-item').forEach(item => item.classList.remove('active'));
    dom.contentContainer.innerHTML = renderTanpuraTool();
    dom.contentContainer.scrollTop = 0;
    syncTanpuraControls();
    syncSamplerControls();
    renderTablaIndicator();
    if (['unchecked', 'error'].includes(tanpuraController.getAvailability())) checkTanpuraSamples();
}

function updateAppSetting(name, value) {
    if (!(name in DEFAULT_APP_SETTINGS)) return;
    if (name === 'defaultTextSize') value = Math.max(10, Math.min(24, Number(value) || 13));
    if (name === 'scrollDelaySeconds') value = Math.max(5, Math.min(60, Number(value) || 5));
    if (name === 'defaultScrollSpeed') value = SCROLL_SPEEDS.includes(Number(value)) ? Number(value) : 1;
    appSettings[name] = value;
    writeJson(APP_SETTINGS_STORAGE_KEY, appSettings);
    if (name === 'theme') document.body.setAttribute('data-theme', value);
    if (name === 'defaultTextSize') {
        currentFontSize = value;
        const pre = document.getElementById('songPre');
        if (pre) pre.style.fontSize = `${currentFontSize}px`;
    }
    if (name === 'scrollDelaySeconds') autoScrollController.rescheduleIfWaiting();
    if (name === 'scrollDelaySeconds') {
        const slider = dom.contentContainer.querySelector('input[type="range"][aria-label="Scroll start delay in seconds"]');
        const output = dom.contentContainer.querySelector('.scroll-delay-control output');
        if (slider) slider.value = value;
        if (output) output.value = `${value}s`;
    }
    if (name === 'defaultScrollSpeed') {
        autoScrollController.setSpeed(value);
    }
    if (name === 'showRhythmSamplers') {
        dom.contentContainer.innerHTML = renderConfig(appSettings);
    }
    if (name === 'allowSongEditing') {
        const editButton = document.getElementById('editSongBtn');
        if (editButton) editButton.hidden = !value;
        dom.contentContainer.innerHTML = renderConfig(appSettings);
    }
}

function adjustScrollDelay(delta) {
    updateAppSetting('scrollDelaySeconds', appSettings.scrollDelaySeconds + delta);
}

function showHelp(circleKey = null, returnSongIndex = null) {
    pushAppRoute({ view: 'help', circleKey, returnSongIndex });
    helpReturnSongIndex = returnSongIndex;
    currentSongIndex = -1;
    stopStrummingPlayer();
    stopDrumMachine();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    document.querySelectorAll('.song-item').forEach(item => item.classList.remove('active'));
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();

    document.getElementById('contentContainer').innerHTML = renderHelpView({
        circleKey,
        canReturnToSong: helpReturnSongIndex !== null
    });
    const contentContainer = document.getElementById('contentContainer');
    contentContainer.scrollTop = 0;
    if (circleKey) {
        requestAnimationFrame(() => {
            const circle = document.getElementById('circleOfFifths');
            if (!circle) return;
            const isMobile = window.matchMedia('(max-width: 768px)').matches;
            if (isMobile) {
                circle.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            const top = circle.offsetTop - Math.max(24, (contentContainer.clientHeight - circle.offsetHeight) / 2);
            contentContainer.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        });
    }
}

function showCircleOfFifths(key = transposeChord(songs[currentSongIndex]?.key || '', transposeOffset)) { chordModalController.showCircle(key); }
function closeCircleOfFifths() { chordModalController.closeCircle(); }
function showChordDiagram(chordName, sourceElement) { chordModalController.showChord(chordName, sourceElement); }
function closeChordDiagram() { chordModalController.closeChord(); }

function returnToSong() {
    if (helpReturnSongIndex === null) return;
    if ((history.state?.appDepth || 0) > 0) {
        history.back();
        return;
    }
    const songIndex = helpReturnSongIndex;
    helpReturnSongIndex = null;
    currentSongIndex = songIndex;
    document.getElementById('viewerHeader').style.display = 'flex';
    document.getElementById('backToListBtn').hidden = false;
    document.querySelectorAll('.song-item').forEach((item, index) => {
        item.classList.toggle('active', Number(item.dataset.songIndex) === songIndex);
    });
    renderCurrentSong();
    document.getElementById('contentContainer').scrollTop = 0;
}

function showFavorites() {
    pushAppRoute({ view: 'favorites' });
    helpReturnSongIndex = null;
    currentSongIndex = -1;
    stopStrummingPlayer();
    stopDrumMachine();
    document.getElementById('viewerHeader').style.display = 'none';
    document.getElementById('backToListBtn').hidden = true;
    document.querySelectorAll('.song-item').forEach(item => item.classList.remove('active'));
    if (autoScrollController.isActive()) toggleAutoScroll();
    stopMetronome();
    releaseWakeLock();

    const { favorites, html } = renderFavorites({ songs, favoriteSongs, escapeHtml, songHistory });
    renderSongList(favorites);
    document.getElementById('contentContainer').innerHTML = html;
    document.getElementById('contentContainer').scrollTop = 0;
}

function loadFavoriteSongs() {
    favoritesStore.load(songs);
}

function saveFavoriteSongs() {
    favoritesStore.save(songs);
}

function toggleFavorite() {
    if (currentSongIndex < 0) return;
    favoritesStore.toggle(currentSongIndex);
    saveFavoriteSongs();
    updateFavoriteButton();
    if (document.querySelector('.favorites-card')) showFavorites();
}

function updateFavoriteButton() {
    const button = document.getElementById('favoriteToggle');
    if (!button) return;
    const selected = favoriteSongs.has(currentSongIndex);
    button.textContent = selected ? '★' : '☆';
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-label', selected ? 'Remove from favorites' : 'Add to favorites');
    button.title = selected ? 'Remove from favorites' : 'Add to favorites';
}

function selectSong(index, sourceLetter = null) {
    pushAppRoute({ view: 'song', index, sourceLetter });
    currentSongIndex = index;
    songHistory.record(songs[index]);
    requestWakeLock();
    const titleInitial = songs[index]?.title?.[0]?.toUpperCase() || '#';
    returnLetter = sourceLetter || (/[A-Z]/.test(titleInitial) ? titleInitial : '#');
    document.getElementById('backToListBtn').hidden = false;
    transposeOffset = 0;
    stopStrummingPlayer();
    stopDrumMachine();
    document.getElementById('transposeDisplay').innerText = `Transpose: 0`;
    document.getElementById('viewerHeader').style.display = 'flex';
    
    const items = document.querySelectorAll('.song-item');
    items.forEach((item, idx) => {
        const origIdx = songs.indexOf(songs[idx]);
        item.classList.toggle('active', origIdx === currentSongIndex);
    });

    renderCurrentSong();
    
    const container = document.getElementById('contentContainer');
    container.scrollTop = 0;
    if (window.matchMedia('(max-width: 768px)').matches) window.scrollTo(0, 0);
    if (autoScrollController.isActive()) toggleAutoScroll();
}

function goBackToSongList() {
    const letter = returnLetter;
    goToPreviousAppRoute(() => {
        showHome();
        if (!letter) return;
        const section = document.getElementById(`letter-${letter}`);
        if (section) section.scrollIntoView({ block: 'start' });
    });
}

function renderCurrentSong() {
    if (currentSongIndex < 0 || currentSongIndex >= songs.length) return;
    const song = songs[currentSongIndex];
    const metronomeSettings = metronomeControls.getSettings();
    const rhythmSettings = rhythmSamplerController.getSettings();

    document.getElementById('songTitleDisplay').innerText = song.title;
    const editButton = document.getElementById('editSongBtn');
    if (editButton) editButton.hidden = !appSettings.allowSongEditing;
    updateFavoriteButton();
    const capo = String(song.capo || '').trim();
    const capoBadge = document.getElementById('badgeCapo');
    const hasCapoDisplay = capo && !/^(?:none|no\s*capo|n\/a)\b/i.test(capo);
    capoBadge.style.display = hasCapoDisplay ? '' : 'none';
    if (hasCapoDisplay) capoBadge.innerText = `Capo: ${capo}`;
    const displayedKey = song.key ? transposeChord(song.key, transposeOffset) : 'N/A';
    document.getElementById('badgeKey').innerText = `Key: ${displayedKey}`;
    document.getElementById('badgeGenre').innerText = `Genre: ${song.genre || 'N/A'}`;
    document.getElementById('badgeStrummingText').innerText = `Strumming: ${song.strumming || 'N/A'}`;

    // Hide/show play button depending on whether strumming is available
    const playBtn = document.getElementById('strummingPlayBtn');
    if (!song.strumming || song.strumming.toLowerCase() === 'n/a') {
        playBtn.style.display = 'none';
    } else {
        playBtn.style.display = 'inline-flex';
    }

    dom.contentContainer.innerHTML = renderSongContent({
        song, transposeOffset, currentFontSize, metronomeSettings, rhythmSettings,
        showRhythmSamplers: appSettings.showRhythmSamplers,
        escapeHtml
    });
    syncSamplerControls();
    renderDrumBeatIndicator();
    renderTablaIndicator();
}

function togglePerformanceControls() { rhythmSamplerController.togglePerformancePanel(); }

function stopMetronome() { metronomeControls.stop(); }
function toggleMetronome() { metronomeControls.toggle(); }
function setMetronomeBpm(value) { metronomeControls.setBpm(value); }
function setMetronomeAccent(value) { metronomeControls.setAccent(value); }
function toggleScreenAwake() { screenWakeLockController.toggle(); }
function requestWakeLock() { screenWakeLockController.request(); }
function releaseWakeLock() { screenWakeLockController.release(); }

function toggleFullscreen() {
    const target = document.querySelector('main');
    if (!target) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else if (target.requestFullscreen) target.requestFullscreen().catch(() => showFullscreenFallback());
    else showFullscreenFallback();
}

function shareCurrentSong() {
    const song = songs[currentSongIndex];
    if (!song) return;
    const shareUrl = new URL(location.href);
    shareUrl.searchParams.set('song', song.filename);
    const message = `Check out “${song.title}” on Nepali Guitar Chords:\n${shareUrl.href}`;
    const smsPrefix = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'sms:&body=' : 'sms:?body=';
    window.location.href = `${smsPrefix}${encodeURIComponent(message)}`;
}

function showFullscreenFallback() {
    console.warn('Fullscreen is unavailable; use the browser menu instead.');
}

function handleVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    appLifecycle.checkForAppUpdate();
    if (currentSongIndex >= 0) requestWakeLock();
}

function selectDrumBeat(value) { rhythmSamplerController.selectDrumBeat(value); }
function setDrumBpm(value) { rhythmSamplerController.setDrumBpm(value); }
function renderDrumBeatIndicator(activeBeat = -1) { rhythmSamplerController.renderDrumIndicator(activeBeat); }
function toggleDrumMachine() { rhythmSamplerController.toggleDrum(); }
function stopDrumMachine() { rhythmSamplerController.stopDrum(); }

function renderTanpuraTool() { return `${tanpuraController.renderTool()}${surMeterController.renderTool()}${rhythmSamplerController.renderTablaTool()}`; }
function syncTanpuraControls() { tanpuraController.syncControls(); }
function checkTanpuraSamples() { return tanpuraController.checkSamples(); }
function downloadTanpuraSamples() { return tanpuraController.downloadSamples(); }
function setTanpuraNote(note) { tanpuraController.setNote(note); }
function setTanpuraVolume(value) { tanpuraController.setVolume(value); }
function toggleTanpura() { return tanpuraController.toggle(); }
function setSurSa(note) { surMeterController.setSa(note); }
function toggleSurMeter() { return surMeterController.toggle(); }
function toggleSurNote(index) { surMeterController.toggleNote(Number(index)); }
function setSurTanpuraSync(enabled) { surMeterController.setSyncWithTanpura(enabled); }

function setTablaBpm(value) { rhythmSamplerController.setTablaBpm(value); }
function setTablaNote(value) { rhythmSamplerController.setTablaNote(value); }
function setTablaVolume(value) { rhythmSamplerController.setTablaVolume(value); }
function setTablaTaal(value) { rhythmSamplerController.setTablaTaal(value); }
function renderTablaIndicator(activeBeat = -1) { rhythmSamplerController.renderTablaIndicator(activeBeat); }
function loadSamplerSettings() { rhythmSamplerController.loadSettings(); }
function saveSamplerSettings() { rhythmSamplerController.saveSettings(); }
function syncSamplerControls() { rhythmSamplerController.syncControls(); }
function toggleTablaMachine() { rhythmSamplerController.toggleTabla(); }
function toggleStrummingPlayer() { strummingController.togglePanel(); }
function toggleStrummingPlayback() { strummingController.togglePlayback(); }
function stopStrummingPlayer() { strummingController.stop(); }
function adjustStrumBpm(delta) { strummingController.adjustBpm(delta); }

function transpose(semitones) {
    transposeOffset += semitones;
    document.getElementById('transposeDisplay').innerText = `Transpose: ${transposeOffset > 0 ? '+' + transposeOffset : transposeOffset}`;
    renderCurrentSong();
}

function adjustFontSize(delta) {
    currentFontSize = Math.max(10, Math.min(24, currentFontSize + delta));
    const pre = document.getElementById('songPre');
    if (pre) pre.style.fontSize = `${currentFontSize}px`;
}

function toggleAutoScroll() { autoScrollController.toggle(); }
function toggleScrollPlayback() { autoScrollController.togglePlayback(); }
function changeScrollSpeed(delta) { autoScrollController.changeSpeed(delta); }
function updateScrollSpeedLabel() { autoScrollController.updateSpeedLabel(); }

// The UI currently contains inline event handlers. Keep these public while
// the application is progressively split into modules.
Object.assign(window, {
    showHome, showHelp, showCircleOfFifths, closeCircleOfFifths, showChordDiagram, closeChordDiagram, showFavorites, selectSong, goBackToSongList, returnToSong,
    toggleFavorite, transpose, adjustFontSize, showConfig, updateAppSetting, adjustScrollDelay,
    dismissExitAppPrompt, confirmExitApp,
    toggleAutoScroll, toggleScrollPlayback, changeScrollSpeed,
    toggleStrummingPlayer, toggleStrummingPlayback, adjustStrumBpm,
    selectDrumBeat, setDrumBpm, toggleDrumMachine,
    toggleTablaMachine, setTablaBpm, setTablaNote,
    setTablaTaal, setTablaVolume, installApp, showInstallHelp, closeInstallHelp,
    showTools, showAddUpdateSongPage, toggleTanpura, setTanpuraNote, setTanpuraVolume, downloadTanpuraSamples,
    setSurSa, toggleSurMeter, toggleSurNote, setSurTanpuraSync,
    toggleMetronome, setMetronomeBpm, setMetronomeAccent, toggleFullscreen,
    shareCurrentSong,
    togglePerformanceControls, toggleScreenAwake, editCurrentSong, cancelSongEdit,
    previewAddUpdateSong, saveAddUpdateSong, submitAddUpdateSongForReview
});

document.addEventListener('visibilitychange', handleVisibilityChange);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        if (!document.getElementById('exitAppPrompt')?.hidden) dismissExitAppPrompt();
        closeCircleOfFifths();
        closeChordDiagram();
    }
});
document.addEventListener('fullscreenchange', () => {
    const button = document.getElementById('fullscreenBtn');
    if (button) button.textContent = document.fullscreenElement ? '⛶ Exit fullscreen' : '⛶ Fullscreen';
    arrangeMobileFullscreenControls();
});

function arrangeMobileFullscreenControls() {
    const scrollButton = document.getElementById('scrollBtn');
    const fullscreenButton = document.getElementById('fullscreenBtn');
    const scrollControls = document.getElementById('scrollControls');
    const scrollSlot = document.getElementById('scrollBtnHomeSlot');
    const screenAwakeButton = document.getElementById('screenAwakeBtn');
    const screenAwakeSlot = document.getElementById('screenAwakeBtnHomeSlot');
    const fullscreenSlot = document.getElementById('fullscreenBtnHomeSlot');
    const shareButton = document.getElementById('shareSongBtn');
    const shareSlot = document.getElementById('shareSongBtnHomeSlot');
    if (!scrollButton || !screenAwakeButton || !fullscreenButton || !shareButton || !scrollControls || !scrollSlot || !screenAwakeSlot || !fullscreenSlot || !shareSlot) return;

    const mobileFullscreen = Boolean(document.fullscreenElement)
        && window.matchMedia('(max-width: 768px)').matches;
    if (mobileFullscreen) {
        scrollControls.append(scrollButton, screenAwakeButton, fullscreenButton, shareButton);
        scrollControls.classList.add('mobile-fullscreen-controls');
        return;
    }

    scrollSlot.before(scrollButton);
    screenAwakeSlot.before(screenAwakeButton);
    fullscreenSlot.before(fullscreenButton);
    shareSlot.before(shareButton);
    scrollControls.classList.remove('mobile-fullscreen-controls');
}
window.addEventListener('resize', arrangeMobileFullscreenControls);
document.addEventListener('DOMContentLoaded', init);
