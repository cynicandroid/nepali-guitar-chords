export function createAppLifecycle() {
    let deferredInstallPrompt = null;
    let waitingServiceWorker = null;
    let serviceWorkerRegistration = null;
    let reloadingForUpdate = false;

    function showAppUpdate(worker) {
        waitingServiceWorker = worker;
        const banner = document.getElementById('appUpdateBanner');
        if (banner) banner.hidden = false;
    }

    function checkForAppUpdate() {
        if (document.visibilityState !== 'visible' || !serviceWorkerRegistration) return;
        serviceWorkerRegistration.update().catch(error => console.warn('App update check failed:', error));
    }

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(registration => {
            serviceWorkerRegistration = registration;
            if (registration.waiting && navigator.serviceWorker.controller) showAppUpdate(registration.waiting);
            registration.addEventListener('updatefound', () => {
                const installingWorker = registration.installing;
                if (!installingWorker) return;
                installingWorker.addEventListener('statechange', () => {
                    if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) showAppUpdate(installingWorker);
                });
            });
            registration.update().catch(error => console.warn('App update check failed:', error));
            window.addEventListener('pageshow', checkForAppUpdate);
        }).catch(error => console.warn('Service worker registration failed:', error));

        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!reloadingForUpdate) return;
            reloadingForUpdate = false;
            window.location.reload();
        });
        document.getElementById('applyAppUpdate')?.addEventListener('click', () => {
            if (!waitingServiceWorker) return;
            reloadingForUpdate = true;
            waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
        });
        document.getElementById('dismissAppUpdate')?.addEventListener('click', () => {
            document.getElementById('appUpdateBanner').hidden = true;
        });
    }

    function isAppInstalled() {
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function setupInstallPrompt() {
        if (isAppInstalled()) return;
        const installButton = document.getElementById('installBtn');
        if (!installButton) return;
        installButton.hidden = false;
        window.addEventListener('beforeinstallprompt', event => {
            event.preventDefault();
            deferredInstallPrompt = event;
            installButton.hidden = false;
        });
        window.addEventListener('appinstalled', () => {
            deferredInstallPrompt = null;
            installButton.hidden = true;
        });
    }

    function showInstallHelp() {
        const modal = document.getElementById('installHelpModal');
        if (!modal) return;
        modal.hidden = false;
        modal.querySelector('.install-help-close')?.focus();
    }

    function closeInstallHelp() {
        const modal = document.getElementById('installHelpModal');
        if (modal) modal.hidden = true;
    }

    function getInstallInstructions() {
        const userAgent = navigator.userAgent;
        const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
        const isAndroid = /Android/i.test(userAgent);
        const isFirefox = /Firefox/i.test(userAgent);
        const isSafari = /Safari/i.test(userAgent) && !/Chrome|CriOS|Android/i.test(userAgent);
        const isWindows = /Windows/i.test(userAgent);
        const isMac = /Macintosh|Mac OS X/i.test(userAgent);
        if (isIOS) return 'On iPhone or iPad: open your browser’s Share menu, choose “Add to Home Screen,” then tap Add.';
        if (isAndroid && isFirefox) return 'In Firefox for Android: open the browser menu and choose “Install” or “Add to Home screen.”';
        if (isAndroid) return 'In Android Chrome: open the browser menu and choose “Install app” or “Add to Home screen.”';
        if (isWindows) return 'In Chrome or Edge on Windows: choose the Install icon in the address bar, or open the browser menu and choose “Install app.”';
        if (isMac && isSafari) return 'In Safari on macOS: open the File menu and choose “Add to Dock.”';
        if (isMac) return 'In Chrome or Edge on macOS: choose the Install icon in the address bar, or choose “Install app” from the browser menu.';
        return 'Open your browser menu and choose “Install app” or “Add to Home Screen.”';
    }

    async function installApp() {
        const installButton = document.getElementById('installBtn');
        if (!deferredInstallPrompt) {
            if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) showInstallHelp();
            else alert(getInstallInstructions());
            return;
        }
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') installButton.hidden = true;
        deferredInstallPrompt = null;
    }

    return { registerServiceWorker, setupInstallPrompt, installApp, showInstallHelp, closeInstallHelp, checkForAppUpdate };
}
