import mysql from 'mysql2/promise';
let pool;
function dbSsl(){const flag=(process.env.DB_SSL||'').toLowerCase();const auto=String(process.env.DB_PORT)==='4000'||(process.env.DB_HOST||'').includes('tidbcloud.com');if(flag==='false'||(!auto&&flag!=='true'))return undefined;return{minVersion:'TLSv1.2',rejectUnauthorized:process.env.DB_SSL_REJECT_UNAUTHORIZED!=='false'};}
export function db(){return pool??=mysql.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'realestate_crm',connectionLimit:10,timezone:'Z',dateStrings:true,supportBigNumbers:true,bigNumberStrings:true,ssl:dbSsl()});}
export async function query(sql,args=[],conn=db()){const [rows]=await conn.execute(sql,args);return rows;}
export async function tx(fn){
  const conn=await db().getConnection();
  try {
    await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await conn.beginTransaction();
    const result=await fn(conn);
    await conn.commit();
    return result;
  } catch(e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
export const json=v=>typeof v==='string'?JSON.parse(v):v;
