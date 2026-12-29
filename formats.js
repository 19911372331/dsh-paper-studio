// A single set of paragraphs, citations and tables for print and Word.
function publication(p){
 const {keys}=audit(p)
 const numbers=new Map(keys.map((key,i)=>[key,i+1]))
 const entries=new Map(p.refs.map(r=>[r.key,r.title]))
 const blocks=[{kind:'title',text:p.title}]
 for(const s of [...p.sections,...(p.figures?[{title:'图表',text:p.figures}]:[])]){
  blocks.push({kind:'heading',text:s.title})
  const lines=s.text.split(/\r?\n/)
  const cells=l=>l.trim().slice(1,-1).split('|').map(c=>c.trim())
  const isRow=l=>/^\s*\|.+\|\s*$/.test(l||'')
  for(let j=0;j<lines.length;j++){
   if(isRow(lines[j])&&isRow(lines[j+1])&&cells(lines[j+1]).every(x=>/^:?-{3,}:?$/.test(x))&&cells(lines[j]).length===cells(lines[j+1]).length){
    const rows=[cells(lines[j])]
    j++
    while(isRow(lines[j+1])&&cells(lines[j+1]).length===rows[0].length)rows.push(cells(lines[++j]))
    blocks.push({kind:'table',rows})
   }else if(lines[j].trim())blocks.push({kind:'body',text:lines[j]})
  }
 }
 if(keys.length)blocks.push({kind:'heading',text:'参考文献'})
 keys.forEach((k,j)=>blocks.push({kind:'ref',text:'['+(j+1)+'] '+entries.get(k)}))
 function runs(text,kind,format){
  if(!['body','cell'].includes(kind))return format(text,false)
  return text.split(/(\[@[a-zA-Z0-9_.:-]+\])/g).map(x=>{
   const n=x.startsWith('[@')&&x.endsWith(']')&&numbers.get(x.slice(2,-1))
   return n?format('['+n+']',true):format(x,false)
  }).join('')
 }
 return {blocks,runs}
}
function proof(p){
 const {blocks,runs}=publication(p)
 const render=(s,k)=>runs(s,k,(x,sup)=>sup?'<sup>'+x+'</sup>':esc(x))
 return blocks.map(({kind,text,rows})=>{
  if(rows)return '<table>'+rows.map((row,j)=>'<tr>'+row.map(x=>j?'<td>'+render(x,'cell')+'</td>':'<th>'+render(x,'cell')+'</th>').join('')+'</tr>').join('')+'</table>'
  const tag=kind==='title'?'h1':kind==='heading'?'h2':'p'
  return '<'+tag+' class="'+kind+'">'+render(text,kind)+'</'+tag+'>'
 }).join('')
}
function wordFile(p){
 const {blocks,runs}=publication(p)
 const border=(side,sz)=>'<w:'+side+' w:val="single" w:sz="'+sz+'" w:color="000000"/>'
 function paragraph(text,kind){
  const center=kind==='title',bold=center||kind==='heading'||kind==='header'
  const size=center?36:kind==='heading'?30:kind==='body'?24:21
  const props=(bold?'<w:keepNext/>':'')+'<w:spacing w:before="'+(bold?160:0)+'" w:after="100" w:line="360" w:lineRule="auto"/>'+(kind==='body'?'<w:ind w:firstLineChars="200"/>':'')+(center?'<w:jc w:val="center"/>':'')+(kind==='heading'?'<w:outlineLvl w:val="0"/>':'')
  const content=runs(text,kind==='header'?'cell':kind,(x,sup)=>{
   const safe=esc(x.toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,''))
   return '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="'+(bold?'黑体':'宋体')+'"/>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/>'+(sup?'<w:vertAlign w:val="superscript"/>':'')+'</w:rPr><w:t xml:space="preserve">'+safe+'</w:t></w:r>'
  })
  return '<w:p><w:pPr>'+props+'</w:pPr>'+content+'</w:p>'
 }
 function table(rows){
  const width=Math.floor(9026/rows[0].length)
  const grid=rows[0].map(()=>'<w:gridCol w:w="'+width+'"/>').join('')
  const body=rows.map((row,j)=>'<w:tr>'+(!j?'<w:trPr><w:tblHeader/></w:trPr>':'')+row.map(x=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+(!j?'<w:tcBorders>'+border('bottom',6)+'</w:tcBorders>':'')+'</w:tcPr>'+paragraph(x,j?'cell':'header')+'</w:tc>').join('')+'</w:tr>').join('')
  return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>'+border('top',12)+border('bottom',12)+'</w:tblBorders></w:tblPr><w:tblGrid>'+grid+'</w:tblGrid>'+body+'</w:tbl>'
 }
 const body=blocks.map(b=>b.rows?table(b.rows):paragraph(b.text,b.kind)).join('')
 const xml=x=>fflate.strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+x)
 return fflate.zipSync({
 '[Content_Types].xml':xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
 '_rels/.rels':xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
 'word/document.xml':xml('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>')
 })
}
function downloadFile(name,data,type){
 const link=document.createElement('a')
 link.download=name
 link.href=URL.createObjectURL(new Blob([data],{type}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function overleaf(p){
 const {blocks,runs}=publication(p)
 const tex=x=>x.replace(/[\x00-\x1f]/g,' ').replace(/[\\{}%&#_$^~<>]/g,c=>({'\\':'\\textbackslash{}','^':'\\textasciicircum{}','~':'\\textasciitilde{}','<':'\\textless{}','>':'\\textgreater{}'}[c]||'\\'+c))
 const render=(s,k)=>runs(s,k,(x,sup)=>sup?'\\textsuperscript{\\cite{ref'+x.slice(1,-1)+'}}':tex(x))
 // $…$、$$…$$ 保留为公式；可读写文件或改宏的命令按纯文本转义
 const unsafe=/\^\^|\\(?:input|include|write|read|open|def|edef|gdef|xdef|let|catcode|csname|immediate|special|usepackage|loop)/
 const rich=(s,k)=>s.split(/(\$\$[^$]+\$\$|\$(?![\s$])[^$\n]*?[^\s$\\]\$(?!\d))/).map((x,j)=>j%2&&!unsafe.test(x)?x:render(x,k)).join('')
 const lines=['% !TeX program = xelatex','\\documentclass[UTF8,a4paper,12pt,fontset=fandol]{ctexart}','\\usepackage[margin=25mm]{geometry}','\\usepackage{booktabs,tabularx,amsmath,amssymb,graphicx}','\\setlength{\\emergencystretch}{3em}','\\begin{document}']
 const keys=audit(p).keys
 const content=keys.length?blocks.slice(0,-keys.length-1):blocks
 for(const {kind,text,rows} of content){
  if(kind==='title')lines.push('\\begin{center}\\LARGE\\bfseries '+tex(text)+'\\end{center}')
  else if(kind==='heading')lines.push('\\section*{'+tex(text)+'}')
  else if(rows){
   lines.push('\\par\\medskip\\noindent\\begin{tabularx}{\\linewidth}{*{'+rows[0].length+'}{X}}','\\toprule')
   rows.forEach((row,i)=>{lines.push(row.map(c=>rich(c,'cell')).join(' & ')+' \\\\');if(!i)lines.push('\\midrule')})
   lines.push('\\bottomrule','\\end{tabularx}\\par\\medskip')
  }else{
   const img=text.trim().match(/^!\[([^\]]*)\]\(([A-Za-z0-9_\/-]+\.(?:png|jpe?g|pdf))\)$/i)
   if(img)lines.push('\\begin{center}\\IfFileExists{'+img[2]+'}{\\includegraphics[width=.8\\linewidth]{'+img[2]+'}}{\\fbox{\\detokenize{'+img[2]+'}}}\\par '+tex(img[1])+'\\end{center}')
   else lines.push(rich(text,'body')+'\\par')
  }
 }
 if(keys.length)lines.push('\\bibliographystyle{unsrt}','\\bibliography{refs}')
 lines.push('\\end{document}')
 const refs=keys.map((k,i)=>'@misc{ref'+(i+1)+',\n  howpublished = {'+tex(p.refs.find(r=>r.key===k).title)+'}\n}').join('\n\n')
 const pack={'main.tex':lines.join('\n'),'refs.bib':refs||'% No citations','README.txt':'在 Overleaf 上传整个 ZIP，主文件 main.tex，编译器 XeLaTeX。使用 BibTeX 与 unsrt，未登记引用以原文保留。完整文献条目作为 howpublished 保留。表格不跨页。'}
 return fflate.zipSync(Object.fromEntries(Object.entries(pack).map(([k,v])=>[k,fflate.strToU8(v)])))
}
