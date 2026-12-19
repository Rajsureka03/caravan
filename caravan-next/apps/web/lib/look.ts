/** The app renders the light look + aura (html[data-look="light"], Dec 19, 2026). This runs before paint and switches to
 *  the black grid look (data-look="dark") only on a device that saved `lightTheme` off in caravan-next.flags (lib/flags).
 *  LookSync keeps it current after load. */
export const LOOK_SCRIPT = `try{var v=JSON.parse(localStorage.getItem('caravan-next.flags')||'{}');if(v&&v.lightTheme===false)document.documentElement.dataset.look='dark'}catch(e){}`;
