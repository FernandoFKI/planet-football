import { describe, expect, it } from 'vitest';
import { sslFor } from '../src/db/client';

describe('TLS do banco', () => {
  it('liga sozinho no TiDB Cloud, conferindo o certificado com as CAs do Node', () => {
    expect(sslFor('mysql://u:p@gateway01.us-east-1.prod.aws.tidbcloud.com:4000/pf', false)).toEqual(
      { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    );
  });

  it('fica desligado no banco local, a menos que DATABASE_SSL=true', () => {
    expect(sslFor('mysql://root:x@localhost:3306/pf', false)).toBeUndefined();
    expect(sslFor('mysql://root:x@localhost:3306/pf', true)).toBeDefined();
  });

  it('não quebra com URL inválida', () => {
    expect(sslFor('nada', false)).toBeUndefined();
  });
});

describe('banco novo só no comando', () => {
  it('--target new ou DB_TARGET=new escolhem NEW_DATABASE_URL', async () => {
    const { useNewDatabase } = await import('../src/config/env');
    expect(useNewDatabase(['node', 'x', '--target', 'new'], {})).toBe(true);
    expect(useNewDatabase(['node', 'x'], { DB_TARGET: 'new' })).toBe(true);
    expect(useNewDatabase(['node', 'x', '--target', 'old'], {})).toBe(false);
    expect(useNewDatabase(['node', 'x'], {})).toBe(false);
  });
});
