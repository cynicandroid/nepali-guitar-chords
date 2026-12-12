import { guessSongKey, parsePersonalSongText } from '../state/personal-songs.js';

export function createPersonalSongWorkflow({ store, getSongs, setSongs, selectSong, applySearchFilters, updateLanguageFilterButtons, clearLanguageFilter, getSearchInput }) {
    let pendingSong = null;

    function invalidatePreview() {
        pendingSong = null;
        const preview = document.getElementById('personalSongPreview');
        const previewButton = document.getElementById('previewPersonalSongBtn');
        const saveButton = document.getElementById('savePersonalSongBtn');
        const submitButton = document.getElementById('submitPersonalSongBtn');
        const status = document.getElementById('personalSongStatus');
        const title = document.getElementById('personalSongTitle')?.value.trim();
        const text = document.getElementById('personalSongText')?.value.trim();
        if (previewButton) previewButton.disabled = !title || !text;
        if (preview) preview.hidden = true;
        if (saveButton) saveButton.disabled = true;
        if (submitButton) submitButton.disabled = true;
        if (status) status.textContent = '';
    }

    function preview() {
        const field = id => document.getElementById(id);
        const status = field('personalSongStatus');
        const previewElement = field('personalSongPreview');
        const title = field('personalSongTitle').value.trim();
        const lines = parsePersonalSongText(field('personalSongText').value);
        if (!title || !lines.length) {
            status.textContent = 'Add a title and song text before previewing.';
            previewElement.hidden = true;
            field('savePersonalSongBtn').disabled = true;
            field('submitPersonalSongBtn').disabled = true;
            pendingSong = null;
            return;
        }
        const keyInput = field('personalSongKey').value.trim();
        if (keyInput && !/^[A-G](?:#|b)?m?$/i.test(keyInput)) {
            status.textContent = 'Enter a key such as G, F#, or Am.';
            previewElement.hidden = true;
            field('savePersonalSongBtn').disabled = true;
            field('submitPersonalSongBtn').disabled = true;
            pendingSong = null;
            return;
        }
        const key = keyInput || guessSongKey(lines);
        pendingSong = {
            filename: `personal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.md`,
            createdAt: Date.now(),
            isPersonal: true,
            title,
            singer: field('personalSongSinger').value.trim() || 'None',
            language: field('personalSongLanguage').value,
            key,
            capo: field('personalSongCapo').value.trim() || 'None',
            genre: field('personalSongGenre').value.trim() || 'Personal',
            strumming: field('personalSongStrumming').value.trim() || 'N/A',
            lines
        };
        field('personalSongPreviewMeta').textContent = `${title} · ${pendingSong.singer} · ${pendingSong.language}${key ? ` · Key: ${key}` : ''} · Capo: ${pendingSong.capo} · Genre: ${pendingSong.genre} · Strumming: ${pendingSong.strumming}`;
        field('personalSongPreviewText').textContent = lines.map(line => line.text).join('\n');
        previewElement.hidden = false;
        field('savePersonalSongBtn').disabled = false;
        field('submitPersonalSongBtn').disabled = false;
        status.textContent = 'Preview ready. Submit it for review by email or save it in this browser.';
    }

    function toMarkdown(song) {
        return [
            `# ${song.title}`, '',
            `**Capo:** ${song.capo}  `,
            `**Singer:** ${song.singer}<br>`,
            `**Language:** ${song.language}<br>`,
            `**Key:** ${song.key || 'N/A'}<br>`,
            `**Genre:** ${song.genre || 'Personal'}`,
            `**Strumming:** ${song.strumming || 'N/A'}<br>`,
            '**Source:** Personal', '', '---', '', '```text',
            ...song.lines.map(line => line.text),
            '```', ''
        ].join('\n');
    }

    function openReviewEmail(song) {
        const subject = `Song submission for review: ${song.title}`;
        window.location.href = `mailto:cynicandroid@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(toMarkdown(song))}`;
    }

    function downloadSongMarkdown(song) {
        const safeTitle = song.title.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
        if (!safeTitle) throw new Error('Use a title with at least one letter or number.');
        const blob = new Blob([toMarkdown(song)], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeTitle}.md`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function submitForReview() {
        if (pendingSong) openReviewEmail(pendingSong);
    }

    function submitSavedForReview(filename) {
        const song = getSongs().find(item => item.isPersonal && item.filename === filename);
        if (song) openReviewEmail(song);
    }

    function openSaved(filename) {
        const index = getSongs().findIndex(item => item.isPersonal && item.filename === filename);
        if (index >= 0) selectSong(index);
    }

    function previewSaved(filename, button) {
        const song = getSongs().find(item => item.isPersonal && item.filename === filename);
        const row = button.closest('.personal-song-saved-item');
        if (!song || !row) return;
        const previewElement = row.querySelector('.personal-song-saved-preview');
        const reviewButton = row.querySelector('[data-personal-song-review]');
        if (!previewElement || !reviewButton) return;
        previewElement.textContent = toMarkdown(song);
        previewElement.hidden = false;
        reviewButton.disabled = false;
        button.textContent = 'Previewed';
    }

    async function save() {
        if (!pendingSong) return;
        const status = document.getElementById('personalSongStatus');
        const saveButton = document.getElementById('savePersonalSongBtn');
        saveButton.disabled = true;
        status.textContent = 'Preparing Markdown download…';
        try {
            downloadSongMarkdown(pendingSong);
        } catch (error) {
            status.textContent = error?.message || 'Could not create the Markdown download.';
            saveButton.disabled = false;
            return;
        }
        let song = pendingSong;
        try {
            song = await store.save(pendingSong);
        } catch (error) {
            status.textContent = `Markdown downloaded. This browser could not store a local copy: ${error?.message || 'storage unavailable'}`;
        }
        try {
            const songs = getSongs();
            songs.push(song);
            setSongs(songs);
            getSearchInput().value = '';
            clearLanguageFilter();
            updateLanguageFilterButtons();
            applySearchFilters('');
            selectSong(songs.length - 1);
        } catch (error) {
            status.textContent = error?.message || 'Markdown downloaded, but the song could not be opened.';
            saveButton.disabled = false;
        }
    }

    return {
        invalidatePreview, preview, submitForReview, submitSavedForReview,
        openSaved, previewSaved, save
    };
}
