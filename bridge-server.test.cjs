const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const writes = [];
let primaryIdentity = null;
let currentBody = '';
const scope = vm.createContext({
  URL, Date, Uint8Array, encodeURIComponent, decodeURIComponent, escape, unescape,
  ChromeUtils: { importESModule(){ return {HttpServer: class {
    constructor(){this.identity={primaryPort:40000,setPrimary(...parts){primaryIdentity=parts;}};}
    registerPathHandler(){} _start(port,host){assert.equal(port,-1);assert.equal(host,'127.0.0.1');}
    stop(callback){callback();}
  }}; } },
  Cc: {'@mozilla.org/binaryinputstream;1': {createInstance(){return {
    setInputStream(){}, available(){return currentBody.length;}, readBytes(){return currentBody;}
  };}}},
  Ci: {nsIBinaryInputStream:{},nsICookie:{SAMESITE_UNSET:0,SAMESITE_NONE:0,SAMESITE_LAX:1,SAMESITE_STRICT:2,SCHEME_HTTPS:2}},
  Services:{cookies:{add(...args){writes.push(args);}}}
});
for (const file of ['bridge-config.js','bridge-policy.js','chrome-bridge.js'])
  vm.runInContext(fs.readFileSync('content/'+file,'utf8'),scope);
const bridge = new scope.AskGPTChromeBridge(()=>{});
assert.equal(bridge.start({crypto:require('node:crypto').webcrypto,setTimeout(){},clearTimeout(){}}), 'http://127.0.0.1:40000/pair');
assert.deepEqual(primaryIdentity,['http','127.0.0.1',40000]);
bridge.port=40000; bridge.token='synthetic-test-only'; bridge.expiresAt=Date.now()+10000;
bridge.timerWin={setTimeout(){},clearTimeout(){}};
const headers={Host:'127.0.0.1:40000',Origin:'chrome-extension://'+scope.AskGPTBridgeConfig.extensionID,
  Authorization:'Bearer synthetic-test-only','Content-Type':'application/json'};
function request(method='POST') {return {method,bodyInputStream:{},
  hasHeader:k=>k in headers,getHeader:k=>headers[k]};}
function response() {return {status:null,body:'',headers:{},setStatusLine(_,code){this.status=code;},
  setHeader(k,v){this.headers[k]=v;},write(text){this.body+=text;}};}
currentBody=JSON.stringify({cookies:[{domain:'.chatgpt.com',path:'/',name:'fake-session',value:'synthetic-not-a-login',
  secure:true,httpOnly:true,hostOnly:false,session:false,expirationDate:Date.now()/1000+1000,sameSite:'lax'}]});
let res=response(); bridge.receive(request('OPTIONS'),res); assert.equal(res.status,200); assert.equal(writes.length,0);
res=response(); bridge.receive(request(),res); assert.equal(res.status,200); assert.equal(writes.length,1);
assert.equal(writes[0][4],true); assert.equal(writes[0][5],true);
assert.equal(bridge.token,null); assert.equal(res.body,'{"ok":true}');
assert.equal(res.body.includes('synthetic-not-a-login'),false);
res=response(); bridge.receive(request(),res); assert.equal(res.status,403); assert.equal(writes.length,1);
bridge.token='synthetic-test-only'; currentBody=currentBody.replace('.chatgpt.com','.other.example');
res=response(); bridge.receive(request(),res); assert.equal(res.status,400); assert.equal(writes.length,1);
console.log('PASS: local receiver imports only validated session data, preserves Secure/HttpOnly, never echoes it and rejects replay.');
