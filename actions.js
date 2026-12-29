let hits=[],queryText='',reviewBusy=false
async function requestAction(op,args={}){
 const r=await fetch('/paper-studio/action',{method:'POST',headers:{'X-Paper-Key':key,'Content-Type':'application/json'},body:JSON.stringify({op,...args})})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'请重新打开工作台')
 return result.value
}
function results(){
 return hits.map((r,j)=>{
 const exists=p.refs.some(x=>x.title.toLowerCase().includes('doi: '+r.doi)&&x.title.toLowerCase().endsWith(r.doi))
 return '<div class="item">'+esc(r.entry)+'<br><a target="_blank" rel="noopener noreferrer" href="https://doi.org/'+esc(encodeURIComponent(r.doi).replace(/%2F/g,'/'))+'">查看来源</a>　'+(exists?'已收录':btn('take'+j,'加入文献库'))+'</div>'
 }).join('')
}
function searchBox(){
 return live?'<section class="assist"><b>Crossref 学术检索</b><p class="muted">仅发送查询词。收录前请核对题名、作者与来源。</p><div class="row"><input maxlength="200" id="query" placeholder="关键词、文章标题或 DOI" value="'+esc(queryText)+'">'+btn('search','联网检索')+'</div><div id="hits" role="status">'+results()+'</div></section>':'<p class="muted">联网检索需在 Harness 插件内使用。</p>'
}
function reviewBox(){
 return '<section class="assist"><b>匿名审稿</b><p class="muted">自动移除标题栏、文献表、已有评语和部分身份标记。请检查预览中是否还有可识别信息。</p><input id="terms" placeholder="额外隐藏的姓名、单位等，用逗号分隔"><div class="actions">'+btn('preview','生成匿名稿')+btn('preflight','本地预检')+'</div><pre id="local"></pre><div id="blind" hidden><label>匿名稿预览 · 可编辑，不改变原文<textarea id="anon" aria-label="匿名稿"></textarea></label>'+(live?'<div class="row"><select id="provider" aria-label="服务商"></select><select id="model" aria-label="模型"></select>'+btn('send','发送匿名稿并审稿')+'</div><small>仅发送上方文本到所选模型，可能消耗模型额度。报告会追加到审稿记录。</small>':'<small>模型审稿需使用 Harness 插件。</small>')+'<p id="reviewStatus" role="status"></p></div></section>'
}
function options(id,items){
 const select=$(id)
 if(select)select.replaceChildren(...items.map(x=>new Option(x,x)))
}
async function models(){
 const provider=$('#provider').value
 options('#model',[])
 if(!provider)return
 $('#reviewStatus').textContent='正在读取可用模型…'
 try{
 const list=await requestAction('models',{provider})
 if($('#provider')?.value!==provider)return
 options('#model',list)
 $('#reviewStatus').textContent=list.length?'':'该服务未提供模型列表，请检查配置'
 }catch(e){msg(e.message)}
}
async function action(a,b){
 if(a==='overleaf'){downloadFile('paper-overleaf.zip',overleaf(check(p)),'application/zip');return}
 if(a==='search'){
  queryText=$('#query').value.trim()
  if(!queryText)throw Error('请输入查询词')
  const out=$('#hits')
  out.textContent='正在检索 Crossref…';b.disabled=true
  try{const found=await requestAction('search',{query:queryText});if(!out.isConnected)return;hits=found;out.innerHTML=results()||'未检索到相关条目'}
  catch(e){out.textContent=e.message}finally{b.disabled=false}
  return
 }
 if(a.startsWith('take')){
  const r=hits[Number(a.slice(4))]
  let key=r.key,n=2
  while(p.refs.some(x=>x.key===key))key=r.key+'_'+n++
  p=check({...p,refs:[...p.refs,{title:r.entry,key}]})
  edit();view();msg('已加入 [@'+key+']，请保存');return
 }
 if(a==='preflight'){$('#local').textContent=preflight(p);return}
 if(a==='preview'){
  $('#anon').value=blind(p,$('#terms').value)
  $('#blind').hidden=false
  if(!live)return
  const node=$('#provider')
  const providers=await requestAction('providers')
  if(!node.isConnected)return
  options('#provider',providers)
  if(!providers.length)$('#reviewStatus').textContent='未发现模型服务，请先配置 Harness'
  else await models()
  return
 }
 if(a==='send'){
  const provider=$('#provider').value,model=$('#model').value,text=$('#anon').value
  if(!model||!provider||!text.trim())throw Error('请选择可用模型并检查匿名稿')
  if(text.length>40000)throw Error('请分章审稿，每次最多 40000 字符')
  if(!confirm('确认将预览中的 '+text.length+' 个字符发送至 '+provider+' / '+model+'？此次调用可能消耗额度。'))return
  const status=$('#reviewStatus')
  status.textContent='模型正在审稿，请保持页面打开…';reviewBusy=true;b.disabled=true
  try{
   const report=await requestAction('review',{provider,model,text})
   p=check({...p,review:[p.review,'模型评审 · '+provider+' / '+model+'\n'+report].filter(Boolean).join('\n\n')})
   $('textarea[data-field="review"]').value=p.review;edit()
   status.textContent='报告已追加，请保存稿件。'
  }catch(e){status.textContent=e.message}
  finally{reviewBusy=false;b.disabled=false}
 }
}
