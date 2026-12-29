import {lookup,review,polish} from './services.js'
export function connect(ctx,links){
 const active=new Set()
 ctx.effect(()=>ctx.webServer.register({kind:'exact',path:'/paper-studio/action',auth:'required',async handler(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json; charset=utf-8')
  const file=links.get(req.headers['x-paper-key'])
  if(!file||req.method!=='POST')return void res.writeHead(403).end('{}')
  const controller=new AbortController()
  res.on('close',()=>controller.abort())
  try{
   let s=''
   req.setEncoding('utf8')
   for await(const chunk of req){s+=chunk;if(s.length>200000)throw Error('请求过长')}
   const data=JSON.parse(s)
   let value
   switch(data.op){
    case 'search':value=await lookup(data.query,controller.signal);break
    case 'providers':value=ctx.llm.listProviders().map(x=>x.id);break
    case 'models':
     if(!ctx.llm.listProviders().some(x=>x.id===data.provider))throw Error('请选择可用的模型服务')
     value=(await ctx.llm.listModels(data.provider)).map(x=>x.id);break
    case 'polish':case 'review':
     if(active.has(file))throw Error('当前稿件已有模型任务')
     active.add(file)
     try{value=await (data.op==='review'?review:polish)(ctx.llm,data,controller.signal)}finally{active.delete(file)}
     break
    default:throw Error('未知操作')
   }
   res.end(JSON.stringify({value}))
  }catch(e){
   const error=/^(?:请|当前|模型|匿名稿|Crossref|请求过长)/.test(e.message)?e.message:'请求未完成，请检查 Harness 配置和网络'
   res.writeHead(400).end(JSON.stringify({error}))
  }
 }}))
}
