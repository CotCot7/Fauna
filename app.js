const CLIENT_ID_KEY = "fauna_google_client_id";
const TOKEN_KEY = "fauna_google_token";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
const $ = id => document.getElementById(id);
let tokenClient = null, accessToken = sessionStorage.getItem(TOKEN_KEY) || "";
let folderId = "", indexFileId = "", species = [], activeSpeciesId = null, imageUrls = [], detailPhotoUrls = [], activeDetailPhotoIndex = 0;
const coverObjectUrls = new Map(), coverRequests = new Map();
let coverRenderId = 0;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function clientId(){return localStorage.getItem(CLIENT_ID_KEY)||""}
function setDriveStatus(connected){$("driveStatus").classList.toggle("connected",connected);$("driveStatus").innerHTML=connected?"<i></i> Drive connecté":"<i></i> Drive déconnecté";$("connectBtn").textContent=connected?"Drive connecté":"Connecter Drive"}
function initTokenClient(){if(!clientId()){toast("Ajoute ton Google Client ID dans les paramètres.");$("settingsDialog").showModal();return false}
  if(!window.google?.accounts?.oauth2){toast("Le service Google n'est pas encore chargé. Réessaie.");return false}
  tokenClient=google.accounts.oauth2.initTokenClient({client_id:clientId(),scope:"https://www.googleapis.com/auth/drive.file",callback:async response=>{if(response.error){toast("Connexion Google impossible.");return}accessToken=response.access_token;sessionStorage.setItem(TOKEN_KEY,accessToken);try{await ensureDrive();await loadIndex();setDriveStatus(true);render();toast("Google Drive est connecté.")}catch(e){console.error(e);toast("Erreur Drive : "+e.message)}}});return true}
function connectDrive(){if(initTokenClient())tokenClient.requestAccessToken({prompt:"consent"})}
async function driveFetch(url,options={}){if(!accessToken)throw Error("Google Drive n'est pas connecté.");const headers={Authorization:"Bearer "+accessToken,...(options.headers||{})};const res=await fetch(url,{...options,headers});if(res.status===401){accessToken="";sessionStorage.removeItem(TOKEN_KEY);setDriveStatus(false);throw Error("Session Google expirée. Reconnecte Drive.")}if(!res.ok){const t=await res.text();throw Error("Google Drive ("+res.status+") : "+t.slice(0,180))}if(res.status===204)return null;return res.json()}
async function listFiles(q,fields="files(id,name,mimeType)"){const u=API+"/files?q="+encodeURIComponent(q)+"&fields="+encodeURIComponent(fields)+"&pageSize=100";return (await driveFetch(u)).files||[]}
async function ensureDrive(){const found=await listFiles("name='Fauna' and mimeType='application/vnd.google-apps.folder' and trashed=false");if(found.length)folderId=found[0].id;else{const f=await driveFetch(API+"/files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"Fauna",mimeType:"application/vnd.google-apps.folder"})});folderId=f.id}
  const indexes=await listFiles("'"+folderId+"' in parents and name='fauna-index.json' and trashed=false");indexFileId=indexes[0]?.id||""}
async function loadIndex(){if(!indexFileId){species=[];return}const data=await driveFetch("https://www.googleapis.com/drive/v3/files/"+indexFileId+"?alt=media");species=Array.isArray(data.species)?data.species:[]}
async function saveIndex(){if(!folderId)throw Error("Dossier Drive absent.");const body=JSON.stringify({version:1,updatedAt:new Date().toISOString(),species},null,2);if(indexFileId){await driveFetch("https://www.googleapis.com/upload/drive/v3/files/"+indexFileId+"?uploadType=media",{method:"PATCH",headers:{"Content-Type":"application/json"},body})}else{const boundary="fauna_"+Date.now();const meta={name:"fauna-index.json",parents:[folderId],mimeType:"application/json"};const multipart="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(meta)+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+body+"\r\n--"+boundary+"--";const f=await driveFetch(UPLOAD,{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body:multipart});indexFileId=f.id}}
async function uploadPhoto(file,sid){const boundary="fauna_"+crypto.randomUUID().replaceAll("-","");const meta={name:Date.now()+"_"+file.name.replace(/[^\w.\-]/g,"_"),parents:[folderId],mimeType:file.type||"image/jpeg",description:"Fauna species "+sid};const bytes=await file.arrayBuffer();const prefix=new TextEncoder().encode("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(meta)+"\r\n--"+boundary+"\r\nContent-Type: "+(file.type||"application/octet-stream")+"\r\n\r\n");const suffix=new TextEncoder().encode("\r\n--"+boundary+"--");const body=new Blob([prefix,bytes,suffix]);return driveFetch(UPLOAD,{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+boundary},body})}
async function deleteDriveFile(id){await driveFetch(API+"/files/"+id,{method:"DELETE"})}
function latestPhoto(s){const photos=s.photos||[];return photos[photos.length-1]||null}
function clearCoverCache(){coverRenderId++;for(const url of coverObjectUrls.values())URL.revokeObjectURL(url);coverObjectUrls.clear();coverRequests.clear()}
function getCoverUrl(photoId,token){
  if(coverObjectUrls.has(photoId))return Promise.resolve(coverObjectUrls.get(photoId));
  if(coverRequests.has(photoId))return coverRequests.get(photoId);
  let request;
  request=fetch(API+"/files/"+encodeURIComponent(photoId)+"?alt=media",{headers:{Authorization:"Bearer "+token}}).then(async response=>{
    if(response.status===401&&token===accessToken){accessToken="";sessionStorage.removeItem(TOKEN_KEY);setDriveStatus(false);clearCoverCache();return null}
    if(!response.ok||token!==accessToken)return null;
    const blob=await response.blob();if(!blob.type.startsWith("image/")||token!==accessToken)return null;
    const url=URL.createObjectURL(blob);coverObjectUrls.set(photoId,url);return url;
  }).catch(()=>null).finally(()=>{if(coverRequests.get(photoId)===request)coverRequests.delete(photoId)});
  coverRequests.set(photoId,request);return request;
}
async function loadCardCovers(){
  const renderId=++coverRenderId,token=accessToken;if(!token)return;
  const cards=[...$("speciesGrid").querySelectorAll(".species-card[data-cover-id]")];
  await Promise.all(cards.map(async card=>{
    const url=await getCoverUrl(card.dataset.coverId,token);
    if(!url||token!==accessToken||renderId!==coverRenderId||!card.isConnected)return;
    const img=card.querySelector(".species-image"),placeholder=card.querySelector(".cover-placeholder");
    if(!img)return;img.onerror=()=>{img.hidden=true;if(placeholder)placeholder.hidden=false};img.src=url;img.hidden=false;if(placeholder)placeholder.hidden=true;
  }));
}
function render(){const q=$("searchInput").value.toLocaleLowerCase("fr"),cat=$("categoryFilter").value,sort=$("sortSelect").value;let rows=species.filter(s=>(!q||(s.name+" "+(s.scientific||"")).toLocaleLowerCase("fr").includes(q))&&(!cat||s.category===cat));rows.sort((a,b)=>sort==="az"?a.name.localeCompare(b.name,"fr"):sort==="photos"?(b.photos?.length||0)-(a.photos?.length||0):(b.createdAt||"").localeCompare(a.createdAt||""));
  $("speciesCount").textContent=species.length;$("photoCount").textContent=species.reduce((n,s)=>n+(s.photos?.length||0),0);$("categoryCount").textContent=new Set(species.map(s=>s.category)).size;$("collectionTotal").textContent=species.length;
  const cats=[...new Set(species.map(s=>s.category))].sort();const old=$("categoryFilter").value;$("categoryFilter").innerHTML='<option value="">Toutes les catégories</option>'+cats.map(c=>`<option>${escapeHtml(c)}</option>`).join("");$("categoryFilter").value=old;
  $("speciesGrid").innerHTML=rows.map(s=>{const cover=latestPhoto(s),dex=String(species.indexOf(s)+1).padStart(3,"0");return `<article class="species-card" data-id="${escapeHtml(s.id)}" data-dex="${dex}"${cover?` data-cover-id="${escapeHtml(cover.id)}"`:""}><div class="species-cover"><span class="cover-placeholder">${escapeHtml((s.name||"?").slice(0,1).toUpperCase())}</span>${cover?`<img class="species-image" alt="${escapeHtml(s.name)}" hidden>`:""}<span class="species-chip">${escapeHtml(s.category)}</span></div><div class="species-info"><h3>${escapeHtml(s.name)}</h3><p>${escapeHtml(s.scientific||"Nom scientifique non renseigné")}</p><div class="species-meta"><span>${s.photos?.length||0} photo(s)</span><span>${escapeHtml(s.location||"Lieu non précisé")}</span></div></div></article>`}).join("");
  $("emptyState").classList.toggle("show",species.length===0);$("speciesGrid").style.display=species.length?"grid":"none";loadCardCovers();
}
function openSpeciesForm(s=null){$("speciesForm").reset();$("speciesId").value=s?.id||"";$("commonName").value=s?.name||"";$("scientificName").value=s?.scientific||"";$("speciesCategory").value=s?.category||"Oiseau";$("speciesLocation").value=s?.location||"";$("speciesNotes").value=s?.notes||"";$("speciesDialogTitle").textContent=s?"Modifier l'espèce":"Ajouter une espèce";$("speciesDialog").showModal()}
function showDetailPhoto(index){
  const photos=species.find(x=>x.id===activeSpeciesId)?.photos||[];
  if(!photos.length){activeDetailPhotoIndex=0;$("detailMainPhoto").hidden=true;$("stagePlaceholder").hidden=false;$("stageCounter").textContent="0 / 0";$("photoPrevious").disabled=true;$("photoNext").disabled=true;return}
  activeDetailPhotoIndex=(index+photos.length)%photos.length;
  const url=detailPhotoUrls[activeDetailPhotoIndex];
  $("detailMainPhoto").hidden=!url;$("detailMainPhoto").src=url||"";$("detailMainPhoto").alt=species.find(x=>x.id===activeSpeciesId)?.name||"";
  $("stagePlaceholder").hidden=Boolean(url);$("stagePlaceholder").innerHTML=url?"":"Chargement de la photographie…";
  $("stageCounter").textContent=(activeDetailPhotoIndex+1)+" / "+photos.length;
  $("photoPrevious").disabled=photos.length<2;$("photoNext").disabled=photos.length<2;
}
async function showDetail(id){
  activeSpeciesId=id;const s=species.find(x=>x.id===id);if(!s)return;
  imageUrls.forEach(URL.revokeObjectURL);imageUrls=[];detailPhotoUrls=[];
  const photos=s.photos||[];activeDetailPhotoIndex=Math.max(0,photos.length-1);
  $("detailCategory").textContent=(s.category||"Autre").toUpperCase();$("detailType").textContent=s.category||"Autre";
  $("detailName").textContent=s.name;$("detailScientific").textContent=s.scientific||"";
  $("detailNumber").textContent="N° "+String(species.indexOf(s)+1).padStart(3,"0");
  $("detailLocation").textContent=s.location||"Non renseigné";
  $("detailPhotoCount").textContent=photos.length;
  $("albumPhotoCount").textContent=photos.length+" photographie(s)";
  $("detailNotes").textContent=s.notes||"";$("notesPlaceholder").hidden=Boolean(s.notes);
  $("photoGrid").innerHTML="";detailPhotoUrls=Array(photos.length).fill(null);showDetailPhoto(activeDetailPhotoIndex);
  $("detailDialog").showModal();
  for(const p of photos){const tile=document.createElement("div");tile.className="photo-tile";tile.innerHTML='<div class="photo-loading">Chargement…</div><button class="photo-delete" aria-label="Supprimer la photo">×</button>';$("photoGrid").append(tile);tile.querySelector("button").onclick=()=>removePhoto(id,p.id);}
  const tiles=[...$("photoGrid").children];
  for(let i=0;i<photos.length;i++){
    try{
      const r=await fetch(API+"/files/"+encodeURIComponent(photos[i].id)+"?alt=media",{headers:{Authorization:"Bearer "+accessToken}});
      if(!r.ok)throw Error();const url=URL.createObjectURL(await r.blob());imageUrls.push(url);detailPhotoUrls[i]=url;
      const img=document.createElement("img");img.src=url;img.alt=s.name;tiles[i].replaceChildren(img,tiles[i].querySelector("button"));
      if(i===activeDetailPhotoIndex)showDetailPhoto(i);
    }catch(e){tiles[i].querySelector(".photo-loading")?.replaceWith(document.createTextNode("Photo indisponible"));if(i===activeDetailPhotoIndex){$("stagePlaceholder").hidden=false;$("stagePlaceholder").textContent="Photo indisponible"}}
  }
}
async function removePhoto(sid,pid){if(!confirm("Supprimer cette photo de Drive et de la fiche ?"))return;try{await deleteDriveFile(pid);const cachedUrl=coverObjectUrls.get(pid);if(cachedUrl)URL.revokeObjectURL(cachedUrl);coverObjectUrls.delete(pid);coverRequests.delete(pid);const s=species.find(x=>x.id===sid);s.photos=s.photos.filter(p=>p.id!==pid);s.coverId=latestPhoto(s)?.id||"";await saveIndex();await showDetail(sid);render();toast("Photo supprimée.")}catch(e){toast(e.message)}}
async function saveSpecies(e){e.preventDefault();const id=$("speciesId").value||crypto.randomUUID();const existing=species.find(s=>s.id===id);const s={id,name:$("commonName").value.trim(),scientific:$("scientificName").value.trim(),category:$("speciesCategory").value,location:$("speciesLocation").value.trim(),notes:$("speciesNotes").value.trim(),photos:existing?.photos||[],coverId:existing?.coverId||"",createdAt:existing?.createdAt||new Date().toISOString()};if(existing)Object.assign(existing,s);else species.unshift(s);try{if(accessToken)await saveIndex();else localStorage.setItem("fauna_local_species",JSON.stringify(species));$("speciesDialog").close();render();toast(accessToken?"Fiche enregistrée dans Drive.":"Fiche enregistrée localement. Connecte Drive pour synchroniser.")}catch(err){toast(err.message)}}
async function addPhotos(files){if(!files.length)return;if(!accessToken){toast("Connecte Google Drive avant d'importer des photos.");return}const s=species.find(x=>x.id===activeSpeciesId);if(!s)return;try{for(const file of files){if(!file.type.startsWith("image/"))continue;const f=await uploadPhoto(file,s.id);s.photos.push({id:f.id,name:file.name,mimeType:file.type,addedAt:new Date().toISOString()});s.coverId=f.id}await saveIndex();await showDetail(s.id);render();toast(files.length+" photo(s) ajoutée(s) dans Drive.")}catch(e){console.error(e);toast(e.message)}}
async function editActive(){const s=species.find(x=>x.id===activeSpeciesId);$("detailDialog").close();openSpeciesForm(s)}
async function deleteActive(){const s=species.find(x=>x.id===activeSpeciesId);if(!s||!confirm("Supprimer la fiche « "+s.name+" » et toutes ses photos de Drive ?"))return;try{for(const p of s.photos||[])await deleteDriveFile(p.id);species=species.filter(x=>x.id!==s.id);await saveIndex();$("detailDialog").close();render();toast("Fiche supprimée.")}catch(e){toast(e.message)}}
function bind(){
  ["addSpeciesHero","addSpeciesTop","emptyAdd"].forEach(id=>$(id).onclick=()=>openSpeciesForm());
  $("connectBtn").onclick=connectDrive;
  $("settingsBtn").onclick=()=>{$("clientIdInput").value=clientId();$("settingsDialog").showModal()};
  $("saveSettings").onclick=()=>{const v=$("clientIdInput").value.trim();if(v)localStorage.setItem(CLIENT_ID_KEY,v);$("settingsDialog").close();toast("Configuration enregistrée. Connecte Google Drive.")};
  $("disconnectBtn").onclick=()=>{if(accessToken&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(accessToken,()=>{});accessToken="";folderId="";indexFileId="";sessionStorage.removeItem(TOKEN_KEY);clearCoverCache();setDriveStatus(false);$("settingsDialog").close();toast("Drive déconnecté.")};
  document.querySelectorAll(".closeDialog").forEach(b=>b.onclick=()=>b.closest("dialog").close());
  $("speciesForm").onsubmit=saveSpecies;$("searchInput").oninput=render;$("categoryFilter").onchange=render;$("sortSelect").onchange=render;
  $("speciesGrid").onclick=e=>{const card=e.target.closest(".species-card");if(card)showDetail(card.dataset.id)};
  $("backToCollection").onclick=()=>$("detailDialog").close();
  $("photoPrevious").onclick=()=>showDetailPhoto(activeDetailPhotoIndex-1);$("photoNext").onclick=()=>showDetailPhoto(activeDetailPhotoIndex+1);
  $("editSpecies").onclick=editActive;$("deleteSpecies").onclick=deleteActive;
  $("photoInput").onchange=e=>{addPhotos([...e.target.files]);e.target.value=""};
}
async function boot(){bind();const local=localStorage.getItem("fauna_local_species");if(local){try{species=JSON.parse(local)}catch{}}render();if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});if(accessToken){try{await ensureDrive();await loadIndex();setDriveStatus(true);render()}catch(e){accessToken="";sessionStorage.removeItem(TOKEN_KEY);setDriveStatus(false)}}}
document.addEventListener("DOMContentLoaded",boot);