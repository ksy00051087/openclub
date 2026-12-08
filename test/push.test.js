// 웹 푸시 암호화: RFC 8291 부록 예시값과 똑같은 결과가 나와야 한다
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {encrypt,makeVapid} from '../server/push.js';

test('RFC 8291 예시와 같은 암호문', ()=>{
  const as=crypto.createECDH('prime256v1');as.setPrivateKey(Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw','base64url'));
  const sub={endpoint:'https://push.example.net/x',keys:{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'}};
  const out=encrypt(sub,'When I grow up, I want to be a watermelon',{salt:Buffer.from('DGv6ra1nlYgDCS1FRnbzlw','base64url'),as});
  assert.equal(out.toString('base64url'),'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('VAPID 키는 P-256 공개키 65바이트', ()=>{const v=makeVapid();assert.equal(Buffer.from(v.pub,'base64url').length,65);assert.equal(Buffer.from(v.priv,'base64url').length,32)});
import {vapidHeader} from '../server/push.js';
test('VAPID 서명이 공개키로 검증된다', ()=>{
  const v=makeVapid(),h=vapidHeader(v,'https://fcm.googleapis.com/fcm/send/abc','mailto:a@b.c');
  const [,jwt,k]=h.match(/^vapid t=([^,]+), k=(.+)$/);assert.equal(k,v.pub);
  const [hd,pl,sg]=jwt.split('.');const P=Buffer.from(v.pub,'base64url');
  const pub=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:P.subarray(1,33).toString('base64url'),y:P.subarray(33).toString('base64url')},format:'jwk'});
  assert.ok(crypto.verify('sha256',Buffer.from(hd+'.'+pl),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(sg,'base64url')));
  assert.equal(JSON.parse(Buffer.from(pl,'base64url')).aud,'https://fcm.googleapis.com');
});
