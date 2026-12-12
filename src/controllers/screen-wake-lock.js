export function createScreenWakeLockController() {
    let enabled = false;
    let wakeLock = null;
    let noticeFadeTimeout = null;
    let noticeTimeout = null;

    function updateButton() {
        const button = document.getElementById('screenAwakeBtn');
        if (!button) return;
        button.classList.toggle('btn-primary', enabled);
        button.setAttribute('aria-pressed', String(enabled));
        button.setAttribute('aria-label', `${enabled ? 'Disable' : 'Enable'} keep screen awake`);
        button.title = `${enabled ? 'Disable' : 'Enable'} keep screen awake`;
    }

    async function request() {
        if (!enabled || !('wakeLock' in navigator) || document.visibilityState !== 'visible' || wakeLock) return;
        try {
            wakeLock = await navigator.wakeLock.request('screen');
            wakeLock.addEventListener('release', () => { wakeLock = null; });
        } catch (error) {
            console.warn('Screen wake lock is unavailable:', error);
        }
    }

    async function release() {
        if (!wakeLock) return;
        try { await wakeLock.release(); } catch (error) { console.warn('Could not release wake lock:', error); }
        wakeLock = null;
    }

    function showNotice(message) {
        const notice = document.getElementById('screenAwakeNotice');
        if (!notice) return;
        notice.textContent = message;
        clearTimeout(noticeFadeTimeout);
        clearTimeout(noticeTimeout);
        notice.classList.remove('is-fading');
        notice.hidden = false;
        noticeFadeTimeout = setTimeout(() => notice.classList.add('is-fading'), 4500);
        noticeTimeout = setTimeout(() => {
            notice.hidden = true;
            notice.classList.remove('is-fading');
            noticeFadeTimeout = null;
            noticeTimeout = null;
        }, 5000);
    }

    function toggle() {
        enabled = !enabled;
        updateButton();
        if (enabled) {
            request();
            showNotice('Always Awake Screen Turned On. Turn off when not in use.');
        }
        else {
            release();
            showNotice('Always Awake Screen Turned Off');
        }
    }

    updateButton();
    return { toggle, request, release };
}
