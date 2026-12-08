// 웹 푸시 (외부 패키지 없이): VAPID(RFC 8292) 서명 + aes128gcm 암호화(RFC 8291)
// 앱을 닫아 둬도 휴대폰 알림으로 "곧 오픈", "추첨 결과", "교환 제안"을 보낸다.
import crypto from 'node:crypto';

const b64u=b=>Buffer.from(b).toString('base64url');
const unb64u=s=>Buffer.from(s,'base64url');
const hmac=(key,data)=>crypto.createHmac('sha256',key).update(data).digest();

// VAPID 키 한 쌍 만들기 (서버가 처음 뜰 때 한 번, 이후 저장해 둔 값 사용)
export function makeVapid(){const e=crypto.createECDH('prime256v1');e.generateKeys();const d=Buffer.alloc(32),k=e.getPrivateKey();k.copy(d,32-k.length);return {pub:b64u(e.getPublicKey()),priv:b64u(d)}}
function privKey(v){const P=unb64u(v.pub);return crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',x:b64u(P.subarray(1,33)),y:b64u(P.subarray(33,65)),d:v.priv},format:'jwk'})}

export function vapidHeader(v,endpoint,subject){
  const aud=new URL(endpoint).origin,exp=Math.floor(Date.now()/1000)+12*3600;
  const unsigned=b64u(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64u(JSON.stringify({aud,exp,sub:subject}));
  const sig=crypto.sign('sha256',Buffer.from(unsigned),{key:privKey(v),dsaEncoding:'ieee-p1363'});
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.pub}`;
}

// RFC 8291: 구독자의 p256dh/auth 키로 내용 암호화
export function encrypt(sub,payload,{salt=crypto.randomBytes(16),as=null}={}){
  const uaPub=unb64u(sub.keys.p256dh),auth=unb64u(sub.keys.auth);
  const e=as||crypto.createECDH('prime256v1');if(!as)e.generateKeys();
  const asPub=e.getPublicKey(),secret=e.computeSecret(uaPub);
  const prkKey=hmac(auth,secret);
  const ikm=hmac(prkKey,Buffer.concat([Buffer.from('WebPush: info\0'),uaPub,asPub,Buffer.from([1])]));
  const prk=hmac(salt,ikm);
  const cek=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'),Buffer.from([1])])).subarray(0,16);
  const nonce=hmac(prk,Buffer.concat([Buffer.from('Content-Encoding: nonce\0'),Buffer.from([1])])).subarray(0,12);
  const c=crypto.createCipheriv('aes-128-gcm',cek,nonce);
  const body=Buffer.concat([c.update(Buffer.concat([Buffer.from(payload),Buffer.from([2])])),c.final(),c.getAuthTag()]);
  const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
  return Buffer.concat([salt,rs,Buffer.from([asPub.length]),asPub,body]);
}

// 보내기. 결과: 'ok' | 'gone'(구독 만료 → 지울 것) | 'err'
export async function sendPush(v,sub,data,subject='mailto:openrun-club@example.com'){
  try{
    const r=await fetch(sub.endpoint,{method:'POST',headers:{'content-type':'application/octet-stream','content-encoding':'aes128gcm',ttl:'600',urgency:'high',
      authorization:vapidHeader(v,sub.endpoint,subject)},body:encrypt(sub,JSON.stringify(data)),signal:AbortSignal.timeout(8000)});
    if(r.status===404||r.status===410)return 'gone';
    return r.ok?'ok':'err';
  }catch(e){return 'err'}
}
