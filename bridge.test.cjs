const assert = require('node:assert/strict');
const policy = require('./content/bridge-policy.js');
const auth = { method: 'POST', host: '127.0.0.1:40000', origin: 'chrome-extension://sample',
  token: 'Bearer test-only', port: 40000, expectedToken: 'test-only', expiresAt: 2000, now: 1000, extensionID: 'sample' };
assert.equal(policy.authorized(auth), true);
for (const alteration of [{origin:'https://evil.example'}, {host:'evil.example:40000'},
  {token:'Bearer wrong'}, {expectedToken:null}, {now:2001}, {method:'GET'}])
  assert.equal(policy.authorized({...auth,...alteration}), false);

const cookie = {domain:'.chatgpt.com',path:'/',name:'test',value:'synthetic-only',secure:true,
  httpOnly:true,hostOnly:false,session:false,expirationDate:5000,sameSite:'lax'};
const accepted = policy.normalizeCookies([cookie],1000)[0];
assert.equal(accepted.httpOnly,true);
assert.equal(accepted.secure,true);
assert.equal(accepted.expiry,5000);
assert.equal(accepted.value,cookie.value);
for (const alteration of [{domain:'.example.com'}, {domain:'.chatgpt.com.evil.example'},
  {domain:'chatgpt.com',hostOnly:false}, {partitionKey:{topLevelSite:'https://example.com'}},
  {name:'bad\nname'}, {value:'bad\nvalue'}, {expirationDate:NaN}, {sameSite:'bad'}])
  assert.throws(()=>policy.normalizeCookies([{...cookie,...alteration}],1000));
assert.throws(()=>policy.normalizeCookies([{...cookie,expirationDate:999}],1000));
assert.throws(()=>policy.normalizeCookies(Array(121).fill(cookie),1000));

(async()=>{
  global.JSWindowActorChild = class {};
  const {AISidebarComposeChild} = await import('./content/ComposeChild.sys.mjs');
  const actor = new AISidebarComposeChild();
  const editor = {textContent:'',focus(){}};
  let inserted = '';
  actor.document = {location:{origin:'https://chatgpt.com'},querySelector:()=>editor,
    execCommand(command,_,text){ assert.equal(command,'insertText'); inserted=text; editor.textContent=text; return true; }};
  const text = '中文 & <材料>\n'.repeat(6000);
  assert.equal(actor.receiveMessage({name:'compose',data:{origin:'https://chatgpt.com',selectors:['#prompt'],text}}).ok,true);
  assert.equal(inserted,text);
  assert.equal(actor.receiveMessage({name:'compose',data:{origin:'https://chatgpt.com',selectors:['#prompt'],text:'replacement'}}).reason,'draft');
  assert.equal(editor.textContent,text);
  editor.textContent='';
  actor.document.execCommand=(command,_,value)=>{
    editor.textContent=value.replace(/\n/g,'');
    editor.innerText=value.replace(/\n\n/g,'\n');
    return true;
  };
  const paragraphs='中文材料\n\nA complete paragraph\n\n</文献材料>';
  assert.equal(actor.receiveMessage({name:'compose',data:{origin:'https://chatgpt.com',selectors:['#prompt'],text:paragraphs}}).ok,true);
  editor.textContent='';
  editor.innerText='';
  actor.document.execCommand=(command,_,value)=>{
    editor.textContent=editor.innerText=value.slice(-40);
    return true;
  };
  const partial=actor.receiveMessage({name:'compose',data:{origin:'https://chatgpt.com',selectors:['#prompt'],text}});
  assert.equal(partial.ok,false);
  assert.equal(partial.reason,'partial');
  actor.document.location.origin='https://example.com';
  assert.equal(actor.receiveMessage({name:'compose',data:{origin:'https://chatgpt.com',selectors:['#prompt'],text:'x'}}).ok,false);
  console.log('PASS: local pairing rejects foreign origins/hosts, invalid or expired tokens and off-site cookies; composer preserves full Unicode material and existing drafts.');
})().catch(e=>{console.error(e);process.exitCode=1;});
