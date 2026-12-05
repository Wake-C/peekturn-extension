import test from 'node:test';
import assert from 'node:assert/strict';

const id = 'peekturn-test';
const popup = {id, url:`chrome-extension://${id}/popup.html`};
const youtube = {id, url:'https://www.youtube.com/watch?v=test', tab:{id:1}};

test('saved watching preferences reach open videos and are restored by a fresh session', async () => {
  let receive, storageChanged, broadcast;
  const stored = {apiKey:'private-key'};
  globalThis.chrome = {
    runtime:{id, onMessage:{addListener(fn){receive=fn;}}},
    storage:{
      local:{
        async setAccessLevel(){},
        async get(defaults){return Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,stored[key]??value]));},
        async set(patch){
          const changes = Object.fromEntries(Object.entries(patch).map(([key,newValue])=>[key,{oldValue:stored[key],newValue}]));
          Object.assign(stored,patch);
          storageChanged(changes,'local');
        },
      },
      onChanged:{addListener(fn){storageChanged=fn;}},
    },
    tabs:{async query(){return [{id:1}];}, async sendMessage(tab,message){broadcast?.({tab,message});}},
  };
  try {
    await import('../src/background.js');
    const send = (sender,message) => new Promise(resolve=>receive(message,sender,resolve));
    assert.deepEqual((await send(popup,{type:'view:get'})).view,{enabled:false,position:'right',comments:false,focusTheme:'light',captions:true});
    const changed = new Promise(resolve=>{broadcast=resolve;});
    const choice = {enabled:true,position:'below',comments:true,focusTheme:'dark',captions:false};
    assert.deepEqual((await send(popup,{type:'view:set',...choice})).view,choice);
    assert.deepEqual(await changed,{tab:1,message:{type:'view:changed',view:choice}});
    assert.equal((await send(youtube,{type:'view:set',position:'hidden'})).ok,false);
    const fresh = await send(youtube,{type:'settings:get'});
    assert.deepEqual(fresh.view,choice);
    assert.equal(Object.hasOwn(fresh.settings,'apiKey'),false);
    assert.deepEqual((await send(popup,{type:'view:set',comments:false})).view,{...choice,comments:false});
    assert.deepEqual((await send(popup,{type:'view:set',focusTheme:'light'})).view,{...choice,comments:false,focusTheme:'light'});
    assert.deepEqual((await send(youtube,{type:'view:set',enabled:false})).view,{...choice,comments:false,focusTheme:'light',enabled:false});
    assert.deepEqual((await send(youtube,{type:'view:set',captions:true})).view,{...choice,comments:false,focusTheme:'light',enabled:false,captions:true});
    assert.equal((await send(youtube,{type:'view:set',comments:true})).ok,false);
    assert.equal((await send(youtube,{type:'view:set',enabled:'yes'})).ok,false);
    assert.equal((await send(youtube,{type:'view:set',captions:'no'})).ok,false);
    assert.equal((await send(youtube,{type:'view:set'})).ok,false);
  } finally {
    delete globalThis.chrome;
  }
});
