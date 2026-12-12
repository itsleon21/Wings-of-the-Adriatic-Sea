// Keep shipyard and flight pages in the same outing. A fresh entry starts another.
try {
 const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
 const previous=document.referrer ? new URL(document.referrer) : undefined;
 const gamePages=['./','./index.html','./aircraft.html'].map(path=>new URL(path,location.href).href);
 const internal=previous && gamePages.includes(previous.origin+previous.pathname);
 if(location.protocol!=='adriatic:'&&(!internal || navigation?.type==='reload')){
  for(const key of Object.keys(sessionStorage)){
   if(key.startsWith('adriatic.') || key.startsWith('adriatic-eagle.'))sessionStorage.removeItem(key);
  }
 }
}catch{/* Storage can be unavailable in restricted browsing. */}
