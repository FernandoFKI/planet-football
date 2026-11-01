import { createSocket, type Socket } from 'node:dgram';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publicDnsServers, publicLookup } from '../src/services/media.service';

/** Servidor DNS mínimo (UDP) que responde todo pedido A com 104.20.39.36. */
let server: Socket;
let port = 0;

beforeAll(async () => {
  server = createSocket('udp4');
  server.on('message', (msg, rinfo) => {
    // cabeçalho (12 bytes) + pergunta até o fim do nome + tipo + classe
    let end = 12;
    while (msg[end] !== 0) end += msg[end] + 1;
    const question = msg.subarray(12, end + 5);
    const header = Buffer.from([msg[0], msg[1], 0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0]);
    const answer = Buffer.from([0xc0, 0x0c, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 104, 20, 39, 36]);
    server.send(Buffer.concat([header, question, answer]), rinfo.port, rinfo.address);
  });
  await new Promise<void>((resolve) => server.bind(0, '127.0.0.1', resolve));
  port = server.address().port;
});

afterAll(() => server.close());

describe('DNS público para a CDN de imagens', () => {
  it('lista padrão, lista própria e desligado', () => {
    expect(publicDnsServers(undefined)).toEqual(['1.1.1.1', '8.8.8.8']);
    expect(publicDnsServers(' 9.9.9.9 , 1.0.0.1 ')).toEqual(['9.9.9.9', '1.0.0.1']);
    expect(publicDnsServers('off')).toEqual([]);
  });

  it('resolve o host perguntando ao servidor indicado (um endereço ou todos)', async () => {
    const lookup = publicLookup([`127.0.0.1:${port}`]);
    const one = await new Promise<string>((resolve, reject) =>
      lookup('media.api-sports.io', {}, (err, address) =>
        err ? reject(err) : resolve(address as string),
      ),
    );
    expect(one).toBe('104.20.39.36');
    const all = await new Promise<unknown>((resolve, reject) =>
      lookup('media.api-sports.io', { all: true }, (err, addresses) =>
        err ? reject(err) : resolve(addresses),
      ),
    );
    expect(all).toEqual([{ address: '104.20.39.36', family: 4 }]);
  });
});
