import { guessSongKey, parseSongText } from '../state/local-songs.js';

export function createAddUpdateSongWorkflow({ store, getSongs, setSongs, selectSong, applySearchFilters, updateLanguageFilterButtons, clearLanguageFilter, getSearchInput }) {
    let pendingSong = null;
    let editContext = null;

    function clearEditing() {
        editContext = null;
        pendingSong = null;
    }

    function setSelectValue(select, value) {
        if (!select || !value) return;
        if (![...select.options].some(option => option.value === value)) {
            select.add(new Option(value, value));
        }
        select.value = value;
    }

    function loadForEdit(song) {
        const field = id => document.getElementById(id);
        const isLocalCopy = song.isPersonal === true;
        editContext = {
            filename: isLocalCopy ? song.filename : null,
            createdAt: isLocalCopy && Number.isFinite(Number(song.createdAt)) ? Number(song.createdAt) : Date.now()
        };
        field('addUpdateSongTitle').value = song.title || '';
        field('addUpdateSongSinger').value = song.singer || '';
        field('addUpdateSongCapo').value = song.capo || '';
        field('addUpdateSongGenre').value = song.genre || '';
        field('addUpdateSongStrumming').value = song.strumming || '';
        setSelectValue(field('addUpdateSongKey'), /^(?:n\/a|none)$/i.test(song.key || '') ? '' : song.key);
        setSelectValue(field('addUpdateSongLanguage'), song.language || 'Nepali');
        field('addUpdateSongText').value = (song.lines || []).map(line => line.text ?? '').join('\n');
        invalidatePreview();
        field('addUpdateSongStatus').textContent = 'Song loaded. Preview your changes, then download a local copy or send it for review.';
    }

    function invalidatePreview() {
        pendingSong = null;
        const preview = document.getElementById('addUpdateSongPreview');
        const previewButton = document.getElementById('previewAddUpdateSongBtn');
        const saveButton = document.getElementById('saveAddUpdateSongBtn');
        const submitButton = document.getElementById('submitAddUpdateSongBtn');
        const status = document.getElementById('addUpdateSongStatus');
        const title = document.getElementById('addUpdateSongTitle')?.value.trim();
        const text = document.getElementById('addUpdateSongText')?.value.trim();
        if (previewButton) previewButton.disabled = !title || !text;
        if (preview) preview.hidden = true;
        if (saveButton) saveButton.disabled = true;
        if (submitButton) submitButton.disabled = true;
        if (status) status.textContent = '';
    }

    function preview() {
        const field = id => document.getElementById(id);
        const status = field('addUpdateSongStatus');
        const previewElement = field('addUpdateSongPreview');
        const title = field('addUpdateSongTitle').value.trim();
        const lines = parseSongText(field('addUpdateSongText').value);
        if (!title || !lines.length) {
            status.textContent = 'Add a title and song text before previewing.';
            previewElement.hidden = true;
            field('saveAddUpdateSongBtn').disabled = true;
            field('submitAddUpdateSongBtn').disabled = true;
            pendingSong = null;
            return;
        }
        const keyInput = field('addUpdateSongKey').value.trim();
        if (keyInput && !/^[A-G](?:#|b)?m?$/i.test(keyInput)) {
            status.textContent = 'Enter a key such as G, F#, or Am.';
            previewElement.hidden = true;
            field('saveAddUpdateSongBtn').disabled = true;
            field('submitAddUpdateSongBtn').disabled = true;
            pendingSong = null;
            return;
        }
        const key = keyInput || guessSongKey(lines);
        const createdAt = editContext?.createdAt || Date.now();
        pendingSong = {
            filename: editContext?.filename || `personal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.md`,
            createdAt,
            isPersonal: true,
            title,
            singer: field('addUpdateSongSinger').value.trim() || 'None',
            language: field('addUpdateSongLanguage').value,
            key,
            capo: field('addUpdateSongCapo').value.trim() || 'None',
            genre: field('addUpdateSongGenre').value.trim() || 'Personal',
            strumming: field('addUpdateSongStrumming').value.trim() || 'N/A',
            lines
        };
        field('addUpdateSongPreviewMeta').textContent = `${title} · ${pendingSong.singer} · ${pendingSong.language}${key ? ` · Key: ${key}` : ''} · Capo: ${pendingSong.capo} · Genre: ${pendingSong.genre} · Strumming: ${pendingSong.strumming}`;
        field('addUpdateSongPreviewText').textContent = lines.map(line => line.text).join('\n');
        previewElement.hidden = false;
        field('saveAddUpdateSongBtn').disabled = false;
        field('submitAddUpdateSongBtn').disabled = false;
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
        const safeTitle = song.title.trim().normalize('NFC')
            .replace(/\s+/gu, '_')
            .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/gu, '')
            .replace(/^\.+/u, '')
            .replace(/[. ]+$/u, '');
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
        const row = button.closest('.add-update-song-saved-item');
        if (!song || !row) return;
        const previewElement = row.querySelector('.add-update-song-saved-preview');
        const reviewButton = row.querySelector('[data-add-update-song-review]');
        if (!previewElement || !reviewButton) return;
        previewElement.textContent = toMarkdown(song);
        previewElement.hidden = false;
        reviewButton.disabled = false;
        button.textContent = 'Previewed';
    }

    async function save() {
        if (!pendingSong) return;
        const status = document.getElementById('addUpdateSongStatus');
        const saveButton = document.getElementById('saveAddUpdateSongBtn');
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
            let songIndex = song.isPersonal
                ? songs.findIndex(existing => existing.isPersonal && existing.filename === song.filename)
                : -1;
            if (songIndex >= 0) songs[songIndex] = song;
            else {
                songIndex = songs.length;
                songs.push(song);
            }
            setSongs(songs);
            getSearchInput().value = '';
            clearLanguageFilter();
            updateLanguageFilterButtons();
            applySearchFilters('');
            clearEditing();
            selectSong(songIndex);
        } catch (error) {
            status.textContent = error?.message || 'Markdown downloaded, but the song could not be opened.';
            saveButton.disabled = false;
        }
    }

    return {
        invalidatePreview, preview, submitForReview, submitSavedForReview,
        clearEditing, loadForEdit,
        openSaved, previewSaved, save
    };
}
