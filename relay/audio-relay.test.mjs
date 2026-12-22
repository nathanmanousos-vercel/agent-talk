import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {EventEmitter} from 'node:events';
import * as sessionConfig from './session-context.mjs';
const server=await readFile(new URL('./server.mjs',import.meta.url),'utf8');
// Exercise the real browser-message handler, with network/queue boundaries stubbed.
const begin=server.indexOf("  ws.on('message', async raw => {")+"  ws.on('message', async raw => {".length;
const end=server.indexOf("\n  });\n  ws.on('close'",begin);
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const handler=new AsyncFunction('raw','c','send','WebSocket','ws','process','ready','rpc','recentTurns','ReplyWatcher','LIVE_MODEL',server.slice(begin,end));

test('voice startup requests GPT-Live 1.2 with client delegation',async()=>{
 const sent=[];
 const c={fail(message){assert.fail(message)},trace(){}};
 await handler(JSON.stringify({type:'start',threadId:'chat'}),c,(target,event)=>sent.push({target,event}),
  EventEmitter,{}, {env:{AI_GATEWAY_API_KEY:'test-key'}}, Promise.resolve(),
  async()=>({thread:{id:'chat'}}),async()=>[],class {},sessionConfig.LIVE_MODEL);
 c.live.emit('open');
 const startup=sent.filter(({target})=>target===c.live).map(({event})=>event);
 assert.equal(startup.length,1);
 assert.equal(startup[0].type,'session.start');
 assert.equal(startup[0].session.model,'openai/gpt-live-1.2');
 assert.deepEqual(startup[0].session.delegation,{type:'client'});
 assert.deepEqual(startup[0].session.audio.format,{type:'audio/pcm',rate:24000});
});
test('speech followed by quiet microphone frames all reaches Gateway so it can detect a turn ending',async()=>{
 const forwarded=[];
 const c={closing:false,live:{readyState:1},fail(message){throw Error(message)}};
 const ws={close(){}};
 for(const speechAt of [123,null,null,null])await handler(JSON.stringify({type:'audio',speechAt,audio:'AAAA'}),c,(_,e)=>forwarded.push(e),{OPEN:1},ws);
 assert.equal(forwarded.length,4,'Quiet frames must reach Gateway, not be discarded before end-of-turn detection');
 assert.ok(forwarded.every(e=>e.type==='session.input_audio.append'));
});
