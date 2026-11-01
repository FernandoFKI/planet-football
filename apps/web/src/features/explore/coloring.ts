/**
 * Coloração de mapa: vizinhos nunca têm a mesma cor (como num globo político).
 * Gulosa, começando pelos mais conectados; com 6 cores sempre dá conta de mapas reais.
 */
export function colorGraph(neighbors: number[][], colors: number): number[] {
  const order = neighbors.map((n, i) => [i, n.length] as const).sort((a, b) => b[1] - a[1]);
  const result = new Array<number>(neighbors.length).fill(-1);
  for (const [i] of order) {
    const used = new Set(neighbors[i].map((j) => result[j]));
    // começa numa cor "pseudoaleatória" estável para não ficar tudo da mesma cor nas ilhas
    const start = (i * 7) % colors;
    let c = start;
    for (let k = 0; k < colors; k++) {
      c = (start + k) % colors;
      if (!used.has(c)) break;
    }
    result[i] = c;
  }
  return result;
}
