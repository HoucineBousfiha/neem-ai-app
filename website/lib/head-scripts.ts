// Inline scripts that run in <head> before the first paint. A plain module (not "use client"), so
// the server layout receives the strings themselves.

export const THEME_KEY = "neem-theme";

/** Applies the saved Light / Dark / System choice, so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.dataset.theme=t;}catch(e){}})();`;

/** Says whether the last thing used was the pointer or the keyboard, so focus rings only show for the keyboard (globals.css). */
export const inputScript = `(function(){var r=document.documentElement;addEventListener("pointerdown",function(){r.dataset.input="pointer"},true);addEventListener("keydown",function(e){if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&/^(Tab|Arrow|Enter| |Escape|Home|End)/.test(e.key))r.dataset.input="keyboard"},true)})();`;

/** The intro plays once per session, on the home page, unless Reduce Motion is on. */
export const introScript = `(function(){try{var r=document.documentElement;if(["/","/fr","/ar"].indexOf(location.pathname)<0||sessionStorage.getItem("neem-intro")||matchMedia("(prefers-reduced-motion: reduce)").matches){r.dataset.intro="skip";}}catch(e){document.documentElement.dataset.intro="skip";}})();`;
