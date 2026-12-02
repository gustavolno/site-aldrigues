// Pública: as notícias aprovadas, lidas pelo build do site (scripts/baixar-painel.mjs). Só o que já está no site.
import { json } from '../../painel/servidor.js';
import { listarPosts } from '../../painel/banco.js';

export async function onRequestGet({ env }) {
  const aprovadas = await listarPosts(env.BANCO, 'aprovada');
  // quantos slides cada uma tem (só lê os ids, pelo índice; os bytes ficam no banco)
  const contagem = (await env.BANCO.prepare('SELECT substr(id, 1, 36) AS post, COUNT(*) AS n FROM fotos GROUP BY 1').all()).results;
  const fotos = Object.fromEntries(contagem.map((c) => [c.post, c.n]));
  return json(aprovadas.map(({ id, slug, titulo, texto, link, categoria, data, decidida, tipoFoto }) =>
    ({ id, slug, titulo, texto, link, categoria, data, decidida, tipoFoto, fotos: fotos[id] ?? 1 })));
}
