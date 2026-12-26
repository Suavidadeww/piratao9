import sharp from 'sharp'
import {mkdir,readdir} from 'node:fs/promises'
await mkdir('public/art/r',{recursive:true})
for(const file of await readdir('public/art')){
 if(!file.endsWith('.webp'))continue
 const widths=file.endsWith('-wide.webp')?[680,1024]:file.endsWith('-logo.webp')?[360]:[220,340]
 for(const width of widths){
 await sharp('public/art/'+file).resize({width,withoutEnlargement:true}).webp({quality:width<360?76:80,effort:5}).toFile('public/art/r/'+width+'-'+file)
 }
}