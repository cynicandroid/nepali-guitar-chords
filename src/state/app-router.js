export function createAppRouter({ renderRoute, getScrollState, restoreScroll, showExitPrompt }) {
    let restoring = false;
    let exitConfirmed = false;

    function initialize() {
        const route = history.state?.appRoute || { view: 'home' };
        if (!history.state?.appRoute) history.replaceState({ appRoute: route, appDepth: 0 }, '', location.href);
        if ((history.state?.appDepth || 0) === 0 && !history.state?.appExitGuard) {
            history.pushState({ ...history.state, appExitGuard: true }, '', location.href);
        }
        return { route, state: history.state };
    }

    function push(route) {
        if (restoring) return;
        const state = history.state || {};
        if (JSON.stringify(state.appRoute) === JSON.stringify(route)) return;
        history.replaceState({ ...state, appScroll: getScrollState() }, '', location.href);
        history.pushState({ appRoute: route, appDepth: (state.appDepth || 0) + 1 }, '', location.href);
    }

    function restore(route, entryState = history.state) {
        restoring = true;
        try {
            renderRoute(route);
        } finally {
            restoring = false;
        }
        if (entryState?.appScroll) requestAnimationFrame(() => restoreScroll(entryState.appScroll));
    }

    function goBack(fallback) {
        if ((history.state?.appDepth || 0) > 0) history.back();
        else fallback();
    }

    function handlePopState(event) {
        if (exitConfirmed) {
            exitConfirmed = false;
            history.back();
            return;
        }
        const state = event.state;
        const route = state?.appRoute || { view: 'home' };
        if ((state?.appDepth || 0) === 0 && !state?.appExitGuard) {
            restore(route, state);
            history.pushState({ ...state, appRoute: route, appDepth: 0, appExitGuard: true }, '', location.href);
            showExitPrompt();
            return;
        }
        restore(route, state);
    }

    function confirmExit() {
        exitConfirmed = true;
        history.back();
    }

    return { initialize, push, restore, goBack, handlePopState, confirmExit };
}
