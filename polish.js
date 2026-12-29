// Split into paragraphs while retaining blank lines and original line endings.
export function protectedTerms(value=''){
 if(typeof value!=='string'||value.length>600)throw Error('请将保护词控制在 600 字以内')
 return [...new Set(value.split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean))]
}
export function editableLines(text){
 let fence='',math=false
 return text.split('\n').map((raw,n)=>{
  const line=raw.trim()
  const marker=line.match(/^(\x60{3,}|~{3,})/)?.[1]
  if(marker){if(!fence)fence=marker;else if(marker===fence)fence='';return null}
  if(fence)return null
  if((line.match(/\$\$/g)||[]).length%2){math=!math;return null}
  if(math||!line||/[\x60$\\|=]|^#|^>|^(?:图|表)\s*\d|^(?:关键词|关键字|参考文献|keywords)\s*[:：]?|^\[\d+\]|https?:\/\//i.test(line))return null
  return {n,line}
 }).filter(Boolean)
}
function signature(line){
 return line.match(/\[@[^\]\n]*\]|\[[0-9,，–—\s-]+\]|“[^”]*”|「[^」]*」|"[^"]*"|《[^》]*》|[+−-]?\d+(?:[.,]\d+)*(?:[%％‰℃°]|万|亿|千米|公里|毫秒|分钟|小时|秒|米|年|月|日|倍|人|次)?|[A-Za-z]+(?:[-_.][A-Za-z]+)*|未能|尚未|并非|不能|不得|不|无|可能|或许|显著|至少|至多|高于|低于|增加|减少|下降|提高|降低/g)||[]
}
export function safeChange(before,after,terms=[]){
 if(typeof after!=='string'||!after.trim()||/[\r\n\x00]/.test(after)||after.length>before.length*1.6+8||after.length<before.length*.45)return false
 if(JSON.stringify(signature(before))!==JSON.stringify(signature(after)))return false
 if(!terms.every(k=>before.split(k).length===after.split(k).length))return false
 return true
}
export function concise(line){
 return line.replace(/(^|[。！？])(?:值得一提的是|需要指出的是|众所周知|毋庸置疑|不难发现|综上所述|总而言之|总的来说|由此可见|从某种意义上来说)[，,]\s*(?=[^，。！？])/g,'$1')
 .replaceAll('在当前阶段','目前').replaceAll('在现阶段','现阶段')
 .replaceAll('在实际应用的过程中','在实际应用中').replaceAll('在具体实施的过程中','在实施过程中')
 .replaceAll('在此基础之上','在此基础上').replaceAll('从而使得','从而使')
 .replaceAll('具有十分重要的意义','具有重要意义').replaceAll('起到了至关重要的作用','起了关键作用')
 .replaceAll('发挥着至关重要的作用','发挥着关键作用').replaceAll('通过对比可以发现','对比发现')
 .replace(/(本文|本研究|本实验)对([^，。；\n]{1,36}?)进行了(分析|测试|评估|比较|验证|讨论|调查|研究)(?=[，。；、]|$)/g,'$1$3了$2')
 .replaceAll('进行进一步的','进一步').replaceAll('为了能够','为了')
 .replaceAll('涉及到','涉及').replaceAll('并且同时','同时').replaceAll('截至目前为止','截至目前')
 .replaceAll('是否能够','能否').replaceAll('基本上来说','基本上')
 .replace(/由于([^，。；\n]{1,30}?)的原因(?=[，,])/g,'由于$1').replaceAll('主要原因是因为','主要原因是')
}
export function proposals(text,terms=[],modelRows=null){
 const list=[],skipped=[]
 for(const {n,line} of editableLines(text)){
  const after=modelRows?modelRows.get(n):concise(line)
  if(after===line)continue
  if(!safeChange(line,after,terms)){skipped.push(n+1);continue}
  list.push({n,before:line,after:after.trim()})
 }
 return {list,skipped}
}
export function applyLines(text,list){
 const lines=text.split('\n')
 for(const {n,before,after} of list){
  if(lines[n]?.trim()!==before)throw Error('原文已变化，请重新生成')
  lines[n]=lines[n].replace(before,()=>after)
 }
 return lines.join('\n')
}
