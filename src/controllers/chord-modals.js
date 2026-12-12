import { renderCircleOfFifthsModal } from '../views/help.js';

export function createChordModalController({ escapeHtml }) {
    let activeChordElement = null;

    function showCircle(key) {
        if (!key || key === 'N/A') return;
        const modal = document.getElementById('circleOfFifthsModal');
        if (!modal) return;
        modal.innerHTML = renderCircleOfFifthsModal(key);
        modal.hidden = false;
        document.body.classList.add('circle-modal-open');
        modal.querySelector('.circle-fifths-modal-close')?.focus();
    }

    function closeCircle() {
        const modal = document.getElementById('circleOfFifthsModal');
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        modal.innerHTML = '';
        document.body.classList.remove('circle-modal-open');
        document.getElementById('badgeKey')?.focus();
    }

    function showChord(chordName, sourceElement) {
        const modal = document.getElementById('chordDiagramModal');
        const chord = String(chordName || '').trim();
        if (!modal || !/^[A-G](?:#|b)?(?:m|min|maj|dim|aug|sus|add|\d+)*(?:\/[A-G](?:#|b)?)?$/.test(chord)) return;
        activeChordElement = sourceElement;
        const diagramNames = chord.split('/');
        const diagramImages = diagramNames.map(name => `
        <div class="chord-diagram-item">
            <img class="chord-diagram-image" src="assets/chords/${encodeURIComponent(name)}.png" alt="${escapeHtml(name)} guitar chord diagram">
            <p class="chord-diagram-unavailable" hidden>Diagram unavailable.</p>
        </div>`).join('');
        modal.innerHTML = `
        <div class="chord-diagram-modal-backdrop" onclick="if (event.target === this) closeChordDiagram()">
            <section class="chord-diagram-modal-card${diagramNames.length > 1 ? ' slash-chord-modal' : ''}" role="dialog" aria-modal="true" aria-label="Chord diagrams">
                <header class="chord-diagram-modal-header">
                    <button class="chord-diagram-modal-close" onclick="closeChordDiagram()" aria-label="Close chord diagram">×</button>
                </header>
                <div class="chord-diagram-images${diagramNames.length > 1 ? ' chord-diagram-pair' : ''}">${diagramImages}</div>
            </section>
        </div>`;
        modal.hidden = false;
        document.body.classList.add('chord-diagram-modal-open');
        modal.querySelector('.chord-diagram-modal-close')?.focus();
        modal.querySelectorAll('.chord-diagram-image').forEach(image => {
            image.addEventListener('error', () => {
                image.hidden = true;
                const message = image.nextElementSibling;
                if (message) message.hidden = false;
            }, { once: true });
        });
    }

    function closeChord() {
        const modal = document.getElementById('chordDiagramModal');
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        modal.innerHTML = '';
        document.body.classList.remove('chord-diagram-modal-open');
        if (activeChordElement?.isConnected) activeChordElement.focus();
        activeChordElement = null;
    }

    return { showCircle, closeCircle, showChord, closeChord };
}
