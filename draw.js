const D2R=Math.PI/180;
function rings(raw){
 const res=new Map();
 for(const [code,list] of Object.entries(raw)){
   const id=code==='NCY'?'901':code,items=res.get(id)||[];
   for(const flat of list){
     const n=flat.length/2,xyz=new Float64Array(3*n);
     for(let i=0;i<n;i++)xyz.set(toVec(flat[2*i],flat[2*i+1]),3*i);
     items.push({n,xyz,flat});
   }
   res.set(id,items);
 }
 return res;
}
function toVec(lon, lat) {
  const l = lon * D2R, p = lat * D2R, cp = Math.cos(p);
  return [cp * Math.cos(l), cp * Math.sin(l), Math.sin(p)];
}
class Globe{
 constructor({lon,lat}){
 this.c0=Math.cos(lon*D2R);this.s0=Math.sin(lon*D2R);this.cp=Math.cos(lat*D2R);this.sp=Math.sin(lat*D2R);this.curv=1
 }
  ringPath(path, r, R, cx, cy, round = 0) {
    if (this.mapMode) return this.ringPathMap(path, r, R, cx, cy);
    const { xyz, n } = r;

    let out = this._out;
    if (!out || out.length < n * 6 + 6) out = this._out = new Float64Array(Math.max(n * 6 + 6, out ? out.length * 2 : 4096));
    let o = 0;
    const c0 = this.c0, s0 = this.s0, cp = this.cp, sp = this.sp;
    const cv = this.curv < 1; if (cv) this.curvFrame();
    const hz = cv ? this._hz : 0, E = cv ? this._E : 1;
    let px, py, pz, qx, qy, qz;
    { const X = xyz[3 * (n - 1)], Y = xyz[3 * (n - 1) + 1], Z = xyz[3 * (n - 1) + 2], W = X * c0 + Y * s0;
      px = Y * c0 - X * s0; py = cp * Z - sp * W; pz = sp * Z + cp * W; }
    const step = (X, Y, Z) => {
      const W = X * c0 + Y * s0;
      qx = Y * c0 - X * s0; qy = cp * Z - sp * W; qz = sp * Z + cp * W;
      const pin = pz >= hz, qin = qz >= hz;
      if (pin !== qin) {
        const t = (pz - hz) / (pz - qz);
        const ix = px + t * (qx - px), iy = py + t * (qy - py);
        const L = Math.hypot(ix, iy) || 1;
        out[o++] = ix / L * E; out[o++] = iy / L * E; out[o++] = 1;
      }
      if (qin) { if (cv) { const f = this.warpF(qz); if (f === f) { out[o++] = qx * f; out[o++] = qy * f; out[o++] = 0; } } else { out[o++] = qx; out[o++] = qy; out[o++] = 0; } }
      px = qx; py = qy; pz = qz;
    };


    const fl = r.flat, DEN = fl && R > 60 ? 0.0087 : 0, mxE = DEN ? 6 / R : 0;
    for (let i = 0; i < n; i++) {
      const X = xyz[3 * i], Y = xyz[3 * i + 1], Z = xyz[3 * i + 2];
      if (DEN) {
        const j = i ? i - 1 : n - 1, ch = Math.abs(X - xyz[3 * j]) + Math.abs(Y - xyz[3 * j + 1]) + Math.abs(Z - xyz[3 * j + 2]);
        if (ch > DEN && ch > mxE) {
          const m = Math.min(48, Math.ceil(ch / DEN)), lo0 = fl[2 * j], la0 = fl[2 * j + 1], dlo = fl[2 * i] - lo0, dla = fl[2 * i + 1] - la0;
          if (Math.abs(dlo) < 90 && o + m * 6 + 12 > out.length) { const nb = new Float64Array(out.length * 2 + m * 6); nb.set(out); out = this._out = nb; }
          if (Math.abs(dlo) < 90) for (let q = 1; q < m; q++) { const v = toVec(lo0 + dlo * q / m, la0 + dla * q / m); step(v[0], v[1], v[2]); }
        }
      }
      step(X, Y, Z);
    }
    const m = o / 3;
    if (m < 3) return;


    if (round > 0) {
      let cut = false; for (let i = 0; i < m; i++) if (out[3 * i + 2]) { cut = true; break; }
      if (!cut) {
        const P = []; let lx0 = 1e9, ly0 = 1e9;
        for (let i = 0; i < m; i++) { const x = cx + R * out[3 * i], y = cy - R * out[3 * i + 1]; if (Math.abs(x - lx0) + Math.abs(y - ly0) < 0.9) continue; P.push(x, y); lx0 = x; ly0 = y; }
        const k = P.length / 2; if (k < 4) return;
        const X = (i) => P[2 * ((i + k) % k)], Y = (i) => P[2 * ((i + k) % k) + 1];
        path.moveTo((X(-1) + X(0)) / 2, (Y(-1) + Y(0)) / 2);
        for (let i = 0; i < k; i++) {
          const l1 = Math.hypot(X(i) - X(i - 1), Y(i) - Y(i - 1)), l2 = Math.hypot(X(i + 1) - X(i), Y(i + 1) - Y(i));


          if (l1 >= 12 && l2 >= 12) {
            const ax = X(i - 1) - X(i), ay = Y(i - 1) - Y(i), bx = X(i + 1) - X(i), by = Y(i + 1) - Y(i);
            const cs = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (l1 * l2))), th = Math.acos(cs);
            if (th > 0.61 && th < 3.1) { const rr = Math.min(round, Math.tan(th / 2) * Math.min(l1, l2) / 3); path.arcTo(X(i), Y(i), X(i + 1), Y(i + 1), rr); }
            else path.lineTo(X(i), Y(i));
          } else path.lineTo(X(i), Y(i));
        }
        path.closePath(); return;
      }
    }


    const TOL = 0.9 / R;
    let lx = out[0], ly = out[1];
    path.moveTo(cx + R * lx, cy - R * ly);
    for (let i = 1; i <= m; i++) {
      const a = (i - 1) % m, b = i % m;
      if (!out[3 * b + 2] && i < m) {
        const bx = out[3 * b], by = out[3 * b + 1];
        if (Math.abs(bx - lx) + Math.abs(by - ly) < TOL && i < m - 1) continue;
        lx = bx; ly = by;
        path.lineTo(cx + R * bx, cy - R * by);
        continue;
      }
      if (out[3 * a + 2] && out[3 * b + 2]) {

        const a0 = Math.atan2(out[3 * a + 1], out[3 * a]);
        let d = Math.atan2(out[3 * b + 1], out[3 * b]) - a0;
        if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
        const steps = Math.max(2, Math.ceil(Math.abs(d) / 0.05));
        for (let s = 1; s <= steps; s++) {
          const ang = a0 + (d * s) / steps;
          path.lineTo(cx + R * E * Math.cos(ang), cy - R * E * Math.sin(ang));
        }
        lx = E * Math.cos(a0 + d); ly = E * Math.sin(a0 + d);
      } else if (i < m) {
        lx = out[3 * b]; ly = out[3 * b + 1];
        path.lineTo(cx + R * lx, cy - R * ly);
      }
    }
    path.closePath();
  }

}
function portrait(x,avatar,ink,kind,{fill,line,disk,text,grad},frame="#dadde9be"){
 const rim=disk(106,105,60),edge=grad(x.createLinearGradient(64,46,141,166),[[0,'#fcfaff'],[.46,'#9997ae'],[1,ink]]);
 fill(rim,kind===3?'#242437':'#171825');
 if(avatar){
   const k=120/Math.min(avatar.width,avatar.height);
   x.save();x.clip(rim);x.drawImage(avatar,106-k*avatar.width/2,105-k*avatar.height/2,k*avatar.width,k*avatar.height);x.restore();
 }else text(initials,106,120,44,700,'white','center');
 if(kind!==3)line(rim,kind===1?frame:edge,kind===1?3:4.5);
}
const plural=(n,a,b,c)=>n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c;
const countryWord=n=>plural(n,'страна','страны','стран');
function measureStudy(n,[towns,continents],grid,metrics,divider,gap,edge){
 const word=countryWord(n),detail=towns+' '+plural(towns,'город','города','городов')+' · '+continents+' '+plural(continents,'континент','континента','континентов');
 const number=metrics(String(n),171,700),title=metrics(word,62,600);
 const label=edge+number.left+number.right+gap;
 let size=49,sub=metrics(detail,size,500);
 while(size>30&&label+sub.left+sub.right>1000-edge)sub=metrics(detail,--size,500);
 const top=divider-gap-grid.height-(grid.rows-1)*grid.pitch;
 const baseline=top-gap-Math.max(number.down,sub.down-4);
 return {edge,word,detail,size,label,top,baseline,numX:edge+number.left,titleX:label+title.left,subX:label+sub.left};
}
function paintStudy(x,g,flags,codes,text,guides){
 const {edge,word,detail,size,label,top,baseline,numX,titleX,subX,cols,rows,pitch,width:w,height:h,align,factor}=g;
 const n=codes.length;
 text(String(n),numX,baseline,171,700);
 text(word,titleX,baseline-70,62,600,'#e2e4ec');
 text(detail,subX,baseline-4,size,500,'#c5c6d6');
 const step=g.flush?g.step:rows===1&&factor>1?77*factor:(1000-2*edge-w)/(cols-1);
 let i=0;
 for(let row=0;row<rows;row++){
   const len=g.lengths?.[row]??(align===2?Math.floor(n/rows)+(row<n%rows?1:0):Math.min(n-i,cols));
   const start=g.centered?(1000-w-(len-1)*step)/2:g.flush||rows===1||align===1?edge:edge+(cols-len)*step*(align===3?1:.5);
   for(let j=0;j<len;j++,i++){
     const u=start+j*step,v=top+pitch*row;
     if(flags[i]){
       x.save();x.beginPath();x.roundRect(u,v,w,h,Math.min(5,h*.1));x.clip();x.drawImage(flags[i],u,v,w,h);x.restore();
     }else text(codes[i],u,v+h*.78,h*.55);
   }
 }
 if(guides){
   x.save();x.fillStyle='#58f9d9cf';x.fillRect(edge-2,28,2,1337);
   x.fillRect(label-2,baseline-154,2,180);x.restore();
 }
}
function globalGrid(n,index){

 const capacity=r=>r===1?12:Math.min(r+9,2*r+6);
 let rows=1;
 while(rows*capacity(rows)<n)rows++;
 const cap=capacity(rows),avg=Math.ceil(n/rows);
 const width=rows===1?Math.min(82,Math.floor(765/n)):Math.min(62-(rows-2),Math.floor(765/cap));
 const height=Math.round(width*.75),pitch=height+Math.round(width*(rows<=3?.32:.21));
 let left=n;
 const lengths=[];
 for(let r=rows;r>0;r--){
   const target=index===1?cap:index===2?Math.ceil(left/r):Math.min(cap,Math.max(rows+7,avg));
   const len=r===1?left:Math.min(target,index===3&&rows>3?Math.ceil(left/r):cap,left-4*(r-1));
   lengths.push(len);left-=len;
 }
 return {rows,cols:rows===1?Math.max(9,n):lengths[0],lengths,width,height,pitch,align:0,factor:1};
}
const lab={measureStudy,paintStudy,portrait};
function render(c,x,{avatar,route,acc,rings,passAvatar,pt,SANS},{mode,full,shade,flags,caps,ids,hi,cities,codes=allCodes,parts,icon,sample,lab,reference,review=false,look=0,glint,layout,equal,study,guides,diameter=112,curved=false,polish=false,paths,camera,home}){
  const frame='#cdd7f398',silver=look>=2,graphite=look===3;
  const rock=[null,['#aaa496','#554f49','#211f1e'],['#9b9ba0','#48474a','#191a1e'],['#99958e','#484542','#151618']][look];
  const visited=[null,null,['#bf9aff','#924bee','#561990'],['#b59aea','#8151c9','#492373']][look];
  const cut=1520-c.height;
  const minimal=icon&&(parts[3]===1||parts[3]===2);
  const soft=mode==='soft',light=soft||mode==='light',middle=light||mode==='mid';
  const refined=middle||/^g[0-3]$/.test(mode);
  const drop=middle?54:refined?36*Number(mode[1]):0;
  const ice=mode==='ice',stone=refined||mode==='stone',night=mode==='night',variant=ice||stone||night;
  const wire=mode==='wire',map=mode==='map',r=wire?305:560,cx=500,cy=wire?413:655;
  const text=(s,a,b,size,weight=600,color='#f7f7fc',align='left')=>pt(x,s,a,b,weight+' '+size+'px '+SANS,color,align);

  const gap=40,edgeX=44.5;
  const metrics=(str,size,weight)=>{
    x.save();x.font=weight+' '+size+'px '+SANS;x.textAlign='left';x.textBaseline='alphabetic';
    const m=x.measureText(str);x.restore();
    return {left:m.actualBoundingBoxLeft,right:m.actualBoundingBoxRight,up:m.actualBoundingBoxAscent,down:m.actualBoundingBoxDescent};
  };
  let footer;
  if(equal){
    const brand=metrics('Travel Lights',48,600),caption=metrics('карта путешествий',35,500);
    const bottom=c.height-3.5-gap,base=bottom-brand.down,divider=base-brand.up-gap-2;
    footer={brand,caption,base,divider};
    if(study&&layout){
      const stats=lab.measureStudy(codes.length,sample,layout,metrics,divider,gap,edgeX);
      layout={...layout,...stats,offset:stats.baseline-(961+44-cut*.54)};
    }else if(layout){
      const number=metrics(String(codes.length),171,700);
      const details=sample[0]+(sample[0]===2?' города':' городов')+' · '+sample[1]+(sample[1]===1?' континент':' континента');
      const top=divider-gap-47-(Math.ceil(codes.length/12)-1)*layout.pitch;
      const baseline=top-gap-Math.max(number.down,metrics(details,49,500).down-4);
      layout={...layout,top,edge:edgeX,numberX:edgeX+number.left,labelX:edgeX+number.left+number.right+gap,offset:baseline-(961+44-cut*.54)};
    }
  }
  const grad=(g,colors)=>{colors.forEach(([t,k])=>g.addColorStop(t,k));return g};
  const line=(p,k,w)=>{x.strokeStyle=k;x.lineWidth=w;x.stroke(p)};
  const fill=(p,k)=>{x.fillStyle=k;x.fill(p)};
  const disk=(u,v,r)=>{const a=new Path2D();a.arc(u,v,r,0,Math.PI*2);return a};
  const glow=(a,b,r,k)=>fill(disk(a,b,r),grad(x.createRadialGradient(a,b,0,a,b,r),[[0,k],[1,k.slice(0,7)+'00']]));
  const band=(a,b,cs)=>grad(x.createLinearGradient(0,a,0,b),cs);
  x.fillStyle=band(0,1520,[[0,'#0c0e18'],[.46,'#05070e'],[1,'#06070b']]);x.fillRect(0,0,1000,1520);
  x.save();x.translate(0,drop-cut*.14);

  if(diameter!==112){
    const ratio=diameter/112;
    x.translate(cx,cy-r);x.scale(ratio,ratio);x.translate(-cx,r-cy);
  }
  const globe=new Globe(camera);
  const project=(lon,lat)=>{
    if(map)return [500+lon*2.7,484-lat*3.52,1];
    const a=(lon-camera.lon)*Math.PI/180,b=lat*Math.PI/180,t=camera.lat*D2R;
    return [cx+r*Math.sin(a)*Math.cos(b),cy-r*(Math.sin(b)*Math.cos(t)-Math.cos(b)*Math.cos(a)*Math.sin(t)),Math.sin(b)*Math.sin(t)+Math.cos(b)*Math.cos(a)*Math.cos(t)];
  };
  const land=new Path2D(),own=new Path2D(),sphere=disk(cx,cy,r);
  for(const [id,rs] of hi||rings){
    
    const layer=full&&ids.has(id)?own:land;
    if(paths?.has(id)){layer.addPath(paths.get(id));continue}
    const p=paths?new Path2D():layer;
    for(const ring of rs){
      if(!map)globe.ringPath(p,ring,r,cx,cy);
      else for(const delta of [0,-360]){
        if(!delta||ring.flat.some((v,i)=>!(i%2)&&v>180)){
          for(let j=0;j<ring.flat.length;j+=2){
            const [u,v]=project(ring.flat[j]+delta,ring.flat[j+1]);
            if(j===0)p.moveTo(u,v);else p.lineTo(u,v);
          }
          p.closePath();
        }
      }
    }
    if(paths){paths.set(id,p);layer.addPath(p)}
  }
  x.save();x.lineJoin='round';
  if(!map){
    const glowBand=grad(x.createRadialGradient(cx,cy,r-1,cx,cy,r+96),[[0,wire?'#b199f67a':'#95bfff77'],[.22,'#708fe32d'],[1,'#648bff00']]);
    if(variant){
      const tint=ice?'#569aff':silver?'#82889b':stone?'#9685bc':'#7a52fb';
      fill(disk(cx,cy,r+100),grad(x.createRadialGradient(cx,cy,r-1,cx,cy,r+100),[[0,tint+(stone?'74':'cb')],[.24,tint+(stone?'19':'48')],[1,tint+'00']]));
    }else fill(disk(cx,cy,r+96),glowBand);
    fill(sphere,band(cy-r,cy+r,[[0,'#202842'],[.15,'#0b1021'],[.7,'#04050b'],[1,'#010204']]));
    if(variant)fill(sphere,band(95,900,[[0,ice?'#2d6d9d':silver?'#171a25':stone?'#111118':'#121735'],[.47,ice?'#06172e':silver?'#050711':stone?'#020205':'#040415'],[1,'#010205']]));
    x.clip(sphere);
  }else{x.beginPath();x.rect(14,135,972,560);x.clip()}
  if(wire||map){
    const grid=new Path2D();
    for(let i=-6;i<=6;i++){
      if(wire&&i>0){grid.moveTo(cx+r*i/6,cy);grid.ellipse(cx,cy,r*i/6,r,0,0,Math.PI*2)}
      if(wire){grid.moveTo(cx-r,cy+i*r/6);grid.lineTo(cx+r,cy+i*r/6)}
      else{grid.moveTo(500+i*81,135);grid.lineTo(500+i*81,695);grid.moveTo(0,484+i*55);grid.lineTo(1000,484+i*55)}
    }
    line(grid,wire?'#c3c0e59e':'#7884ae21',wire?1.8:1);
  }
  const paint=(p,colors,edge)=>{
    if(variant){
      const tones=p===own?(ice?['#d7c2ff','#9b6aff','#5934ac']:visited?visited:stone?['#bc91fc','#9140ee','#56138b']:['#975cff','#6229b7','#2d1366']):
        ice?['#bedcf7','#465976','#162537']:rock?rock:stone?['#92919c','#45454e','#17181d']:['#434565','#202039','#0d0e1f'];
      colors=[[0,tones[0]],[.33,tones[1]],[.87,tones[2]]];
      edge=p===own?(night?'#c297ff90':'#cfa8ff77'):(stone?'#acadb66b':'#9ab5d355');
    }
    x.save();x.translate(0,stone?6:3);line(p,'#01020ad9',3);x.restore();
    fill(p,band(map?160:cy-r,map?650:cy+r*.54,colors));
    if(shade&&!map){x.save();x.clip(p);x.globalCompositeOperation='overlay';x.drawImage(shade,cx-r,cy-r,r*2,r*2);
      if(ice||stone){x.globalAlpha=look?[0,.56,.49,.68][look]:refined?.40:stone?.87:.42;x.drawImage(shade,cx-r,cy-r,r*2,r*2)}
      x.restore()}
    line(p,edge,wire?1.3:1.05);
  };
  paint(land,wire?[[0,'#eeeafa'],[.48,'#aaa7bd'],[1,'#544f65']]:[[0,'#727f99'],[.32,'#393e50'],[.7,'#242938'],[1,'#1c2030']],wire?'#e4dff5':'#747e9575');
  paint(own,[[0,'#cfabff'],[.27,wire?'#bb9bef':'#9651ee'],[.76,wire?'#8272aa':'#652daa'],[1,'#472073']],'#cfacff95');
  if(!map){
    const edge=grad(x.createRadialGradient(cx,cy,r*.61,cx,cy,r),[[0,'#00000000'],[.76,'#06071857'],[.95,'#627eac40'],[1,'#c7e4ffb9']]);
    if(variant){
      fill(sphere,grad(x.createRadialGradient(cx,cy,r*.59,cx,cy,r),[[0,'#00000000'],[.77,'#0305105e'],[.94,stone?'#05031150':night?'#5621a657':'#6da4d35e'],[1,ice?'#eefbffff':silver?'#d6dbe4a0':stone?'#b8b2ca94':'#b375ffc2']]));
      if((night||refined)&&cities){
        x.save();x.globalCompositeOperation='screen';x.globalAlpha=refined?.88*.28:.88;x.drawImage(cities,cx-r,cy-r,r*2,r*2);x.restore();
      }
    }else fill(sphere,edge);
  }
  x.restore();
  if(!map)line(sphere,wire?'#efeaff':'#cfeaff9c',wire?2.7:2);
  if(variant){
    const u=ice?326:silver?(glint??423):light?604:stone?680:545,v=cy-Math.sqrt(r*r-(u-cx)**2);
    if(light){
      const shine=grad(x.createRadialGradient(u,v,0,u,v,340),silver?[[0,'#eef5ff94'],[.46,'#dbe6ff32'],[1,'#bcc8df00']]:[[0,'#f2eaff9c'],[.32,'#cabaff42'],[1,'#a089fa00']]);
      line(sphere,shine,silver?6:9);
      glow(u,v,silver?235:176,silver?'#dee8ff44':'#c6bcff48');
      glow(u,v,40,silver?'#e1eaff65':'#eeeaff8c');
      glow(u,v,10,'#ffffffdf');
    }else{
    glow(u,v,ice?185:110,ice?'#70caff91':stone?'#d8c6ff4a':'#ae77ff87');
    glow(u,v,ice?56:24,ice?'#efffffcb':'#efeaffac');
    }
    line(sphere,band(95,430,[[0,ice?'#f7ffff':silver?'#d6dbe4':stone?'#efeafc':'#d0afff'],[1,'#8798dd00']]),ice?4:2);
  }
  if(wire){
    const orbit=new Path2D();orbit.ellipse(cx,cy,405,86,-.34,0,Math.PI*2);
    x.save();x.shadowBlur=15;x.shadowColor='#ad88ff';line(orbit,'#ded1ff',2.4);x.restore();
    glow(882,277,25,'#c7a6ff');fill(disk(882,277,5),'white');
  }else if(full){
    const [a,b]=home?project(home.lon,home.lat):[cx,cy];
    const visible=codes.filter(k=>caps[k]&&project(caps[k][1],caps[k][0])[2]>.02);
    const density=Math.min(1,Math.sqrt(12/Math.max(1,visible.length)));
    for(const iso of visible){
      const [lat,lon]=caps[iso], [u,v,z]=project(lon,lat);
      const dist=Math.hypot(u-a,v-b);
      if(home&&dist<10)continue;
      const focus=!home||dist>125;
      if(home){
        const arc=new Path2D();arc.moveTo(a,b);
        arc.quadraticCurveTo((a+u)/2,Math.max(75,Math.min(v,b)-dist*.16),u,v);
        x.globalAlpha=focus?.60+.40*density:density;
        line(arc,focus?'#f0dcffd9':'#e8deff74',focus?1.65:1.05);
      }
      x.globalAlpha=focus?.72+.28*density:density;
      glow(u,v,focus?21:12,'#d0a0ffec');fill(disk(u,v,focus?4.4:2.5),'#fffaff');x.globalAlpha=1;
    }
    if(home){glow(a,b,42,'#d9b8ffbd');glow(a,b,15,'#ffffff');fill(disk(a,b,5),'white')}
  }
  x.restore();
  if(icon)return lab.iconPreview(c,x,reference,parts[3],text);
  x.save();x.translate(0,-cut*.54+(layout?.offset??0));
  if(!wire&&!map){
    if(curved){


      x.save();x.translate(0,cut*.54-(layout?.offset??0));
      const textTop=layout?layout.baseline-132:810;
      const end=textTop+129;
      const start=Math.max(300,end-465);
      x.fillStyle=grad(x.createRadialGradient(500,-255,start+255,500,-255,end+255),
        [[0,'#06070b00'],[.25,'#06070b10'],[.48,'#06070b4a'],[.69,'#06070bba'],[.83,'#06070bf0'],[1,'#06070b']]);
      x.fillRect(0,0,1000,c.height);x.restore();
    }else if(soft){
      x.fillStyle=band(510,980,[[0,'#06070b00'],[.26,'#06070b24'],[.50,'#06070b93'],[.71,'#06070bed'],[1,'#06070b']]);
      x.fillRect(0,510,1000,1010);
    }else{
    x.fillStyle=band(570,946,[[0,'#06070b00'],[.44,'#06070b9a'],[.86,'#06070bf7'],[1,'#06070b']]);x.fillRect(0,570,1000,950);
    }
    if(!variant)glow(396,105,42,'#addeff60');
  }
  x.restore();
  if(parts?.[0])lab.portrait(x,avatar,acc.ink,parts[0],{fill,line,disk,text,grad},review?frame:undefined);
  else if(avatar)passAvatar(x,{avatar,route},106,105,53,acc);
  else{fill(disk(106,105,60),'#191925');line(disk(106,105,60),acc.ink,5);text(initials,106,120,44,700,'white','center')}
  x.save();x.translate(0,-cut*.54+(layout?.offset??0));
  if(full&&parts){
    if(layout){
      if(study){
        x.restore();x.save();lab.paintStudy(x,layout,flags,codes,text,guides);
      }else{
      x.save();x.translate(0,44);lab.facts(x,codes.length,sample,1,text,layout.numberX,layout.labelX);x.restore();
      x.restore();x.save();lab.denseFlags(x,flags,codes,2,text,layout);
      }
    }else if(review&&parts[2]>=2){
      x.restore();x.save();
      const spare=codes.length<=9?32:codes.length<=12?18:0;
      x.save();x.translate(0,-cut*.54+(parts[2]===2?44:25)+spare);
      lab.facts(x,codes.length,sample,parts[1],text);x.restore();
      lab.denseFlags(x,flags,codes,parts[2],text);
    }else{
      lab.facts(x,codes.length,sample,parts[1],text);
      x.translate(0,-cut*.26);lab.badges(x,flags,codes,parts[2],text);
    }
  }else if(full){
    if(wire){
      ['35','118','3'].forEach((num,i)=>{const u=210+290*i;text(num,u,869,96,700,'white','center');text(['стран','городов','континента'][i],u,932,42,500,'#dbdce6','center')});
      x.fillStyle='#ffffff57';for(const u of [355,645])x.fillRect(u,791,2,145);
    }else if(map){
      text('35',465,884,143,700,'white','right');text('стран',487,879,85,500);
      text('118 городов · 3 континента',500,960,47,500,'#c8c9d4','center');
    }else{
      text('35',55,961,165,700);text('стран',292,894,66,500,'#e2e4ec');text('118 городов · 3 континента',292,957,46,500,soft?'#daddE8':'#c8cbd7');
    }
    flags.forEach((im,i)=>{
      const u=51+(i%12)*76+(i>=24?38:0),v=1046+Math.floor(i/12)*91;
      if(im){x.save();x.beginPath();x.roundRect(u,v,63,47,4);x.clip();x.drawImage(im,u,v,63,47);x.restore()}
      else text(codes[i],u,v+36,32);
    });
  }else if(polish){
    glow(500,823,65,'#b993ff40');glow(500,823,18,'#caaaffaa');
    fill(disk(500,823,5),'#f5edff');
    text('Начало пути',500,957,73,700,'white','center');
    text('Добавьте город, и на карте',500,1064,48,500,'#dadce7','center');
    text('зажжётся первый огонь',500,1130,48,500,'#dadce7','center');
  }else{
    text('Мои путешествия',500,937,77,700,'white','center');
    text('Здесь появятся ваши страны,',500,1083,49,500,'#dadce7','center');
    text('города и маршруты',500,1152,49,500,'#dadce7','center');
  }
  x.restore();
  x.save();x.translate(0,-cut);
  if(footer){
    const {brand,caption,base,divider}=footer;
    x.translate(0,cut);
    x.fillStyle='#b9bdce66';x.fillRect(edgeX,divider,1000-2*edgeX,2);
    text('Travel Lights',edgeX+brand.left,base,48,600,acc.ink);
    text('карта путешествий',1000-edgeX-caption.right,base+(brand.down-brand.up+caption.up-caption.down)/2,35,500,'#bdc1ce');
  }else{
  x.fillStyle='#b9bdce66';x.fillRect(55,1372,890,2);
  text('Travel Lights',55,1453,48,600,acc.ink);text('карта путешествий',945,1447,35,500,'#bdc1ce','right');
  }
  x.restore();
  const edge=new Path2D();edge.roundRect(2,2,996,c.height-4,c.height===1393?38:54);line(edge,wire?'#c299ff':frame,3);
  if(wire){const trim=new Path2D();trim.roundRect(17,17,966,1486,42);line(trim,'#be9eff8c',2)}
  c.setAttribute('aria-label',full?(parts?'Страны — '+codes.length+', города — '+sample[0]+', континенты — '+sample[1]:'Пример. 35 стран, 118 городов, 3 континента'):polish?'Начало пути. Добавьте город, и на карте зажжётся первый огонь.':'Мои путешествия. Здесь появятся ваши страны, города и маршруты');
}
