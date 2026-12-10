import * as SQLite from "expo-sqlite";

let dbPromise = null;

export async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("lavaquita.db").catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function withTransaction(callback) {
  const db = await getDb();
  return await db.withTransactionAsync(async () => {
    await callback(db);
  });
}

// Devuelve:
// - SELECT / WITH => array de filas
// - INSERT/UPDATE/DELETE/DDL => objeto { changes, lastInsertRowId }
export async function executeSql(sql, params = []) {
  const db = await getDb();

  const returnsRows = /^\s*(select|with)\b/i.test(sql);

  if (returnsRows) {
    return await db.getAllAsync(sql, params);
  }

  return await db.runAsync(sql, params);
}