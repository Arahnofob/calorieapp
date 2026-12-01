/**
 * Shared by the server layout and the browser code, so it must not be a
 * "use client" module (the server would get a placeholder instead of the text).
 */
export const UI_STYLE_STORAGE_KEY = 'forkcast-style';

/** Runs before paint (inline in <head>) so the page never flashes the wrong style. */
export const UI_STYLE_BOOT_SCRIPT = `(function(){try{var s=localStorage.getItem('${UI_STYLE_STORAGE_KEY}');var r=document.documentElement;r.classList.remove('style-paper','style-mono');if(s==='paper'||s==='mono')r.classList.add('style-'+s);}catch(e){}})();`;
