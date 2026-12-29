export const stages=['立项','文献','大纲','撰写','图表','核验','审稿','导出']
export function blank(){
 return {title:'未命名论文',goal:12000,stage:0,sections:['摘要','引言','相关工作','研究方法','实验与结果','讨论与结论'].map(title=>({title,text:''})),refs:[],figures:'',review:''}
}
export function check(p){
 const str=x=>typeof x==='string',filled=x=>str(x)&&x.trim()
 if(!p||!filled(p.title)||!Number.isSafeInteger(p.goal)||p.goal<1||!Number.isInteger(p.stage)||!stages[p.stage]||
 !Array.isArray(p.sections)||!p.sections.length||!p.sections.every(s=>filled(s.title)&&str(s.text))||
 !Array.isArray(p.refs)||!p.refs.every(r=>str(r.key)&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(r.key)&&filled(r.title))||
 new Set(p.refs.map(r=>r.key)).size!==p.refs.length||!str(p.figures)||!str(p.review)||JSON.stringify(p).length>400000)
 throw Error('请检查标题、字数目标、章节及唯一引用键。项目上限为 40 万字符。')
 return p
}
export function audit(p){
 const issues=[],keys=[],known=new Set(p.refs.map(r=>r.key))
 let count=0
 for(const [i,s] of [...p.sections,{title:'图表',text:p.figures}].entries()){
  if(!s.text.trim()&&i<p.sections.length)issues.push([i,'正文为空'])
  count+=Array.from(s.text.replace(/\[@[^\]]*\]|\s/gu,'')).length
  s.text.split('\n').forEach((line,n)=>{
   for(const m of line.matchAll(/\[@([^\]\n]*)(\]|$)/g)){
    if(!m[2]||!known.has(m[1]))issues.push([i,'第 '+(n+1)+' 行 · 未登记或格式错误 '+m[0]])
    else if(!keys.includes(m[1]))keys.push(m[1])
   }
   if(/\d\s*[%％]/.test(line)&&!line.includes('[@'))issues.push([i,'第 '+(n+1)+' 行 · 请复核百分比来源'])
  })
 }
 return {count,issues,keys,unused:p.refs.filter(r=>!keys.includes(r.key)).map(r=>r.key)}
}
export function markdown(p){
 const {keys}=audit(p)
 const body=[...p.sections,...(p.figures?[{title:'图表',text:p.figures}]:[])].map(s=>'## '+s.title+'\n\n'+s.text.replace(/\[@([^\]\n]+)\]/g,(m,k)=>keys.includes(k)?'<sup>['+(keys.indexOf(k)+1)+']</sup>':m))
 return ['# '+p.title,...body,...(keys.length?['## 参考文献',...keys.map((k,i)=>'['+(i+1)+'] '+p.refs.find(r=>r.key===k).title)]:[])].join('\n\n')
}
export function importRefs(p,lines){
 const refs=p.refs.slice(),seen=new Set(refs.map(r=>r.key))
 for(const [i,line] of lines.split(/\r?\n/).entries()){
  if(!line.trim())continue
  const m=line.trim().match(/^([a-zA-Z0-9_.:-]{1,100})\s+(.+)$/)
  if(!m||seen.has(m[1]))throw Error('第 '+(i+1)+' 行格式不正确或引用键重复，未导入任何条目')
  refs.push({key:m[1],title:m[2]});seen.add(m[1])
 }
 if(refs.length===p.refs.length)throw Error('请粘贴至少一条文献')
 return check({...p,refs})
}
export function reviseRef(p,index,key,title){
 const old=p.refs[index].key
 const refs=p.refs.map((r,j)=>j===index?{key,title}:r)
 const rename=t=>t.replaceAll('[@'+old+']',()=> '[@'+key+']')
 return check({...p,refs,sections:p.sections.map(s=>({...s,text:rename(s.text)})),figures:rename(p.figures)})
}
export function blind(p,terms=''){
 const keys=new Map()
 let text=[...p.sections,{title:'图表',text:p.figures}].filter(s=>s.text.trim()&&!/^(?:致谢|作者简介|基金项目|参考文献|acknowledg|references)/i.test(s.title.trim())).map(s=>s.title+'\n'+s.text).join('\n\n')
 text=text.replace(/^\s*(?:作者|通讯作者|单位|学号|学院|学校|导师|指导教师|基金项目|姓名|邮箱|电话|author|affiliation)\s*[:：].*$/gmi,'[身份信息已移除]')
 .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[邮箱]').replace(/\b1[3-9]\d{9}\b/g,'[手机]')
 .replace(/\[@([^\]\n]+)\]/g,(_,k)=>{if(!keys.has(k))keys.set(k,keys.size+1);return '['+keys.get(k)+']'})
 for(const term of [p.title,...terms.split(/[,，\n]/)].map(x=>x.trim()).filter(Boolean).sort((a,b)=>b.length-a.length))text=text.replaceAll(term,'[已隐藏]')
 return text.trim()
}
export function preflight(p){
 const a=audit(p),out=['本地预检 · 不评价学术质量']
 for(const [i,m] of a.issues)out.push((p.sections[i]?.title||'图表')+' · '+m)
 for(const s of p.sections){
  if(/待补|待填|TODO|TBD|此处插入/i.test(s.text))out.push(s.title+' · 存在待填内容')
  if(/显著|优于|提升/.test(s.text)&&!/\[@/.test(s.text)&&!/\d/.test(s.text))out.push(s.title+' · 请定位结论所依据的数据或文献')
 }
 if(a.unused.length)out.push('未被引用的条目 '+a.unused.join('、'))
 if(out.length===1)out.push('上述规则未发现问题')
 return out.join('\n')
}
