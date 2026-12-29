let lastPolish=null,polishDraft=null,lockedWords=''
function polishPanel(){
 return '<details id="polish"><summary>自动润色 · 精简套话与重复表达</summary><p class="muted">先预览，后应用。只处理正文，不改标题、文献库和审稿记录。选区按完整段落处理。</p><div class="row"><select id="scope" aria-label="润色范围"><option value="one">当前章</option><option value="part">选中段落</option><option value="all">全部正文（本地）</option></select><input id="locked" maxlength="600" placeholder="保护术语，用逗号分隔" value="'+esc(lockedWords)+'"></div><div class="actions">'+btn('pol-local','本地自动精简')+(live?btn('pol-ai','模型润色'):'')+(lastPolish?btn('pol-undo','撤回上次润色'):'')+'</div><div id="polSettings" hidden><div class="row"><select id="polProvider" aria-label="服务商"></select><select id="polModel" aria-label="润色模型"></select>'+btn('pol-run','生成建议')+'</div><small>将发送指定正文和保护词给所选模型，可能消耗额度。</small></div><div id="polStatus" role="status"></div><div id="polResults"></div></details>'
}
async function polishModels(){
 const form=$('#polProvider'),provider=form.value
 options('#polModel',[])
 if(!provider)return
 const status=$('#polStatus')
 status.textContent='正在读取模型…'
 try{
  const list=await requestAction('models',{provider})
  if(!form.isConnected||form.value!==provider)return
  options('#polModel',list)
  status.textContent=list.length?'':'此服务暂无模型'
 }catch(e){status.textContent=e.message}
}
function polishTargets(){
 const s=$('#scope').value
 if(s==='all')return p.sections.map((v,j)=>({j,text:v.text,offset:0})).filter(({j,text})=>text.trim()&&!/^(摘要|abstract|关键词|keywords|参考文献|references|致谢|附录)/i.test(p.sections[j].title.trim()))
 const t=$('textarea[data-field=text]')
 if(s==='one')return [{j:i,text:p.sections[i].text,offset:0}]
 if(t.selectionStart===t.selectionEnd)throw Error('请在上方正文框中选中要润色的文字')
 const offset=t.value.slice(0,t.selectionStart).split('\n').length-1
 const end=t.value.slice(0,t.selectionEnd-1).split('\n').length
 return [{j:i,text:p.sections[i].text.split('\n').slice(offset,end).join('\n'),offset}]
}
function replaceTexts(changesByChapter){
 const sections=p.sections.map((s,j)=>changesByChapter.has(j)?{...s,text:changesByChapter.get(j)}:s)
 p=check({...p,sections})
 polishDraft=null;edit();view()
 $('#polish').open=true
}
async function polishClick(a,b){
 const status=$('#polStatus'),out=$('#polResults')
 if(a==='pol-undo'){
  if(!lastPolish||lastPolish.some(x=>p.sections[x.j]!==x.section||x.section.text!==x.after))throw Error('相关章节已编辑或移动，为避免覆盖，请用历史版本恢复')
  const prior=lastPolish
  lastPolish=null
  replaceTexts(new Map(prior.map(x=>[x.j,x.before])))
  $('#polStatus').textContent='已撤回上一次润色，请保存。';return
 }
 if(a==='pol-apply'){
  if(!polishDraft||changes!==polishDraft.seq||$('#locked').value!==polishDraft.words)throw Error('正文或保护词已改变，请重新生成')
  const grouped=new Map()
  for(const c of out.querySelectorAll('input:checked')){
   const row=polishDraft.rows[Number(c.value)]
   if(!grouped.has(row.j))grouped.set(row.j,[])
   grouped.get(row.j).push(row)
  }
  if(!grouped.size)throw Error('请勾选至少一段')
  const records=[...grouped].map(([j,list])=>({j,before:p.sections[j].text,after:applyLines(p.sections[j].text,list)}))
  const updated=new Map(records.map(x=>[x.j,x.after]))
  check({...p,sections:p.sections.map((s,j)=>updated.has(j)?{...s,text:updated.get(j)}:s)})
  lastPolish=records
  replaceTexts(updated)
  for(const x of records)x.section=p.sections[x.j]
  $('#polStatus').textContent='已应用到 '+records.length+' 个章节。可撤回，请核对语义后保存。';return
 }
 if(a==='pol-ai'){
  $('#polSettings').hidden=false
  const providers=await requestAction('providers')
  if(!b.isConnected)return
  options('#polProvider',providers)
  if(!providers.length)status.textContent='请先在 Harness 配置模型'
  else await polishModels()
  return
 }
 const useAI=a==='pol-run',seq=changes,words=$('#locked').value
 lockedWords=words
 const terms=protectedTerms(words),targets=polishTargets()
 if(!targets.some(x=>x.text.trim()))throw Error('未找到可润色正文。全部正文默认跳过摘要、关键词、参考文献、致谢和附录。')
 if(useAI&&$('#scope').value==='all')throw Error('模型模式请选当前章或选中段落')
 const rows=[],skipped=[]
 out.replaceChildren();polishDraft=null
 try{
  for(const {j,text,offset} of targets){
   let result
   if(useAI){
    const provider=$('#polProvider').value,model=$('#polModel').value
    if(!provider||!model)throw Error('请选择服务和模型')
    if(text.length>8000)throw Error('本次超过 8000 字符，请选中较短的段落')
    if(!confirm('将本次正文（'+text.length+' 字符）及保护词发送至 '+provider+' / '+model+'，可能消耗额度。继续？'))return
    status.textContent='正在生成润色建议…';b.disabled=true;reviewBusy=true
    result=await requestAction('polish',{provider,model,text,terms:words})
   }else result=proposals(text,terms)
   for(const item of result.list)rows.push({...item,n:item.n+offset,j})
   for(const n of result.skipped)skipped.push(p.sections[j].title+' 第 '+(n+offset)+' 行')
  }
 }finally{b.disabled=false;reviewBusy=false}
 if(seq!==changes||$('#locked').value!==words)throw Error('内容已变动，请重新生成')
 polishDraft={seq,words,rows}
 status.textContent='建议修改 '+rows.length+' 段。'+(skipped.length?'保护检查跳过 '+skipped.length+' 段（'+skipped.slice(0,5).join('，')+'）。':'')+'请复核事实、语气和因果关系。'
 if(!rows.length)return
 out.innerHTML='<div class="diffs">'+rows.map((r,k)=>'<label class="item"><input type="checkbox" value="'+k+'" checked> '+esc(p.sections[r.j].title)+' · 第 '+(r.n+1)+' 行<div class="orig">'+esc(r.before)+'</div><div class="rewrite">'+esc(r.after)+'</div></label>').join('')+'</div>'+btn('pol-apply','应用勾选的修改')
}
