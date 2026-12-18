export function createTanpuraController({ notes, cacheName, saveSettings }) {
    let note = 'C';
    let volume = 60;
    let audio = null;
    let availability = 'unchecked';
    let downloadInProgress = false;
    let downloadProgress = '';

    function audioElement() {
        if (!audio) {
            audio = new Audio();
            audio.preload = 'none';
            audio.loop = true;
        }
        return audio;
    }

    function trackPath(value) {
        const filename = `${value.toLowerCase()}-tanpura.mp3`;
        return `assets/tanpura/${filename.split('#').map(encodeURIComponent).join('%23')}`;
    }

    function remoteUrl(value) {
        const remoteNames = { 'C#': 'db', 'D#': 'eb', 'F#': 'gb', 'G#': 'ab', 'A#': 'bb' };
        return `https://ragajunglism.org/wp-content/uploads/2020/03/${remoteNames[value] || value.toLowerCase()}-tanpura-thick.mp3`;
    }

    function statusText() {
        if (downloadInProgress) return downloadProgress;
        if (availability === 'checking') return 'Checking for tanpura samples…';
        if (availability === 'ready') return '';
        if (availability === 'missing') return 'The MP3 samples are large and may use significant data. Download over Wi-Fi to avoid mobile data charges.';
        if (availability === 'error') return 'Could not check for samples. Close and reopen this section to try again.';
        return 'Open this section to check for samples.';
    }

    function renderTool() {
        return `
        <section class="drum-machine-panel tanpura-tool-card" aria-label="Tanpura">
            <div class="drum-machine-heading"><h2>Tanpura</h2></div>
            <div class="tanpura-body">
                <div class="tanpura-note-grid" role="group" aria-label="Select tanpura note">
                    ${notes.map(value => `<button type="button" class="tanpura-note${value === note ? ' selected' : ''}" data-note="${value}" aria-pressed="${value === note}" ${availability === 'ready' ? '' : 'disabled'} onclick="setTanpuraNote('${value}')">${value}</button>`).join('')}
                </div>
                <label class="tanpura-volume-control" for="tanpuraVolumeInput">Volume <span id="tanpuraVolumeLabel">${volume}%</span>
                    <input id="tanpuraVolumeInput" type="range" min="0" max="100" value="${volume}" oninput="setTanpuraVolume(this.value)">
                </label>
                <button class="btn btn-primary tanpura-play-button" id="tanpuraPlayBtn" onclick="toggleTanpura()" ${availability === 'ready' ? '' : 'disabled'}>${audio && !audio.paused ? '⏹ Stop Tanpura' : '▶ Play Tanpura'}</button>
                <p class="tanpura-sample-status" id="tanpuraSampleStatus" role="status">${statusText()}</p>
                <button class="btn tanpura-download-toggle" id="tanpuraDownloadToggle" onclick="downloadTanpuraSamples()" ${availability === 'missing' ? '' : 'hidden'} ${downloadInProgress ? 'disabled' : ''}>Download MP3 samples</button>
                <p class="tanpura-attribution">Samples from <a href="https://ragajunglism.org/ragas/tanpuras/" target="_blank" rel="noopener noreferrer">Raga Junglism Tanpura Guide</a>.</p>
            </div>
        </section>`;
    }

    function renderAvailability() {
        const status = document.getElementById('tanpuraSampleStatus');
        if (status) {
            status.textContent = statusText();
            status.hidden = availability === 'ready' && !downloadInProgress;
        }
        document.querySelectorAll('.tanpura-note').forEach(button => { button.disabled = availability !== 'ready'; });
        const playButton = document.getElementById('tanpuraPlayBtn');
        if (playButton) playButton.disabled = availability !== 'ready';
        const downloadButton = document.getElementById('tanpuraDownloadToggle');
        if (downloadButton) downloadButton.hidden = availability !== 'missing';
        if (downloadButton) downloadButton.disabled = downloadInProgress;
    }

    async function checkSamples() {
        availability = 'checking';
        renderAvailability();
        try {
            const cache = await caches.open(cacheName);
            const checks = await Promise.all(notes.map(value =>
                cache.match(new URL(trackPath(value), document.baseURI)).then(cached => {
                    if (cached) return true;
                    return fetch(trackPath(value), { method: 'HEAD', cache: 'no-store' }).then(response => response.ok).catch(() => false);
                })
            ));
            availability = checks.every(Boolean) ? 'ready' : 'missing';
        } catch (error) {
            console.error('Tanpura sample check failed:', error);
            availability = 'error';
        }
        renderAvailability();
    }

    async function downloadSamples() {
        if (downloadInProgress) return;
        if (!window.confirm('The 12 Tanpura MP3 samples are large and may use significant data. Download them over Wi-Fi to avoid mobile data charges. Continue?')) return;
        downloadInProgress = true;
        const button = document.getElementById('tanpuraDownloadToggle');
        if (button) button.disabled = true;
        try {
            const cache = await caches.open(cacheName);
            for (const [index, value] of notes.entries()) {
                downloadProgress = `Downloading sample ${index + 1} of ${notes.length}… Keep this page open.`;
                const status = document.getElementById('tanpuraSampleStatus');
                if (status) status.textContent = downloadProgress;
                const response = await fetch(remoteUrl(value), { mode: 'no-cors', cache: 'no-store' });
                const request = new Request(new URL(trackPath(value), document.baseURI));
                await cache.put(request, response);
            }
            availability = 'ready';
        } catch (error) {
            console.error('Tanpura samples could not be downloaded:', error);
            availability = 'missing';
            const status = document.getElementById('tanpuraSampleStatus');
            if (status) status.textContent = 'Download could not finish. Check your connection and try again over Wi-Fi.';
        } finally {
            downloadInProgress = false;
            downloadProgress = '';
            renderAvailability();
        }
    }

    function setNote(value) {
        if (!notes.includes(value)) return;
        note = value;
        if (audio) tuneAudio(audio);
        document.querySelectorAll('.tanpura-note').forEach(button => {
            const selected = button.dataset.note === value;
            button.classList.toggle('selected', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
        saveSettings();
    }

    function tuneAudio(target) {
        const source = trackPath(note);
        const wasPlaying = !target.paused;
        if (!target.src.endsWith(source)) {
            target.src = source;
            target.load();
            if (wasPlaying) target.play().catch(error => console.error('Tanpura audio could not be played:', error));
        }
    }

    function setVolume(value) {
        volume = Math.max(0, Math.min(100, Number(value) || 0));
        if (audio) audio.volume = volume / 100;
        const label = document.getElementById('tanpuraVolumeLabel');
        if (label) label.textContent = `${volume}%`;
        saveSettings();
    }

    async function toggle() {
        const target = audioElement();
        if (!target.paused) {
            stop();
            return;
        }
        tuneAudio(target);
        target.volume = volume / 100;
        const button = document.getElementById('tanpuraPlayBtn');
        try {
            await target.play();
            if (button) button.textContent = '⏹ Stop Tanpura';
        } catch (error) {
            console.error('Tanpura audio could not be played:', error);
            if (button) button.textContent = '⚠ Tanpura unavailable';
        }
    }

    function stop() {
        if (audio) audio.pause();
        const button = document.getElementById('tanpuraPlayBtn');
        if (button) button.textContent = '▶ Play Tanpura';
    }

    function syncControls() {
        const volumeInput = document.getElementById('tanpuraVolumeInput');
        if (volumeInput) volumeInput.value = String(volume);
        const volumeLabel = document.getElementById('tanpuraVolumeLabel');
        if (volumeLabel) volumeLabel.textContent = `${volume}%`;
        setNote(note);
        const playButton = document.getElementById('tanpuraPlayBtn');
        if (playButton) {
            playButton.textContent = audio && !audio.paused ? '⏹ Stop Tanpura' : '▶ Play Tanpura';
            playButton.disabled = availability !== 'ready';
        }
    }

    function loadSettings(saved) {
        if (notes.includes(saved.tanpuraNote)) note = saved.tanpuraNote;
        if (Number.isFinite(Number(saved.tanpuraVolume))) volume = Math.max(0, Math.min(100, Number(saved.tanpuraVolume)));
    }

    function getSettings() { return { tanpuraNote: note, tanpuraVolume: volume }; }

    return { renderTool, syncControls, checkSamples, downloadSamples, setNote, setVolume, toggle, stop, isPlaying: () => Boolean(audio && !audio.paused), loadSettings, getSettings, getAvailability: () => availability };
}
