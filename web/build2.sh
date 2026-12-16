#!/usr/bin/env bash
# 优化版：压缩内联脚本 + 数据 JSON.parse 化 + 校情档案延迟加载
set -e
cd "$(dirname "$0")"
mkdir -p dist
node - <<'JS'
const fs=require('fs');
const babel=require('/opt/runtime/nodejs/node_modules/@babel/core');
const mini=(src)=>babel.transformSync(src,{compact:true,comments:false,minified:true,babelrc:false,configFile:false,sourceType:'script',cloneInputAst:false,generatorOpts:{jsescOption:{minimal:true}}}).code;

let h=fs.readFileSync('template.html','utf8');

/* data.js -> JSON.parse 形式（解析快 2~3 倍） */
const vm=require('vm');
const dataSrc=fs.readFileSync('src/data.js','utf8');
const dctx={}; vm.runInNewContext(dataSrc,dctx);
const dataObj=dctx.DATA;
const dataJSON=JSON.stringify(dataObj).replace(/<\//g,'<\\/');
const dataJS='</script><script type="application/json" id="__DATA__">'+dataJSON+'</script><script>var DATA=JSON.parse(document.getElementById("__DATA__").textContent);';

/* campus.js -> 延迟加载（只在院校详情用） */
const campusSrc=fs.readFileSync('src/campus.js','utf8');
fs.writeFileSync('dist/campus.js',campusSrc.replace(/^\/\*[\s\S]*?\*\//,''));

const siteSrc=fs.readFileSync('src/site.js','utf8');
const licSrc=fs.readFileSync('src/license.js','utf8');

h=h.replace('<script src="site.js"></script>','<script>'+mini(siteSrc)+'</script>');
h=h.replace('<script src="data.js"></script>','<script>'+dataJS+'</script>');
h=h.replace('<script src="campus.js"></script>','<script>(function(){var s=document.createElement("script");s.src="campus.js";s.async=true;document.head.appendChild(s);})();</script>');
h=h.replace('<script src="license.js"></script>','<script>'+mini(licSrc)+'</script>');

/* 其余内联脚本一并压缩 */
h=h.replace(/<script>([\s\S]*?)<\/script>/g,(m,code)=>{
  try{ return '<script>'+mini(code)+'</script>'; }catch(e){ console.log('skip block',e.message.slice(0,60)); return m; }
});
fs.writeFileSync('dist/index.html',h);
console.log('dist/index.html',(h.length/1024).toFixed(1)+'KB','campus.js',(fs.statSync('dist/campus.js').size/1024).toFixed(1)+'KB');
JS
