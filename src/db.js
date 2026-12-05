import pg from 'pg';
pg.types.setTypeParser(1082,v=>v); // return DATE columns as plain YYYY-MM-DD strings
export const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
export const q=(t,p)=>pool.query(t,p).then(r=>r.rows);
