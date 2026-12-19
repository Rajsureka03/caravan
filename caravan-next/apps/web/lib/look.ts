/** Sets html[data-look="indigo"] before the first paint when the `indigoGlass` switch is on (same sources as lib/flags:
 *  ?flags= first, else localStorage caravan-next.flags), so the page never flashes the old look. LookSync keeps it current. */
export const LOOK_SCRIPT = `try{var q=new URLSearchParams(location.search).get('flags'),on=q!==null?q.split(',').indexOf('indigoGlass')>-1:!!(JSON.parse(localStorage.getItem('caravan-next.flags')||'{}')||{}).indigoGlass;if(on)document.documentElement.dataset.look='indigo'}catch(e){}`;
