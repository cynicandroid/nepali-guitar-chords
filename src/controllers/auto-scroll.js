export const SCROLL_SPEEDS = [0.1, 0.25, 0.5, 0.75, 1, 2];
const SCROLL_SPEED_SCALE = 0.125;

export function createAutoScrollController({ getDefaultSpeed, getDelaySeconds, getContentContainer }) {
    let active = false;
    let speed = getDefaultSpeed();
    let paused = false;
    let interval = null;
    let startTimeout = null;
    let wasAtTop = true;
    let highlightLookahead = false;
    let distanceRemainder = 0;

    function isAtTop() {
        const mobileWindowScroll = window.matchMedia('(max-width: 768px)').matches && !document.fullscreenElement;
        return mobileWindowScroll ? window.scrollY <= 1 : getContentContainer().scrollTop <= 1;
    }

    function updateSpeedLabel() {
        const label = document.getElementById('scrollSpeedLabel');
        if (label) label.innerText = `Speed: ${String(speed)}x`;
    }

    function updateEmphasis() {
        const pre = document.getElementById('songPre');
        if (!pre) return;
        const mobileWindowScroll = window.matchMedia('(max-width: 768px)').matches && !document.fullscreenElement;
        const top = mobileWindowScroll ? 0 : getContentContainer().getBoundingClientRect().top;
        const lines = [...pre.querySelectorAll('.song-line[data-scroll-group]')];
        const groups = [...new Set(lines.map(line => line.dataset.scrollGroup))];
        const groupStarts = groups.map(group => lines.find(line => line.dataset.scrollGroup === group));
        const firstVisibleGroupStart = groupStarts.find(line => line.getBoundingClientRect().bottom > top + 2);
        const visibleGroupIndex = groups.indexOf(firstVisibleGroupStart?.dataset.scrollGroup);
        const selectedGroupIndex = highlightLookahead && visibleGroupIndex >= 0
            ? Math.min(visibleGroupIndex + 1, groups.length - 1)
            : visibleGroupIndex;
        const group = groups[selectedGroupIndex];
        lines.forEach(line => line.classList.toggle('scroll-line-active', group !== undefined && line.dataset.scrollGroup === group));
    }

    function updatePlaybackButton() {
        const btn = document.getElementById('scrollPlayPauseBtn');
        if (btn) {
            btn.innerText = paused ? '▶' : '⏸';
            btn.title = paused ? 'Resume auto scroll' : 'Pause auto scroll';
        }
        const status = document.getElementById('scrollStatus');
        if (status) {
            status.setAttribute('aria-label', paused ? 'Resume auto scroll' : 'Pause auto scroll');
            status.title = paused ? 'Resume auto scroll' : 'Pause auto scroll';
            status.setAttribute('aria-pressed', String(paused));
            status.classList.toggle('paused', paused);
        }
    }

    function startInterval() {
        clearInterval(interval);
        if (!active || paused) return;
        highlightLookahead = true;
        updateEmphasis();
        const container = getContentContainer();
        distanceRemainder = 0;
        interval = setInterval(() => {
            const mobile = window.matchMedia('(max-width: 768px)').matches;
            distanceRemainder += speed * SCROLL_SPEED_SCALE;
            const distance = Math.floor(distanceRemainder);
            if (distance > 0) {
                distanceRemainder -= distance;
                if (mobile && !document.fullscreenElement) window.scrollBy(0, distance);
                else container.scrollTop += distance;
            }
            const atEnd = mobile && !document.fullscreenElement
                ? window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
                : container.scrollTop + container.clientHeight >= container.scrollHeight;
            if (atEnd) {
                paused = true;
                clearInterval(interval);
                interval = null;
                updatePlaybackButton();
            }
            updateEmphasis();
        }, 50);
    }

    function scheduleStart() {
        clearTimeout(startTimeout);
        startTimeout = null;
        clearInterval(interval);
        interval = null;
        if (!active || paused) return;
        startTimeout = setTimeout(() => {
            startTimeout = null;
            startInterval();
        }, getDelaySeconds() * 1000);
    }

    function toggle() {
        active = !active;
        const controls = document.getElementById('scrollControls');
        const btn = document.getElementById('scrollBtn');
        const status = document.getElementById('scrollStatus');
        if (active) {
            speed = getDefaultSpeed();
            highlightLookahead = false;
            updateSpeedLabel();
            paused = false;
            controls.classList.add('active');
            status.hidden = false;
            if (btn) btn.classList.add('btn-primary');
            updatePlaybackButton();
            updateEmphasis();
            wasAtTop = isAtTop();
            scheduleStart();
        } else {
            controls.classList.remove('active');
            status.hidden = true;
            clearTimeout(startTimeout);
            startTimeout = null;
            if (btn) btn.classList.remove('btn-primary');
            clearInterval(interval);
            interval = null;
            document.querySelectorAll('.song-line.scroll-line-active').forEach(line => line.classList.remove('scroll-line-active'));
        }
    }

    function handleTopChange() {
        if (!active) return;
        const atTop = isAtTop();
        if (!atTop) {
            wasAtTop = false;
            return;
        }
        if (!wasAtTop) {
            wasAtTop = true;
            paused = false;
            highlightLookahead = false;
            scheduleStart();
            updateEmphasis();
            updatePlaybackButton();
        }
    }

    function togglePlayback() {
        if (!active) return;
        paused = !paused;
        if (paused) {
            clearTimeout(startTimeout);
            startTimeout = null;
            clearInterval(interval);
            interval = null;
        } else scheduleStart();
        updatePlaybackButton();
    }

    function changeSpeed(delta) {
        const currentIndex = SCROLL_SPEEDS.indexOf(speed);
        const nextIndex = Math.max(0, Math.min(SCROLL_SPEEDS.length - 1, currentIndex + delta));
        speed = SCROLL_SPEEDS[nextIndex];
        updateSpeedLabel();
        if (active && !paused) startInterval();
    }

    function setSpeed(value) {
        speed = value;
        updateSpeedLabel();
    }

    function rescheduleIfWaiting() {
        if (startTimeout !== null) scheduleStart();
    }

    return { toggle, handleTopChange, togglePlayback, changeSpeed, updateSpeedLabel, setSpeed, rescheduleIfWaiting, isActive: () => active };
}
