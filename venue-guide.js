(function(){
  let activeFilter='all';
  const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=value=>String(value||'').toUpperCase().replace(/LECTURE|THEATRE|TUTORIAL|ROOM|STUDIO|LABORATORY/g,'').replace(/[^A-Z0-9+]/g,'');
  const terms=venue=>[venue.facility,...venue.aliases].map(norm).filter(Boolean).sort((a,b)=>b.length-a.length);
  function findVenue(input){
    const query=norm(input);if(!query)return null;
    let best=null,bestScore=0;
    for(const venue of window.NTU_VENUES||[]){for(const term of terms(venue)){let score=0;if(query===term)score=1000+term.length;else if(query.includes(term))score=500+term.length;else if(term.includes(query)&&query.length>=4)score=100+query.length;if(score>bestScore){best=venue;bestScore=score}}}
    return bestScore>=104?best:null;
  }
  const classLocations=()=>[...new Set((window.getPlannerState?.()?.items||[]).filter(i=>i.type==='class'&&i.location).map(i=>i.location))];
  const myVenueIds=()=>new Set(classLocations().map(findVenue).filter(Boolean).map(v=>v.id));
  function card(venue,isMine=false){return `<article class="venue-card" data-venue-id="${venue.id}" tabindex="0"><div class="venue-card-top"><span class="venue-area">${h(venue.area)}</span>${isMine?'<span class="my-room">My class</span>':''}</div><h3>${h(venue.facility)}</h3><p>${h(venue.address)}</p><div class="venue-meta">${venue.capacity?`<span>Fits ${venue.capacity}</span>`:''}<span class="${venue.verified?'verified':'needs-check'}">${venue.verified?'NTU verified':'Needs verification'}</span></div><button class="text-button" type="button">View room guide →</button></article>`}
  function renderLocations(){
    const holder=document.querySelector('#venueResults');if(!holder)return;
    const search=(document.querySelector('#venueSearch')?.value||'').trim().toLowerCase(),mine=myVenueIds();
    let list=(window.NTU_VENUES||[]).filter(v=>v.area!=='Online');
    if(activeFilter==='my')list=list.filter(v=>mine.has(v.id));else if(activeFilter!=='all')list=list.filter(v=>v.area===activeFilter);
    if(search)list=list.filter(v=>[v.area,v.facility,v.address,...v.aliases].join(' ').toLowerCase().includes(search));
    list.sort((a,b)=>(mine.has(b.id)-mine.has(a.id))||a.area.localeCompare(b.area)||a.facility.localeCompare(b.facility,undefined,{numeric:true}));
    holder.innerHTML=list.length?list.map(v=>card(v,mine.has(v.id))).join(''):'<div class="empty panel">No matching room found. Try the room code without brackets.</div>';
    const total=classLocations().length,matched=classLocations().filter(findVenue).length,summary=document.querySelector('#venueMatchSummary');if(summary)summary.textContent=total?`${matched} of ${total} class locations matched`:`${(window.NTU_VENUES||[]).length-1} rooms available`;
  }
  function mapUrl(venue,fallback){const query=venue?.mapQuery||fallback;return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`}
  function photoUrl(venue){return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${venue.facility} ${venue.area} NTU Singapore`)}`}
  function openVenueGuide(locationOrId){
    const venue=(window.NTU_VENUES||[]).find(v=>v.id===locationOrId)||findVenue(locationOrId),raw=(window.NTU_VENUES||[]).find(v=>v.id===locationOrId)?.facility||locationOrId;
    if(venue?.area==='Online')return window.toast?.('This is an online class');
    const dialog=document.querySelector('#venueDialog'),content=document.querySelector('#venueDialogContent');if(!dialog||!content)return;
    if(!venue){content.innerHTML=`<div class="venue-dialog-head"><div><p class="kicker">ROOM NOT MATCHED YET</p><h2>${h(raw)}</h2></div><button class="close" data-close-venue aria-label="Close">×</button></div><div class="unknown-room"><span>⌖</span><h3>We only have general directions for this venue</h3><p>Open map directions now. If this is one of your regular rooms, a photo of the entrance sign and nearest directory would help us verify it.</p></div><div class="venue-dialog-actions"><button class="secondary" data-close-venue>Close</button><a class="primary" href="${mapUrl(null,`${raw}, Nanyang Technological University, Singapore`)}" target="_blank" rel="noopener">Open map directions ↗</a></div>`;dialog.showModal();return}
    const signCode=venue.verified?venue.address.split(/[, (]/)[0]:venue.facility;
    content.innerHTML=`<div class="venue-dialog-head"><div><p class="kicker">${h(venue.area)}</p><h2>${h(venue.facility)}</h2></div><button class="close" data-close-venue aria-label="Close">×</button></div><div class="venue-hero"><div class="venue-pin">⌖</div><div><span class="${venue.verified?'verified':'needs-check'}">${venue.verified?'Matched to NTU room data':'Needs exact-room verification'}</span><h3>${h(venue.address)}</h3>${venue.capacity?`<p>Room capacity: ${venue.capacity}</p>`:''}</div></div><section class="official-room-record"><div class="official-room-title"><div><p class="kicker">${venue.verified?'OFFICIAL ROOM RECORD':'CURRENT LOCATION RECORD'}</p><h3>${h(venue.facility)}</h3></div><span class="${venue.verified?'verified':'needs-check'}">${venue.verified?'This room only':'Check on arrival'}</span></div><dl><div><dt>Room code</dt><dd>${h(signCode)}</dd></div><div><dt>Exact location</dt><dd>${h(venue.address)}</dd></div><div><dt>Campus area</dt><dd>${h(venue.area)}</dd></div>${venue.capacity?`<div><dt>Capacity</dt><dd>${venue.capacity} people</dd></div>`:''}</dl><p>${venue.verified?`Verified using ${h(venue.source)}. Only this selected room is shown here.`:`${h(venue.source)}. The app shows only the information confirmed for this selected room.`}</p></section>${venue.note?`<div class="venue-caution"><strong>Before you go</strong><p>${h(venue.note)}</p></div>`:''}<div class="freshie-steps"><h3>Freshie directions</h3><ol><li>Use the map button to reach <strong>${h(venue.area)}</strong>.</li><li>Look for <strong>${h(signCode)}</strong> on campus directory signs.</li><li>Follow the level or basement number shown above. Campus signs take priority if anything has changed.</li></ol></div><div class="venue-dialog-actions"><a class="secondary" href="${photoUrl(venue)}" target="_blank" rel="noopener">Room photos ↗</a><a class="primary" href="${mapUrl(venue,raw)}" target="_blank" rel="noopener">Directions ↗</a></div><p class="venue-limit">Room photos open as a live Google image search so outdated or copyrighted images are not copied into the app. Google Maps is used only as a free building-level fallback. No unsupported NTU Omnibus deep link is invented.</p>`;
    dialog.showModal();
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelector('#venueSearch')?.addEventListener('input',renderLocations);
    document.querySelector('#clearVenueSearch')?.addEventListener('click',()=>{document.querySelector('#venueSearch').value='';renderLocations()});
    document.querySelector('#venueQuickFilters')?.addEventListener('click',e=>{const button=e.target.closest('[data-venue-filter]');if(!button)return;activeFilter=button.dataset.venueFilter;document.querySelectorAll('[data-venue-filter]').forEach(b=>b.classList.toggle('active',b===button));renderLocations()});
    document.querySelector('#venueResults')?.addEventListener('click',e=>{const card=e.target.closest('[data-venue-id]');if(card)openVenueGuide(card.dataset.venueId)});
    document.querySelector('#venueResults')?.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-venue-id]'))openVenueGuide(e.target.dataset.venueId)});
    document.querySelector('#venueDialog')?.addEventListener('click',e=>{if(e.target===e.currentTarget||e.target.closest('[data-close-venue]'))e.currentTarget.close()});
    renderLocations();
  });
  window.findVenue=findVenue;window.renderLocations=renderLocations;window.openVenueGuide=openVenueGuide;
})();
