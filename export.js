'use strict';
const $=id=>document.getElementById(id),card=canvas(1000,1393),view=$('view'),statusLine=$('status'),save=$('save'),share=$('share'),input=$('input');
const cities={dc:{name:'Вашингтон',lat:38.907,lon:-77.037},sp:{name:'Сан-Паулу',lat:-23.55,lon:-46.63},bj:{name:'Пекин',lat:39.904,lon:116.407},none:null};
const demo={home:{name:'Париж',lat:48.857,lon:2.35},countries:'FR GB IE SE DE PL IT ES PT MA EG KE GR'.split(' ').map(iso2=>({iso2,status:'visited',cities:[]}))};
const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const names=new Set(['RU','TR','AM','KZ','GE','AZ']);
let initials='TL',profile,shared,url,serial=0;
function pt(x,s,u,v,font,color,align){x.font=font;x.fillStyle=color;x.textAlign=align;x.textBaseline='alphabetic';x.fillText(s,u,v)}
const img=async src=>{const im=new Image();im.src=src;await im.decode();return im};
const json=async path=>(await fetch(path)).json();
function canvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
async function raster(path){
 const im=await img(path),w=im.width,h=im.height,c=canvas(w,h),x=c.getContext('2d');x.drawImage(im,0,0);
 const src=x.getImageData(0,0,w,h).data;c.width=0;
 const a=new Uint8Array(w*h);
 for(let j=0;j<a.length;j++)a[j]=path==='land.webp'?Math.min(255,Math.max(0,128+(src[j*4]-src[j*4+2])*2)):src[4*j];
 return a;
}
const assets=Promise.all([json('atlas.json'),json('borders-hi.json').then(rings),raster('terrain.webp'),raster('lights.webp'),raster('land.webp'),document.fonts.load('600 42px Manrope')]);
function layers(cam,rock,light,hue){
 const size=1120,shade=canvas(size,size),cities=canvas(size,size),x=shade.getContext('2d'),y=cities.getContext('2d'),a=x.createImageData(size,size),b=y.createImageData(size,size);
 const p=cam.lat*D2R,l=cam.lon*D2R,cp=Math.cos(p),sp=Math.sin(p);
 for(let i=0;i<size*size;i++){
   const u=(i%size+.5)/560-1,v=1-(Math.floor(i/size)+.5)/560,r=1-u*u-v*v;
   if(r<0)continue;
   const z=Math.sqrt(r),lon=l+Math.atan2(u,z*cp-v*sp),lat=Math.asin(v*cp+z*sp);
   const col=(Math.round(2048+lon*2048/Math.PI)+4096)&4095,row=Math.min(2047,Math.max(0,Math.round(1024-lat*2048/Math.PI)));
   const j=i*4,t=rock[row*4096+col],g=Math.max(0,light[(row>>1)*2048+(col>>1)]-10);
   const warm=(hue[(row>>3)*512+(col>>3)]-128)*.09-Math.max(0,Math.abs(lat)-.88)*12;
   a.data[j]=t+warm;a.data[j+1]=t;a.data[j+2]=t-warm;a.data[j+3]=255;
   b.data[j]=b.data[j+1]=b.data[j+2]=g;b.data[j+3]=255;
 }
 x.putImageData(a,0,0);y.putImageData(b,0,0);return {shade,cities};
}
function cameraFor(home,points){
 if(!home&&!points.length)return {lat:30,lon:49};
 const pts=points.map(([lat,lon])=>toVec(lon,lat));
 let best=-Infinity,cam;
 const seeds=home?[home]:points.map(([lat,lon])=>({lat,lon}));
 for(const anchor of seeds){
   for(const dl of (home?[-32,-20,-10,0,11,22,32]:[0]))for(const dp of (home?[-26,-19,-12]:[-18])){
     const lon=anchor.lon+dl,lat=Math.max(-90,Math.min(88,anchor.lat+dp)),[a,b,c]=toVec(lon,lat);
     const score=pts.reduce((s,[x,y,z])=>s+Math.max(0,x*a+y*b+z*c+.02),0)/Math.max(1,pts.length)-.00012*(dl-11)**2-.00065*(dp+26)**2;
     if(score>best){best=score;cam={lon,lat}}
   }
 }
 return cam;
}
const output=$('output'), group=$('variants');
let selected=2, encoding=0;
const formats=[['0',100,0],['А',94,32],['Б',90,56],['В',86,81]];
formats.forEach(([label,pct],i)=>{
 const btn=document.createElement('button');
 btn.innerHTML=label+'<small>'+pct+'%</small>';
 btn.onclick=()=>{selected=i;encodePNG().catch(failed)};
 group.append(btn);
});
function failed(){statusLine.textContent='Не удалось создать PNG. Выберите вариант заново.'}
async function encodePNG(){
 const job=++encoding, version=serial;
 clearFile();
 const [label,pct,pad]=formats[selected];
 for(const [i,btn] of [...group.children].entries())btn.setAttribute('aria-pressed',String(i===selected));
 output.width=1000+2*pad;output.height=1393+2*pad;
 const c=output.getContext('2d',{alpha:false});
 c.fillStyle='#000';c.fillRect(0,0,output.width,output.height);c.drawImage(card,pad,pad);
 $('size').textContent='PNG  ·  '+output.width+' × '+output.height+'  ·  '+(pad?'поля '+pad+' пикс.':'без полей');
 const blob=await new Promise(r=>output.toBlob(r,'image/png'));
 if(job!==encoding||version!==serial)return;
 if(!blob||blob.type!=='image/png')throw Error('PNG');
 const fileName='Travel Lights — '+label+' '+pct+'.png';
 shared=new File([blob],fileName,{type:'image/png'});
 url=URL.createObjectURL(shared);save.href=url;save.download=fileName;save.hidden=false;share.disabled=false;
 $('timing').textContent='PNG · '+(blob.size/1e6).toFixed(2)+' МБ';
}
function clearFile(){if(url)URL.revokeObjectURL(url);url=null;shared=null;save.hidden=true;save.removeAttribute('href');share.disabled=true}
async function update(raw,personal){
 const id=++serial,start=performance.now();clearFile();group.inert=true;$('wait').hidden=false;view.disabled=true;
 try{
 const [atlas,hi,rock,light,hue]=await assets;
 const d=raw.data||raw;
 if(!Array.isArray(d.countries)||d.countries.length>1000)throw Error('format');
 const visited=new Map(),continents=new Set();let towns=0;
 for(const co of d.countries){
   if(!co||co.status==='wish'||co.transit===true||co.status==='transit')continue;
   const iso=String(co.iso2||'').toUpperCase();
   if(!Object.hasOwn(atlas,iso))throw Error('catalog');
   if(visited.has(iso))continue;
   const list=!personal&&atlas[iso][2]?[{lat:atlas[iso][2][0],lon:atlas[iso][2][1]}]:Array.isArray(co.cities)?co.cities:[];
   visited.set(iso,list.find(valid));towns+=list.length;continents.add(names.has(iso)?'europe':atlas[iso][1]);
 }
 const codes=[...visited.keys()],n=codes.length,caps={},ids=new Set();
 for(const [k,city] of visited){ids.add(atlas[k][0]);caps[k]=city?[city.lat,city.lon]:atlas[k][2]}
 const original=valid(d.home)?d.home:null,home=view.value==='own'?original:cities[view.value];
 const camera=cameraFor(home,Object.values(caps).filter(Array.isArray));
 const [flags,avatar]=await Promise.all([Promise.all(codes.map(k=>img(atlas[k][3]).catch(()=>null))),/^data:image\/(jpeg|png|webp);base64,/i.test(raw.avatar)?img(raw.avatar).catch(()=>null):null]);
 if(id!==serial)return;
 initials=String(d.ownerName||'TL').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase().slice(0,2)||'TL';
 const {shade,cities:lights}=layers(camera,rock,light,hue);
 const x=card.getContext('2d');card.width=1000;x.save();x.beginPath();x.roundRect(0,0,1000,1393,38);x.clip();
 render(card,x,{avatar,acc:{ink:'#ba9aff'},pt,SANS:'Manrope,system-ui,sans-serif'},{mode:'soft',full:n>0,shade,flags,caps,ids,hi,cities:lights,codes,parts:[1,1,2,0,1],sample:[towns,continents.size],lab,review:true,look:2,glint:555,layout:n?globalGrid(n,3):null,equal:true,study:true,diameter:104,curved:true,polish:true,camera,home});
 output.setAttribute("aria-label",card.getAttribute("aria-label")||"Паспорт путешественника");
 x.restore();shade.width=lights.width=0;
 const drawn=performance.now();$('wait').hidden=true;
 profile={raw:{data:{countries:d.countries.map(c=>({iso2:c.iso2,status:c.status,transit:c.transit,cities:c.cities?.map(({lat,lon})=>({lat,lon}))})),ownerName:d.ownerName,home:original},avatar:raw.avatar},personal};
 view.options[0].textContent=original?(original.name||'Мой дом'):'Без дома из копии';
 $('mode').textContent=view.value!=='own'?'Проверка ракурса':personal?'Мой паспорт':'Пример';
 $('reset').hidden=!personal;$('open').textContent=personal?'Сменить файл':'Выбрать JSON';
 await encodePNG();if(id!==serial)return;
 group.inert=false;view.disabled=false;
 statusLine.textContent=!personal?'Выберите резервную копию Travel Lights. Файл останется на устройстве.':view.value!=='own'?'Временный ракурс. Для своего паспорта верните первый пункт в списке.':'В Telegram уйдёт только изображение паспорта. Проверьте аватар и расположение дома.';
 }catch(e){if(id!==serial)return;$('wait').hidden=true;view.disabled=!profile;statusLine.textContent='Не удалось собрать паспорт. Проверьте файл копии или обновите страницу.'}
}
share.onclick=async()=>{
 if(!shared)return;
 const data={files:[shared]};
 try{if(navigator.share&&(!navigator.canShare||navigator.canShare(data)))await navigator.share(data);else save.click()}
 catch(e){if(e.name!=='AbortError')statusLine.textContent='Сохраните PNG и отправьте его из Telegram как файл.'}
};
$('open').onclick=()=>input.click();
input.onchange=async()=>{const f=input.files[0];input.value='';if(!f)return;
 try{const b=JSON.parse(await f.text());if(!Array.isArray((b.data||b).countries))throw Error();view.value='own';await update(b,true)}
 catch{statusLine.textContent='Выберите JSON с резервной копией Travel Lights.'}};
view.onchange=()=>update(profile.raw,profile.personal);
$('reset').onclick=()=>{profile=null;output.width=1000;card.width=1000;view.value='own';update(demo,false)};
update(demo,false);
