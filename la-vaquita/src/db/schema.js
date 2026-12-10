import { executeSql, withTransaction } from "./database";

const BASE_COINS = [
  { name: "$10", value: 10, variant: null },
  { name: "$50", value: 50, variant: null },
  { name: "$100 chica", value: 100, variant: "chica" },
  { name: "$100 grande", value: 100, variant: "grande" },
  { name: "$500", value: 500, variant: null },
];

export async function initDatabase() {
  // PRAGMA foreign_keys debe ejecutarse fuera de una transacción en SQLite
  await executeSql(`PRAGMA foreign_keys = ON;`);

  await withTransaction(async (db) => {
    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS coins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        value INTEGER NOT NULL,
        variant TEXT
      );
    `);

    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS deposits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount INTEGER NOT NULL,
        coins_total INTEGER NOT NULL DEFAULT 0,
        coins_count INTEGER NOT NULL DEFAULT 0,
        note TEXT,
        created_at TEXT NOT NULL
      );
    `);

    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        coin_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        subtotal INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        deposit_id INTEGER,
        FOREIGN KEY (coin_id) REFERENCES coins(id),
        FOREIGN KEY (deposit_id) REFERENCES deposits(id)
      );
    `);

    // Migración segura para instalaciones previas sin columna deposit_id en records
    const recordCols = await db.getAllAsync(`PRAGMA table_info(records);`);
    const hasDepositId = recordCols.some((col) => col.name === "deposit_id");
    if (!hasDepositId) {
      await db.runAsync(
        `ALTER TABLE records ADD COLUMN deposit_id INTEGER REFERENCES deposits(id);`
      );
    }

    // Migración segura para instalaciones previas sin restricción UNIQUE en coins.name:
    // 1) Reasigna registros existentes al id mínimo de cada denominación
    await db.runAsync(`
      UPDATE records
      SET coin_id = (
        SELECT MIN(c2.id)
        FROM coins c2
        WHERE c2.name = (SELECT c1.name FROM coins c1 WHERE c1.id = records.coin_id)
      )
      WHERE coin_id NOT IN (SELECT MIN(id) FROM coins GROUP BY name);
    `);

    // 2) Elimina monedas duplicadas conservando una sola fila por nombre
    await db.runAsync(`
      DELETE FROM coins
      WHERE id NOT IN (SELECT MIN(id) FROM coins GROUP BY name);
    `);

    // 3) Garantiza unicidad en instalaciones existentes y nuevas
    await db.runAsync(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_coins_name_unique ON coins(name);
    `);

    // Índices para acelerar totales por moneda, depósitos e historial ordenado por fecha
    await db.runAsync(`
      CREATE INDEX IF NOT EXISTS idx_records_coin_id ON records(coin_id);
    `);
    await db.runAsync(`
      CREATE INDEX IF NOT EXISTS idx_records_created_at ON records(created_at);
    `);
    await db.runAsync(`
      CREATE INDEX IF NOT EXISTS idx_records_deposit_id ON records(deposit_id);
    `);
    await db.runAsync(`
      CREATE INDEX IF NOT EXISTS idx_deposits_created_at ON deposits(created_at);
    `);

    // Inserta monedas base sin duplicarlas en reinicios
    for (const c of BASE_COINS) {
      await db.runAsync(
        `
        INSERT OR IGNORE INTO coins (name, value, variant)
        VALUES (?, ?, ?);
      `,
        [c.name, c.value, c.variant]
      );
    }
  });
}