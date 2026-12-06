const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function app(path,data){
  const context=vm.createContext({window:{location:{pathname:path},localStorage:{
    get length(){return data.size;},key:i=>[...data.keys()][i] || null,
    getItem:k=>data.has(k)?data.get(k):null,
    setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)
  }}});
  for(const name of ['SettingsStorage','DraftGateway','LatencyService']){
    const start=html.indexOf(`  const ${name} = (() => {`),end=html.indexOf('\n  })();',start)+'\n  })();'.length;
    vm.runInContext(html.slice(start,end),context);
  }
  return code=>vm.runInContext(code,context);
}
test('main preserves legacy settings while previews isolate reads, writes and deletions per PR',()=>{
  const data=new Map([
    ['csm:draft.active','曲A'],['csm:draft:曲A','main song'],['csm:latency.ms','40'],
    ['csm:drums.offset','0.12'],['csm:drums.on','0'],['csm:drums.kit','main kit']
  ]);
  const original=new Map(data), main=app('/complex-song-metronome/',data);
  const first=app('/complex-song-metronome/pr-preview/pr-123/',data);
  const second=app('/complex-song-metronome/pr-preview/pr-124/index.html',data);
  assert.equal(main('DraftGateway.read("曲A")'),'main song');
  assert.equal(main('LatencyService.ms()'),40);
  assert.equal(data.get('csm:main:draft:曲A'),'main song');
  data.set('csm:draft:曲A','old preview overwrite');
  assert.equal(main('DraftGateway.read("曲A")'),'main song');
  data.set('csm:draft:曲A','main song');
  assert.equal(first('DraftGateway.getActive()'),null);
  assert.equal(first('LatencyService.ms()'),0);
  first('DraftGateway.write("曲A","preview song");DraftGateway.setActive("曲A");LatencyService.set(90);');
  for(const key of ['csm:drums.offset','csm:drums.on','csm:drums.kit']){
    assert.equal(first(`SettingsStorage.getItem(${JSON.stringify(key)})`),null);
    first(`SettingsStorage.setItem(${JSON.stringify(key)},"preview")`);
    assert.equal(second(`SettingsStorage.getItem(${JSON.stringify(key)})`),null);
    first(`SettingsStorage.removeItem(${JSON.stringify(key)})`);
  }
  assert.equal(second('DraftGateway.getActive()'),null);
  assert.equal(app('/complex-song-metronome/pr-preview/pr-123/index.html',data)('DraftGateway.read("曲A")'),'preview song');
  first('DraftGateway.remove("曲A");DraftGateway.setActive(null);');
  for(const [key,value] of original)assert.equal(data.get(key),value,key);
});

test('storage failure stays non-fatal for draft and latency settings',()=>{
  const context=vm.createContext({window:{location:{pathname:'/pr-preview/pr-9/'},localStorage:{
    getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}
  }}});
  for(const name of ['SettingsStorage','DraftGateway','LatencyService']){
    const start=html.indexOf(`  const ${name} = (() => {`),end=html.indexOf('\n  })();',start)+'\n  })();'.length;
    vm.runInContext(html.slice(start,end),context);
  }
  assert.equal(vm.runInContext('DraftGateway.available',context),false);
  assert.equal(vm.runInContext('DraftGateway.read("曲")',context),null);
  assert.doesNotThrow(()=>vm.runInContext('LatencyService.set(30)',context));
});

test('main migrates once and never reimports legacy keys after deleting a scoped value',()=>{
  const data=new Map([['csm:draft.active','曲A'],['csm:draft:曲A','old draft']]);
  const main=app('/complex-song-metronome/',data);
  main('DraftGateway.remove("曲A");DraftGateway.setActive(null)');
  data.set('csm:draft.active','曲A');data.set('csm:draft:曲A','old preview');
  const reloaded=app('/complex-song-metronome/index.html',data);
  assert.equal(reloaded('DraftGateway.getActive()'),null);
  assert.equal(reloaded('DraftGateway.read("曲A")'),null);
});
