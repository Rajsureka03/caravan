/** The "indigo glass" look is on for everyone (Dec 18, 2026): app/layout.tsx renders html[data-look="indigo"] in the page
 *  itself, so there is no flash. This runs before paint and only removes it when this device has the `indigoGlass` switch
 *  saved as off (localStorage caravan-next.flags, as lib/flags reads it). LookSync keeps it current after load. */
/** Dec 19, 2026: likewise html[data-skin="violet"] (switch `violetGlass`), the violet glass look on top of it. */
export const LOOK_SCRIPT = `try{var v=JSON.parse(localStorage.getItem('caravan-next.flags')||'{}'),d=document.documentElement.dataset;if(v&&v.indigoGlass===false)delete d.look;if(v&&v.violetGlass===false)delete d.skin}catch(e){}`;
