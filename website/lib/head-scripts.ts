// Inline scripts that run in <head> before the first paint. A plain module (not "use client"), so
// the server layout receives the strings themselves.

export const THEME_KEY = "neem-theme";

/** Applies the saved Light / Dark / System choice, so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.dataset.theme=t;}catch(e){}})();`;

/** The intro plays once per session, on the home page, unless Reduce Motion is on. */
export const introScript = `(function(){try{var r=document.documentElement;if(["/","/fr","/ar"].indexOf(location.pathname)<0||sessionStorage.getItem("neem-intro")||matchMedia("(prefers-reduced-motion: reduce)").matches){r.dataset.intro="skip";}}catch(e){document.documentElement.dataset.intro="skip";}})();`;
