import {el, escape, fieldError} from './ui.js';
import {resizedDimensions,photoMime} from './logic.js';

el('#app').innerHTML=`<form class="panel" novalidate>
<label>写真を選ぶ（JPEG・PNG・WebP）<input id="photos" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple><span class="error"></span></label>
<div class="fields options">
  <label>長辺の上限（px）<input type="number" min="1" id="edge" value="1200"><span class="error"></span></label>
  <label>出力形式<select id="format"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label>
  <label id="quality-label">品質（1〜100）<input type="number" min="1" max="100" id="quality" value="85"><span class="error"></span></label>
</div><button class="primary">変換を開始</button>
</form>
<section class="panel"><h2>画像ごとの結果</h2><p id="status" class="muted" aria-live="polite">写真を選んで変換してください。</p><div id="results" class="photos"></div></section>`;
const form=el('form'), picker=el('#photos'), edge=el('#edge'), format=el('#format'), quality=el('#quality');
const sizes=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:1});
const bytes=n=>n<1024?n+' B':n<1048576?sizes.format(n/1024)+' KB':sizes.format(n/1048576)+' MB';
let generation=0;
const urls=[];
function clear(){
  generation++;for(const url of urls.splice(0))URL.revokeObjectURL(url);
  el('#results').replaceChildren();form.querySelector('button').disabled=false;
}
picker.addEventListener('change',()=>{
  clear();fieldError(picker,'');
  el('#status').textContent=picker.files.length+'枚を選択しました。';
});
format.addEventListener('change',()=>{el('#quality-label').hidden=format.value==='image/png';});
window.addEventListener('pagehide',clear);

async function decode(blob){
  if(typeof createImageBitmap==='function'){
    try{
      const image=await createImageBitmap(blob);
      return {image,width:image.width,height:image.height,close:()=>image.close()};
    }catch{/* Some browsers decode formats through HTMLImageElement only. */}
  }
  const url=URL.createObjectURL(blob);
  const image=new Image();
  try{
    image.src=url;await image.decode();
    return {image,width:image.naturalWidth,height:image.naturalHeight,close:()=>URL.revokeObjectURL(url)};
  }catch{
    URL.revokeObjectURL(url);
    throw new Error('画像を読み込めません。ファイルが壊れているか、この形式に対応していません。');
  }
}

async function convert(file,max,type,q){
  const detected=photoMime(new Uint8Array(await file.slice(0,12).arrayBuffer()));
  if(!detected)throw new Error('JPEG・PNG・WebPの画像を選んでください。');
  const decoded=await decode(new Blob([file],{type:detected}));
  const before=[decoded.width,decoded.height];
  const after=resizedDimensions(...before,max);
  const canvas=document.createElement('canvas');
  try{
    [canvas.width,canvas.height]=after;
    const context=canvas.getContext('2d');
    if(!context)throw new Error('この寸法の画像を処理できません。');
    if(type==='image/jpeg'){
      context.fillStyle='#fff';
      context.fillRect(0,0,...after);
    }
    context.drawImage(decoded.image,0,0,...after);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,q));
    if(!blob||blob.type!==type)throw new Error('このブラウザでは指定された形式に変換できません。');
    return {blob,before,after};
  }finally{decoded.close();canvas.width=canvas.height=1;}
}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const files=[...picker.files],max=Number(edge.value),type=format.value,q=Number(quality.value);
  const sizeOK=Number.isSafeInteger(max)&&max>=1, qualityOK=type==='image/png'||Number.isInteger(q)&&q>=1&&q<=100;
  fieldError(picker,files.length?'':'写真を1枚以上選んでください。');
  fieldError(edge,sizeOK?'':'1以上の整数で入力してください。');
  fieldError(quality,qualityOK?'':'1〜100の整数で入力してください。');
  if(!files.length||!sizeOK||!qualityOK)return;
  clear();const request=generation;
  const button=form.querySelector('button');button.disabled=true;
  const status=el('#status'), results=el('#results');
  results.innerHTML=files.map(file=>`<article><h3>${escape(file.name)}</h3><p class="file-state">待機中</p></article>`).join('');
  let success=0,failed=0;
  for(const [index,file] of files.entries()){
    if(request!==generation)return;
    const item=results.children[index], state=el('.file-state',item);
    state.textContent='変換中…';status.textContent=(index+1)+' / '+files.length+'枚を処理しています。';
    try{
      const {blob,before,after}=await convert(file,max,type,q/100);
      if(request!==generation)return;
      const url=URL.createObjectURL(blob);urls.push(url);
      const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type];
      const download=Object.assign(document.createElement('a'),{className:'download',textContent:'ダウンロード',href:url,download:file.name.replace(/\.[^.]+$/,'')+'-'+after.join('x')+'.'+extension});
      state.textContent='変換完了';
      const details=document.createElement('p');
      details.append('変換前 '+before.join(' × ')+' px · '+bytes(file.size),document.createElement('br'),'変換後 '+after.join(' × ')+' px · '+bytes(blob.size));
      item.append(details,download);success++;
    }catch(error){
      if(request!==generation)return;
      state.className='error';state.textContent='変換できませんでした。'+(error.message||'別の画像をお試しください。');failed++;
    }
  }
  status.textContent=success+'枚完了'+(failed?'、'+failed+'枚失敗':'')+'。';
  button.disabled=false;
});
