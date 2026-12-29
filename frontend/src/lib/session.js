/** True only in the public GitHub Pages build, where no backend is available. */
export const isDemo = import.meta.env.VITE_DEMO === 'true';

/** The demo forgets everything when the tab closes and shares nothing with other sites on the same origin. */
export const session = isDemo ? window.sessionStorage : window.localStorage;
