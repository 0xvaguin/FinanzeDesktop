import initSqlJs from 'sql.js';
/** SQLite real (sql.js/WASM) em memoria, com o mesmo contrato SqlDriver do app. */
export async function createTestDriver() {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    let failIn = null;
    const maybeFail = () => {
        if (failIn === null)
            return;
        if (failIn === 0) {
            failIn = null;
            throw new Error('falha injetada');
        }
        failIn--;
    };
    const q = {
        exec: async (sql) => {
            db.exec(sql);
        },
        run: async (sql, params = []) => {
            maybeFail();
            db.run(sql, params);
            return { changes: db.getRowsModified() };
        },
        all: async (sql, params = []) => {
            const stmt = db.prepare(sql);
            stmt.bind(params);
            const rows = [];
            while (stmt.step())
                rows.push(stmt.getAsObject());
            stmt.free();
            return rows;
        },
    };
    return {
        ...q,
        transaction: async (fn) => {
            db.exec('BEGIN');
            try {
                const result = await fn(q);
                db.exec('COMMIT');
                return result;
            }
            catch (e) {
                db.exec('ROLLBACK');
                throw e;
            }
        },
        failRunIn: (n) => {
            failIn = n;
        },
    };
}
