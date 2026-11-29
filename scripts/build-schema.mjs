import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Empaqueta las migraciones SQL dentro del Worker para que una base D1 recién
 * provisionada (Freebuff Sites) se inicialice sola en el primer arranque.
 */
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const files = ['0001_init.sql', '0002_acerca_platform.sql'];

const entries = files.map((file) => {
  const sql = readFileSync(join(root, 'migrations', file), 'utf8');
  return `export const ${file.startsWith('0001') ? 'INIT_SQL' : 'PLATFORM_SQL'} = ${JSON.stringify(sql)};`;
});

const output = `// Archivo generado por scripts/build-schema.mjs. No editar a mano.\n${entries.join('\n\n')}\n`;
writeFileSync(join(root, 'worker/lib/schema-sql.ts'), output, 'utf8');
console.log(`schema-sql.ts generado (${output.length} bytes)`);
