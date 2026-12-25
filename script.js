const $ = id => document.getElementById(id);
const store = {get(k,d){try{return JSON.parse(localStorage.getItem('pv_'+k)) ?? d}catch{return d}}, set(k,v){try{localStorage.setItem('pv_'+k,JSON.stringify(v))}catch{}}};
const S = {before:null, after:null, stego:null, name:'', picked:0, op:null, image:null, status:'No operation yet', url:null};
let history_ = store.get('history',[]);

function toast(msg, bad) { const t=$('toast'); t.textContent=msg; t.className='show'+(bad?' bad':''); clearTimeout(t.t); t.t=setTimeout(()=>t.className='',4000); }
function log(type, ok=true, demo=false) { // only event names are stored
  history_.unshift({type, ok, demo, time:new Date().toLocaleString()}); history_=history_.slice(0,100);
  store.set('history',history_); S.status=type; render();
}
function render() {
  const real = history_.filter(h=>!h.demo);
  $('sEnc').textContent = real.filter(h=>h.type==='Encryption completed').length;
  $('sExt').textContent = real.filter(h=>h.type==='Message extracted').length;
  $('sOk').textContent = real.filter(h=>h.ok).length;
  const rows = list => list.map(h=>`<li class="${h.ok?'good':'bad'}">${h.type}${h.demo?' (demo)':''}<small>${h.time}</small></li>`).join('') || '<li>No activity yet. Hide a message to start.</li>';
  $('recent').innerHTML = rows(history_.slice(0,5)); $('allHistory').innerHTML = rows(history_);
}
function go(id) {
  document.querySelectorAll('main section').forEach(s=>s.hidden = s.id!==id);
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===id));
  $('title').textContent = document.querySelector(`nav [data-go=${id}]`).textContent; scrollTo(0,0);
}
async function busy(fn) {
  if (document.body.classList.contains('busy')) return;
  document.body.classList.add('busy');
  try { await new Promise(r=>setTimeout(r,30)); await fn(); }
  catch(e) { toast(e.message,true); }
  finally { document.body.classList.remove('busy'); }
}

async function loadImage(file, pngOnly) {
  if (!file) throw new Error('Choose an image first.');
  if (!(pngOnly?['image/png']:['image/png','image/jpeg']).includes(file.type)) throw new Error(pngOnly?'Upload the PNG file made by PixelVault.':'Unsupported file. Use JPG or PNG.');
  let bmp; try { bmp = await createImageBitmap(file,{colorSpaceConversion:'none', premultiplyAlpha:'none'}); } catch { throw new Error('This image is invalid or damaged.'); }
  if (bmp.width*bmp.height > 16e6) throw new Error('Image is over 16 megapixels. Use a smaller one.');
  const c=document.createElement('canvas'); c.width=bmp.width; c.height=bmp.height;
  const x=c.getContext('2d',{willReadFrequently:true});
  if (!pngOnly) { x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); } // opaque pixels keep LSBs intact
  x.drawImage(bmp,0,0);
  return {canvas:c, data:x.getImageData(0,0,c.width,c.height)};
}
// Sizes of the latest successful operation; never the message itself
const sizes=(source,name,data,message,payload)=>({source, name, w:data.width, h:data.height, message:new TextEncoder().encode(message).length, payload});
async function hide(img, message, pw, source='Hide message', name='Unnamed') {
  const payload = await PVCrypto.seal(message,pw);
  const out = PVStego.embed(img.data.data, payload);
  const c=document.createElement('canvas'); c.width=img.data.width; c.height=img.data.height;
  c.getContext('2d').putImageData(new ImageData(out,c.width,c.height),0,0);
  const blob = await new Promise(r=>c.toBlob(r,'image/png'));
  if (!blob) throw new Error('The browser could not create the PNG.');
  const after=(await loadImage(blob,true)).data;
  S.op=sizes(source,name,img.data,message,payload.length); S.before=img.data; S.name=name==='Unnamed'?'Image':name; S.stego=blob; S.after=after; inspect();
  return blob;
}
async function reveal(blob, pw, source='Extract message', name='Unnamed') {
  const {data} = await loadImage(blob,true), payload = PVStego.extract(data.data);
  const message = await PVCrypto.open(payload,pw);
  S.op = sizes(source,name,data,message,payload.length);
  return message;
}

// payload: size just hidden from this image; otherwise look for one in its pixels
function analyse(file, img, payload) {
  const {width:w,height:h}=img.data, cap=PVStego.capacity(w,h);
  let note='Hidden in the output PNG made from this image';
  if (payload===undefined) {
    try { payload=PVStego.extract(img.data.data).length; note='Found in this image'; }
    catch(e) { payload=null; note=e.message; }
  }
  const num=v=>v.toLocaleString('en-US');
  const info = [['Name',file.name],['Format',file.type],['Dimensions',`${w} × ${h}`],['File size',(file.size/1024).toFixed(1)+' KB'],['Pixels',num(w*h)],['RGB channels (bits)',num(w*h*3)],['Payload status',note],
    ['Maximum payload capacity (bytes)',num(cap)],
    ...(payload===null?[]:[['Actual encrypted payload size (bytes)',num(payload)],['Remaining capacity (bytes)',num(cap-payload)]]),
    ['Capacity used',payload===null?'Not available':(payload/cap*100).toFixed(3)+' %']];
  S.image={source:'Image analysis',name:file.name,w,h};
  $('info').innerHTML = info.map(r=>`<dt>${r[0]}</dt><dd></dd>`).join('');
  $('info').querySelectorAll('dd').forEach((d,i)=>d.textContent=info[i][1]);
}
const noInfo=()=>{S.image=null; $('info').innerHTML='<dt>No image yet. Choose one above.</dt>';};
// Shared state: S.before = uploaded image pixels, S.stego = output PNG, S.after = pixels read back from it
function setImage(data, name='') { S.before=data; S.name=name; S.after=S.stego=null; S.picked=0; inspect(); }
function inspect() {
  const d=S.before, g=$('grid'); g.innerHTML='';
  if (!d) { $('inspectInfo').textContent=''; $('pixel').textContent='No image uploaded yet. Choose one in Hide message or Image analysis, or run Demo mode.'; return; }
  const cols=Math.min(8,d.width), rows=Math.min(8,d.height), cells=[];
  g.style.gridTemplateColumns=`repeat(${cols},minmax(0,1fr))`;
  const rgb=(img,i)=>[...img.data.slice(i,i+3)], bin=v=>v.toString(2).padStart(8,'0');
  const show=n=>{
    S.picked=n; cells.forEach((c,k)=>c.b.classList.toggle('sel',k===n));
    const {x,y,i}=cells[n], a=rgb(d,i), z=S.after&&rgb(S.after,i);
    $('pixel').textContent=`Pixel (${x}, ${y})\n`+['R','G','B'].map((c,k)=>z
      ? `${c}  before ${a[k]} (${bin(a[k])})  after ${z[k]} (${bin(z[k])})  ${a[k]===z[k]?'same':'changed'}`
      : `${c}  ${a[k]} (${bin(a[k])})`).join('\n');
  };
  for (let y=0;y<rows;y++) for (let x=0;x<cols;x++) {
    const i=(y*d.width+x)*4, v=rgb(d,i), b=document.createElement('button'), n=cells.length;
    b.textContent=v.join('\n'); b.title=`Pixel (${x}, ${y})`;
    b.style.background=`rgb(${v})`; b.style.color=v[0]*.3+v[1]*.6+v[2]*.1>140?'#000':'#fff';
    if (S.after && rgb(S.after,i).join()!==v.join()) b.classList.add('changed');
    b.onclick=()=>show(n); cells.push({b,x,y,i}); g.append(b);
  }
  $('inspectInfo').textContent=`${S.name}: cells show original R, G, B values.`+(S.after?' Dashed outline means the pixel changed.':' Hide a message to compare before and after.');
  show(Math.min(S.picked,cells.length-1));
}
function strength(p) {
  let n=[p.length>=8,p.length>=12,/[a-z]/.test(p)&&/[A-Z]/.test(p),/\d/.test(p),/[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
  if (p.length<8 || /password|12345|qwerty/i.test(p)) n=Math.min(n,1);
  const tips=[]; if(p.length<12)tips.push('use 12 or more characters'); if(!/[A-Z]/.test(p)||!/[a-z]/.test(p))tips.push('mix upper and lower case'); if(!/\d/.test(p))tips.push('add a number'); if(!/[^A-Za-z0-9]/.test(p))tips.push('add a symbol');
  return {n, text: p? ['Weak','Weak','Medium','Strong','Very Strong','Very Strong'][n]+(tips.length?': '+tips.join(', '):'') : ''};
}
function meter(input, m, t) { $(input).oninput=()=>{const s=strength($(input).value); $(m).value=s.n; $(t).textContent=s.text;}; }

function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}

document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
  document.querySelectorAll('.show-pw').forEach(c=>c.onchange=()=>c.closest('.card').querySelectorAll('[data-pw]').forEach(i=>i.type=c.checked?'text':'password'));
  meter('pw','hMeter','hStrength'); meter('check','cMeter','cStrength');
  $('msg').oninput=()=>$('count').textContent=`${$('msg').value.length} characters`;

  let hidden=null, src=null;
  const clearOutput=()=>{hidden=null; if(S.after){S.after=S.stego=null; inspect();} $('download').disabled=true; $('outPrev').removeAttribute('src');};
  const preview=(el,blob)=>{URL.revokeObjectURL($(el).src); $(el).src=URL.createObjectURL(blob);};
  $('file').onchange=()=>busy(async()=>{ clearOutput(); src=null; noInfo(); setImage(null); const f=$('file').files[0]; const img=await loadImage(f); src=img; preview('inPrev',f); analyse(f,img); setImage(img.data,f.name); });
  $('hideBtn').onclick=()=>busy(async()=>{
    clearOutput();
    if(!src) throw new Error('Choose an image first.');
    if(!$('msg').value) throw new Error('Enter a secret message.');
    if($('pw').value.length<8) throw new Error('Use a password of at least 8 characters.');
    if($('pw').value!==$('pw2').value) throw new Error('The passwords do not match.');
    hidden=await hide(src,$('msg').value,$('pw').value,'Hide message',$('file').files[0].name);
    analyse($('file').files[0],src,S.op.payload); preview('outPrev',hidden); $('download').disabled=false; log('Encryption completed'); toast('Message encrypted and hidden. Download the PNG.');
  });
  $('download').onclick=()=>{save(hidden,'pixelvault-hidden.png'); log('Download completed');};
  $('xfile').onchange=()=>{const f=$('xfile').files[0]; $('result').value=''; if(f) preview('xPrev',f);};
  $('extractBtn').onclick=()=>busy(async()=>{
    $('result').value='';
    if(!$('xfile').files[0]||!$('xpw').value) throw new Error('Choose a PNG and enter the password.');
    try { $('result').value=await reveal($('xfile').files[0],$('xpw').value,'Extract message',$('xfile').files[0].name); }
    catch(e){ if(e.message.startsWith('Wrong')) log('Failed authentication',false); throw e; }
    const x=$('xfile').files[0]; analyse(x,await loadImage(x,true)); log('Message extracted'); toast('Message decrypted.');
  });
  $('copy').onclick=async()=>{ if(!$('result').value) return toast('Nothing to copy.',true); try{await navigator.clipboard.writeText($('result').value); toast('Copied.');}catch{ $('result').select(); toast('Press Ctrl+C to copy.',true);} };
  $('clear').onclick=()=>{['xfile','xpw','result'].forEach(i=>$(i).value=''); $('xPrev').removeAttribute('src');};
  $('analyseFile').onchange=()=>busy(async()=>{noInfo(); const f=$('analyseFile').files[0], img=await loadImage(f); analyse(f,img); setImage(img.data,f.name);});

  const DEMO_PW='Viva-Demo@2026', DEMO_MSG='Hello Examiner! This secret travelled inside the pixels.';
  $('demoBtn').onclick=()=>busy(async()=>{
    const c=document.createElement('canvas'); c.width=320; c.height=200; const x=c.getContext('2d');
    const g=x.createLinearGradient(0,0,320,200); g.addColorStop(0,'#16245c'); g.addColorStop(.5,'#7c3aed'); g.addColorStop(1,'#22d3ee'); x.fillStyle=g; x.fillRect(0,0,320,200);
    $('demoOut').textContent=`Sample message: ${DEMO_MSG}\nSample password: ${DEMO_PW}\nRunning…`;
    const blob=await hide({data:x.getImageData(0,0,320,200)},DEMO_MSG,DEMO_PW,'Demo mode','Generated sample');
    preview('demoPrev',blob); S.demo=blob; log('Encryption completed',true,true);
    const got=await reveal(blob,DEMO_PW,'Demo mode','Generated sample'); log('Message extracted',true,true);
    $('demoOut').textContent+=`\nRecovered: ${got}\nExact match: ${got===DEMO_MSG?'yes':'NO'}`;
  });
  $('wrongBtn').onclick=()=>busy(async()=>{
    if(!S.demo) throw new Error('Run the demo first.');
    try { await reveal(S.demo,'wrong-password'); $('demoOut').textContent+='\nUNEXPECTED: wrong password accepted'; }
    catch(e){ $('demoOut').textContent+='\nWrong password rejected: '+e.message; log('Failed authentication',false,true); }
  });
  const resetDemo=()=>{if(S.op?.source==='Demo mode'){S.op=null; setImage(null);} S.demo=null; $('demoOut').textContent='Not run yet.'; $('demoPrev').removeAttribute('src');};
  $('reset').onclick=()=>{resetDemo(); toast('Demo reset.');};
  $('wipe').onclick=()=>{history_=[]; store.set('history',[]); S.status='No operation yet'; render(); toast('History cleared.');};
  const theme=t=>{document.documentElement.dataset.theme=t; store.set('theme',t);}; theme(store.get('theme','dark'));
  document.querySelectorAll('.theme').forEach(b=>b.onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark'));

  $('pdf').onclick=()=>{
    const data={date:new Date().toLocaleString('en-GB'), op:S.op, image:S.image, status:S.status, iter:PVCrypto.ITER};
    save(new Blob([PVReport.build(data)],{type:'application/pdf'}),'pixelvault-audit.pdf');
  };
  $('qrBtn').onclick=()=>{
    if(!window.QRCode) return toast('QR library did not load. Connect to the internet and reload.',true);
    $('qr').innerHTML=''; const web=location.protocol==='https:';
    const text=$('qrType').value==='url'&&web?location.origin+location.pathname:'PixelVault: AES-256-GCM encryption with LSB image steganography. BSc CS Semester 6 project.';
    if($('qrType').value==='url'&&!web) toast('No public URL yet, so the QR holds project details.');
    new QRCode($('qr'),{text,width:200,height:200});
  };
  render(); inspect(); go('home');
});
