import { renderDirectory, singerIcon, updateActiveDirectoryLetter } from '../views/directory.js';

export function createSongDirectoryController({ getSongs, getCurrentSongIndex, getSongList, getContentContainer, getSearchInput, selectSong, escapeHtml, showHome }) {
    let languageFilter = null;

    function renderSongList(list) {
        const songList = getSongList();
        songList.innerHTML = '';
        list.forEach(song => {
            const originalIndex = getSongs().indexOf(song);
            const genre = String(song.genre || '').trim();
            const genreMeta = genre && !['none', 'n/a'].includes(genre.toLowerCase()) ? `<span>🎵 ${escapeHtml(genre)}</span>` : '';
            const singer = String(song.singer || '').trim();
            const singerMeta = singer && !['unknown', 'none', 'n/a'].includes(singer.toLowerCase()) ? `<span>${singerIcon} ${escapeHtml(singer)}</span>` : '';
            const capo = String(song.capo || '').trim();
            const capoMeta = capo && !/^(?:none|no\s*capo|n\/a)\b/i.test(capo) ? `<span>👆 ${escapeHtml(capo)}</span>` : '';
            const item = document.createElement('div');
            item.className = `song-item ${originalIndex === getCurrentSongIndex() && getCurrentSongIndex() !== -1 ? 'active' : ''}`;
            item.dataset.songIndex = String(originalIndex);
            item.onclick = () => selectSong(originalIndex);
            item.innerHTML = `<div class="song-item-title">${escapeHtml(song.title)}</div><div class="song-meta-info">${singerMeta}${genreMeta}${capoMeta}</div>`;
            songList.appendChild(item);
        });
    }

    function updateLanguageFilterButtons() {
        document.querySelectorAll('#languageFilters [data-language]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.language === languageFilter));
            button.classList.toggle('selected', button.dataset.language === languageFilter);
        });
    }

    function renderSearchDirectory(list, term = '') {
        if (!term && !languageFilter) {
            showHome();
            return;
        }
        const languageDescription = languageFilter ? `${languageFilter} · ` : '';
        const contentContainer = getContentContainer();
        contentContainer.innerHTML = renderDirectory({
            songs: getSongs(),
            listedSongs: list,
            escapeHtml,
            title: 'Search Results',
            description: `${languageDescription}${list.length} song${list.length === 1 ? '' : 's'} found.`,
            searchable: true
        });
        contentContainer.scrollTop = 0;
        updateActiveDirectoryLetter(contentContainer);
    }

    function applySearchFilters(searchTerm = getSearchInput().value) {
        const term = searchTerm.trim().toLowerCase();
        const songs = getSongs();
        const filtered = songs.filter(song => {
            const matchesLanguage = !languageFilter || (song.language || 'Nepali') === languageFilter;
            const matchesText = !term || [song.title, song.genre, song.capo, song.singer]
                .some(value => String(value || '').toLowerCase().includes(term));
            return matchesLanguage && matchesText;
        });
        renderSongList(filtered);
        if (getCurrentSongIndex() === -1) renderSearchDirectory(filtered, term);
    }

    function toggleLanguageFilter(language) {
        languageFilter = languageFilter === language ? null : language;
        updateLanguageFilterButtons();
        applySearchFilters();
    }

    function clearLanguageFilter() { languageFilter = null; }

    return { renderSongList, applySearchFilters, updateLanguageFilterButtons, toggleLanguageFilter, clearLanguageFilter };
}
