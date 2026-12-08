import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
export const random=()=>randomBytes(32).toString('hex');
export const hash=s=>createHash('sha256').update(s).digest('hex');
export function passwordHash(password){if(typeof password!=='string'||password.length<12||password.length>128)throw Error('Password must be 12–128 characters');const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function passwordOK(password,encoded){if(typeof password!=='string'||password.length>128||!encoded)return false;const [salt,h]=encoded.split(':');if(!salt||!h)return false;const actual=scryptSync(password,salt,64), expected=Buffer.from(h,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected);}
export function safeEqual(a,b){const x=createHash('sha256').update(String(a??'')).digest(),y=createHash('sha256').update(String(b??'')).digest();return timingSafeEqual(x,y);}
