import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {apply} from './index.js'
import {blank,check,audit,markdown,importRefs,reviseRef} from './core.js'
test('引用顺序、重复引用、未登记引用和重复键',()=>{
 const p=blank()
 p.refs=[{key:'A',title:'甲'},{key:'B',title:'乙'}]
 p.sections[0].text='[@B][@A][@B][@C]'
 assert.deepEqual(audit(p).keys,['B','A'])
 assert.match(markdown(p),/<sup>\[1\]<\/sup><sup>\[2\]<\/sup><sup>\[1\]<\/sup>\[@C\]/)
 assert.match(audit(p).issues[0][1],/未登记/)
 p.refs.push(p.refs[0]);assert.throws(()=>check(p))
})
test('注册、会话隔离、重载、冲突与导出',async()=>{
 const old=process.env.DSH_HOME,dir=mkdtempSync(join(tmpdir(),'paper-test-'))
 process.env.DSH_HOME=dir
 try{
 const tools=new Map(),ctx={tools:{register:t=>tools.set(t.name,t)},effect:f=>f(),webServer:{register(){}}}
 apply(ctx);assert.equal(tools.size,8)
 const call=(n,a={},id='a')=>tools.get('paper_'+n).execute(a,{agent:{session:{id}}})
 const args={rev:0,field:'text',section:1,value:'一段文字'}
 await call('edit',args)
 await assert.rejects(call('edit',args),/版本/)
 apply(ctx)
 assert.match(await call('export'),/一段文字/)
 assert.doesNotMatch(await call('export',{},'b'),/一段文字/)
 assert.equal(JSON.parse(await call('read')).rev,1)
 const patch={rev:1,section:1,before:'一段',after:'两段'}
 await call('patch',patch)
 assert.match(await call('export'),/两段文字/)
 await assert.rejects(call('patch',{...patch,rev:2}),/唯一/)
 await call('edit',{...args,rev:2,value:'重复重复'})
 await assert.rejects(call('patch',{...patch,rev:3,before:'重复'}),/唯一/)
 assert.match(await call('open'),/paper-studio#/)
 }finally{if(old===undefined)delete process.env.DSH_HOME;else process.env.DSH_HOME=old;rmSync(dir,{recursive:true})}
})
test('批量导入原子性与文献改键',()=>{
 const p=importRefs(blank(),'a 甲\nb 乙')
 assert.throws(()=>importRefs(p,'c 丙\na 甲'),/第 2 行/)
 assert.equal(p.refs.length,2)
 p.sections[1].text='[@a][@ab][@a]'
 p.figures='表 [@a]'
 const q=reviseRef(p,0,'A1','修改')
 assert.equal(q.sections[1].text,'[@A1][@ab][@A1]')
 assert.equal(q.figures,'表 [@A1]')
 assert.throws(()=>reviseRef(p,0,'b','重复'))
})
import {blind,preflight} from './core.js'
import {review} from './services.js'
test('匿名稿排除元数据、遮盖标记并重编号',()=>{
 const p=blank()
 p.title='课题名称'
 p.review='个人批注'
 p.refs=[{key:'private',title:'作者自引'}]
 p.sections[0].text='作者：某人\n某大学的研究 [@private] private@example.org\n待填'
 p.sections.push({title:'致谢',text:'某团队'})
 const text=blind(p,'某大学')
 assert.doesNotMatch(text,/某人|某大学|某团队|private|课题名称|作者自引|个人批注/)
 assert.match(text,/\[1\]/)
 assert.match(preflight(p),/待填/)
})
test('仅请求指定模型，隔离评审上下文，拒绝截断响应',async()=>{
 const data={provider:'test',model:'a',text:'待审稿'}
 let finish='stop'
 const llm={listProviders:()=>[{id:'test'}],listModels:async()=>[{id:'a'}],async *stream({messages}){
 assert.equal(messages.length,1)
 assert.equal(messages[0].content[0].text,data.text)
 yield {type:'text-delta',text:'建议'}
 yield {type:'finish',reason:{kind:finish}}
 }}
 assert.equal(await review(llm,data),'建议')
 finish='max-tokens'
 await assert.rejects(review(llm,data),/完整/)
 await assert.rejects(review(llm,{...data,text:' '}),/匿名稿/)
})
import {safeChange,proposals,applyLines} from './polish.js'
import {polish} from './services.js'
test('精简中文，保留换行、表格、引语、保护词和代码',()=>{
 const s='  本文对系统进行了测试。\r\n\n| 为了能够 |\n“为了能够”\n在当前阶段\n~~~\n为了能够\n~~~'
 const r=proposals(s,['在当前阶段'])
 assert.equal(r.list.length,1)
 assert.equal(applyLines(s,r.list),s.replace('本文对系统进行了测试。','本文测试了系统。'))
 assert.throws(()=>applyLines('改过的正文',r.list),/已变化/)
})
test('拦截数据、引文、缩写及否定语气变化',()=>{
 for(const [a,b] of [['3.2 米','30 米'],['[@a]','[@b]'],['GNSS','GPS'],['未能通过','通过'],['“采样”','“观测”']])assert.equal(safeChange(a,b),false)
})
test('仅返回检查通过的模型段落，不接受缺段结果',async()=>{
 const a={provider:'test',model:'m',terms:'误差',text:'本文对系统进行了测试。\n误差为 3.2 米。'}
 const rows=[{n:0,line:'本文测试了系统。'},{n:1,line:'误差为 30 米。'}]
 const llm={listProviders:()=>[{id:'test'}],listModels:async()=>[{id:'m'}],async *stream(){
 yield {type:'text-delta',text:JSON.stringify(rows)}
 yield {type:'finish',reason:{kind:'stop'}}
 }}
 const r=await polish(llm,a)
 assert.equal(r.list.length,1)
 assert.deepEqual(r.skipped,[2])
 rows.pop()
 await assert.rejects(polish(llm,a),/格式或顺序/)
})

test('1.5：公式与插图导出、新润色规则',async()=>{
 const {concise}=await import('./polish.js')
 const {readFileSync}=await import('node:fs')
 const vm=await import('node:vm')
 assert.equal(concise('该方法涉及到定位。'),'该方法涉及定位。')
 let files
 const c={audit,fflate:{strToU8:x=>x,zipSync:x=>files=x},p:blank()}
 c.p.sections[0].text='能量 $E=mc^2$ 占 50%。\n![结构](fig/a.png)\n$\\input{x}$'
 vm.runInNewContext(readFileSync(new URL('./formats.js',import.meta.url),'utf8')+';overleaf(p)',c)
 const out=files['main.tex']
 assert.ok(out.includes('$E=mc^2$')&&out.includes('50\\%')&&out.includes('includegraphics')&&!out.includes('$\\input'))
})
