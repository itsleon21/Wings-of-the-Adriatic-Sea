import './playtest-session';
import './journey/journey.css';
import './style.css';
import './flight-ui.css';
import './wood-flight.css';
import './race/race.css';
import './compass-ui.css';
import {installLanguage} from './ui/Language';
import './language.css';
import './aeroclub.css';
import './pilot-guide.css';
import './home.css';
import './instruments.css';
import './photo.css';
import {Game} from './game/Game';
import {resetJournalRecordsForRelease} from './journey/JournalRecords';
import {loadCoastAtlas} from './world/CoastalAtlas.ts';
import {homeMenu,loading,loadingFailed} from './ui/Home';
import {selectedAircraftId} from './aircraft/AircraftCatalog';
async function launch(){
if(!new URLSearchParams(location.search).has('view')){
 document.querySelector('#app')!.innerHTML='<div class="vignette"></div>'+homeMenu(selectedAircraftId());
 document.querySelectorAll<HTMLButtonElement>('.intro button').forEach(b=>b.disabled=true);
}
await loadCoastAtlas();
loading(8,'构建群岛');
await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
const app=document.querySelector<HTMLElement>('#app')!;
try{
 const resetUrl=new URL(location.href),resetToken=resetUrl.searchParams.get('resetTasks');
 try{
  const releaseKey='adriatic.tasks.reset.crossing-seas';
  if(location.protocol!=='adriatic:'&&(sessionStorage.getItem(releaseKey)!=='1'||(resetToken&&sessionStorage.getItem('adriatic.tasks.lastReset')!==resetToken))){
   const previous=sessionStorage.getItem('adriatic.journal.v1');
   if(previous)sessionStorage.setItem('adriatic.tasks.previous',previous);
   sessionStorage.removeItem('adriatic.journal.v1');
   for(const key of Object.keys(sessionStorage))if(key.startsWith('adriatic.race.')||key.startsWith('adriatic.ghost.'))sessionStorage.removeItem(key);
   sessionStorage.setItem(releaseKey,'1');
   if(resetToken)sessionStorage.setItem('adriatic.tasks.lastReset',resetToken);
  }
  if(location.protocol!=='adriatic:')resetJournalRecordsForRelease(sessionStorage);
 }catch{/* Storage may be disabled; the game can still start with a fresh journal. */}
 if(resetToken){resetUrl.searchParams.delete('resetTasks');history.replaceState(null,'',resetUrl);}
 const game=new Game(app);const stopLanguage=installLanguage(app);window.addEventListener('pagehide',()=>{stopLanguage();game.dispose();},{once:true});}
catch(error){loadingFailed(error);app.innerHTML='';const message=document.createElement('p');message.className='error';message.textContent=String(error);app.append(message);}
}
void launch();
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
