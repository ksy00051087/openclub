// 서비스 워커 저장 목록에 앱 파일이 빠지지 않았는지
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
test('sw.js가 앱 파일을 모두 저장한다', ()=>{
  const sw=readFileSync('sw.js','utf8'),list=JSON.parse(sw.match(/const SHELL=(\[[\s\S]*?\]);/)[1].replace(/'/g,'"'));
  const need=['index.html','config.js','manifest.webmanifest','css/app.css',...readdirSync('js').filter(f=>f.endsWith('.js')).map(f=>'js/'+f),...readdirSync('js/data').map(f=>'js/data/'+f)];
  for(const f of need)assert.ok(list.includes(f),`${f} 가 SHELL에 없어요`);
});
