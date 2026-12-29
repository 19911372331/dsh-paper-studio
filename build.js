import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const core=read('core.js').replaceAll('export ',' ')
const library='/*'+read('fflate-LICENSE.txt')+'*/\n'+read('zip.min.js')
const html=read('template.html').replace('/*CORE*/',()=>[library,core,read('polish.js').replaceAll('export ',' '),read('polish-ui.js'),read('formats.js'),read('actions.js')].join('\n;\n'))
writeFileSync(new URL('workbench.html',import.meta.url),html)
