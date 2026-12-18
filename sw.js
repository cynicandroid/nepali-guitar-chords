const CACHE_NAME = 'nepali-guitar-chords-v1.13';
const TANPURA_CACHE_NAME = 'nepali-guitar-chords-tanpura-v1';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './src/app.js',
    './src/music/chords.js',
    './src/audio/audio-context.js',
    './src/audio/metronome-controls.js',
    './src/audio/drum-config.js',
    './src/audio/drum-machine.js',
    './src/audio/strumming-config.js',
    './src/audio/strumming-player.js',
    './src/audio/tabla-config.js',
    './src/audio/tabla-machine.js',
    './src/state/favorites.js',
    './src/state/history.js',
    './src/state/local-songs.js',
    './src/state/storage.js',
    './src/state/app-router.js',
    './src/controllers/auto-scroll.js',
    './src/controllers/lifecycle.js',
    './src/controllers/add-update-song-workflow.js',
    './src/controllers/strumming.js',
    './src/controllers/tanpura.js',
    './src/controllers/sur-meter.js',
    './src/controllers/rhythm-samplers.js',
    './src/controllers/song-directory.js',
    './src/controllers/chord-modals.js',
    './src/controllers/screen-wake-lock.js',
    './src/views/directory.js',
    './src/views/help.js',
    './src/views/config.js',
    './src/views/add-update-song.js',
    './src/views/song.js',
    './src/styles.css',
    './songs.json',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/music-tuning-fork.svg',
    './assets/webaudiofont/WebAudioFontPlayer.js',
    './assets/webaudiofont/0250_SoundBlasterOld_sf2.js',
    './assets/tabla/ghe.wav',
    './assets/tabla/ghe-2.wav',
    './assets/tabla/ghe-3.wav',
    './assets/tabla/ghe-4.wav',
    './assets/tabla/ghe-5.wav',
    './assets/tabla/ghe-6.wav',
    './assets/tabla/ghe-7.wav',
    './assets/tabla/ghe-8.wav',
    './assets/tabla/ke-2.wav',
    './assets/tabla/ke-3.wav',
    './assets/tabla/tun-2.wav',
    './assets/tabla/tun-3.wav',
    './assets/tabla/te-2.wav',
    './assets/tabla/na.wav',
    './assets/tabla/na-open.wav',
    './assets/tabla/tun.wav',
    './assets/tabla/te.wav',
    './assets/tabla/te-middlefinger.wav',
    './assets/tabla/re.wav',
    './assets/tabla/ke.wav',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL))
    );
});

self.addEventListener('message', event => {
    if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME && key !== TANPURA_CACHE_NAME).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;

    // Tanpura tracks are downloaded only after the user requests them. Serve
    // those user-cached samples without adding them to the app shell.
    if (new URL(event.request.url).pathname.includes('/assets/tanpura/')) {
        event.respondWith(
            caches.open(TANPURA_CACHE_NAME)
                .then(cache => cache.match(event.request).then(response => response || fetch(event.request)))
        );
        return;
    }

    // Keep the song directory current when new songs are added, while still
    // falling back to the cached copy when the app is offline.
    if (new URL(event.request.url).pathname.endsWith('/songs.json')) {
        event.respondWith(
            fetch(event.request).then(response => {
                if (response.ok) {
                    const responseCopy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseCopy));
                }
                return response;
            }).catch(() => caches.match(event.request))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            const networkResponse = fetch(event.request).then(response => {
                if (response.ok && new URL(event.request.url).origin === self.location.origin) {
                    const responseCopy = response.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseCopy));
                }
                return response;
            }).catch(() => cachedResponse);

            return cachedResponse || networkResponse;
        })
    );
});
