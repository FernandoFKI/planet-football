/**
 * Diagnóstico dos escudos: tenta baixar um escudo e um logo de cada host da CDN
 * e mostra o que voltou. Não usa banco nem chave da API.
 *
 *   npm run media:check -w @pf/api
 */
import { fetchFromHost, MEDIA_HOSTS } from '../src/services/media.service';

const samples = [
  { kind: 'teams' as const, id: '133', label: 'escudo do Vasco' },
  { kind: 'leagues' as const, id: '71', label: 'logo do Brasileirão' },
];

async function main() {
  console.log('\nTestando a CDN de imagens da API-Football…\n');
  let anyOk = false;
  for (const s of samples) {
    console.log(`${s.label} (${s.kind}/${s.id}):`);
    for (const host of MEDIA_HOSTS) {
      const { attempt } = await fetchFromHost(host, s.kind, s.id);
      anyOk ||= attempt.ok;
      const detail = attempt.ok
        ? `ok, ${attempt.bytes} bytes, ${attempt.contentType}${attempt.dns ? ` (pelo DNS ${attempt.dns}: o DNS da sua rede bloqueia este endereço)` : ''}`
        : attempt.error
          ? `falhou: ${attempt.error}${attempt.status ? ` (HTTP ${attempt.status})` : ''}`
          : `HTTP ${attempt.status}, ${attempt.contentType ?? 'sem content-type'}`;
      console.log(
        `  ${attempt.ok ? '✔' : '✘'} ${new URL(attempt.url).host.padEnd(24)} ${detail} (${attempt.ms} ms)`,
      );
    }
    console.log('');
  }
  console.log(
    anyOk
      ? 'Pelo menos um host respondeu: os escudos devem aparecer. Rode "npm run media:prefetch -w @pf/api" para baixar todos.'
      : [
          'Nenhum host respondeu. Causas comuns:',
          '  • rede/antivírus/proxy bloqueando *.api-sports.io. Abra https://media.api-sports.io/football/teams/133.png no navegador:',
          '    se abrir lá e falhar aqui, é proxy (o Node não usa o proxy do sistema). Defina HTTPS_PROXY e rode com',
          '    NODE_USE_ENV_PROXY=1 (Node 22.21+ ou 24+). O site também tenta carregar o escudo direto pelo navegador;',
          '  • sem internet no servidor;',
          '  • a CDN mudou de endereço (abra uma issue com a saída acima).',
          'Enquanto isso, o site mostra a sigla do clube nas cores dele no lugar do escudo.',
        ].join('\n'),
  );
}

main();
