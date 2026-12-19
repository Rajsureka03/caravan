/** The "indigo glass" look is on for everyone (Dec 18, 2026): app/layout.tsx renders html[data-look="indigo"] in the page
 *  itself, so there is no flash. This runs before paint and only removes it when this device has the `indigoGlass` switch
 *  saved as off (localStorage caravan-next.flags, as lib/flags reads it). LookSync keeps it current after load. */
export const LOOK_SCRIPT = `try{var v=JSON.parse(localStorage.getItem('caravan-next.flags')||'{}');if(v&&v.indigoGlass===false)delete document.documentElement.dataset.look}catch(e){}`;
