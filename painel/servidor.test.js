// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { senhaConfere, criarSessao, lerSessao, lerCookie, validarPost, criarSlug, paraMarkdown, idFotoValido } from './servidor.js';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

test('senha: confere só a certa, e nunca com senha não configurada ou curta', () => {
  const env = { SENHA_MARKETING: 'senha-forte-123', SENHA_PAULA: 'curta' };
  assert.equal(senhaConfere(env, 'marketing', 'senha-forte-123'), true);
  assert.equal(senhaConfere(env, 'marketing', 'senha-forte-12'), false);
  assert.equal(senhaConfere(env, 'paula', 'curta'), false);
  assert.equal(senhaConfere({}, 'paula', ''), false);
  assert.equal(senhaConfere(env, 'admin', 'senha-forte-123'), false);
});

test('sessão: válida, vencida, adulterada e de outro usuário', async () => {
  const s = await criarSessao('marketing', SEGREDO, 1000);
  assert.equal(await lerSessao(s, SEGREDO, 2000), 'marketing');
  assert.equal(await lerSessao(s, SEGREDO, 1000 + 13 * 3600e3), null);
  assert.equal(await lerSessao(s, 'outro-segredo-com-mais-de-32-caracteres', 2000), null);
  assert.equal(await lerSessao(s.replace('marketing', 'paula'), SEGREDO, 2000), null);
  assert.equal(await lerSessao(s + '.x', SEGREDO, 2000), null);
  assert.equal(await lerSessao(null, SEGREDO), null);
});

test('cookie', () => {
  assert.equal(lerCookie('a=1; sessao=abc.def=; b=2', 'sessao'), 'abc.def=');
  assert.equal(lerCookie('', 'sessao'), null);
});

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const foto = (tipo = 'image/jpeg', bytes = 10) => new File([new Uint8Array(bytes)], 'f', { type: tipo });
const ok = { titulo: 'Novo prazo do INSS', texto: 'Texto da publicação com mais de vinte letras.', link: 'https://www.instagram.com/p/AbC_12-x/', foto: foto() };

test('validação do formulário', () => {
  assert.ok(validarPost(form(ok)).dados);
  assert.ok(validarPost(form({ ...ok, link: '' })).dados, 'link é opcional');
  assert.match(validarPost(form({ ...ok, titulo: 'Oi' })).erro, /título/);
  assert.match(validarPost(form({ ...ok, link: 'https://evil.com/p/x' })).erro, /Instagram/);
  assert.match(validarPost(form({ ...ok, link: 'javascript:alert(1)' })).erro, /Instagram/);
  assert.match(validarPost(form({ ...ok, foto: foto('image/svg+xml') })).erro, /JPG/);
  assert.match(validarPost(form({ ...ok, foto: foto('image/png', 2 * 1024 * 1024) })).erro, /1,5 MB/);
  assert.match(validarPost(form({ ...ok, categoria: 'Outra' })).erro, /Categoria/);
});

test('carrossel: várias fotos na ordem, até 10', () => {
  const varias = (n, ultima = foto()) => { const f = form({ ...ok, foto: foto() }); for (let i = 1; i < n; i++) f.append('foto', i === n - 1 ? ultima : foto()); return f; };
  assert.equal(validarPost(varias(3)).dados.fotos.length, 3);
  assert.match(validarPost(varias(11)).erro, /no máximo 10/);
  assert.match(validarPost(varias(3, foto('image/gif'))).erro, /JPG/);
  assert.ok(idFotoValido('0f8b9c2e-1d3a-4b5c-8d7e-6f5a4b3c2d1e') && idFotoValido('0f8b9c2e-1d3a-4b5c-8d7e-6f5a4b3c2d1e_10'));
  assert.ok(!idFotoValido('0f8b9c2e-1d3a-4b5c-8d7e-6f5a4b3c2d1e_1') && !idFotoValido('0f8b9c2e-1d3a-4b5c-8d7e-6f5a4b3c2d1e_11'));
  const md = paraMarkdown({ titulo: 'Carrossel', data: '2026-12-02', texto: 'Texto' }, '/c.jpg', '/a.jpg', ['/a_2.jpg', '/a_3.jpg']);
  assert.match(md, /<div class="galeria slides">\n<img src="\/a_2.jpg" alt="Slide 2[^\n]*\n<img src="\/a_3.jpg" alt="Slide 3[^\n]*\n<\/div>/);
  assert.doesNotMatch(paraMarkdown({ titulo: 'Única', data: '2026-12-02', texto: 'Texto' }, '/c.jpg', '/a.jpg'), /galeria/);
});

test('slug sem acento e sem repetir', () => {
  assert.equal(criarSlug('Revisão da Vida Toda: o que muda?'), 'revisao-da-vida-toda-o-que-muda');
  assert.equal(criarSlug('Limbo', ['limbo', 'limbo-2']), 'limbo-3');
  assert.equal(criarSlug('!!!'), 'noticia');
});

test('markdown: texto escapado, parágrafos e frontmatter', () => {
  const md = paraMarkdown({ titulo: 'Título "com" aspas', data: '2026-11-25', decidida: '2026-11-25T18:46:00.000Z', texto: 'Um <script>x</script>\nlinha\n\nDois', link: ok.link, categoria: 'Trabalhista' }, '/img/painel/a-capa.jpg', '/img/painel/a.jpg');
  assert.match(md, /^titulo: "Título \\"com\\" aspas"$/m);
  assert.match(md, /<p>Um &lt;script&gt;x&lt;\/script&gt;<br>linha<\/p>\n<p>Dois<\/p>/);
  assert.match(md, /categoria: "Trabalhista"/);
  assert.match(md, /^foto: "\/img\/painel\/a.jpg"$/m);
  assert.match(md, /^publicada: "2026-11-25T18:46:00.000Z"$/m);
  assert.match(md, /Ver esta publicação no Instagram/);
  assert.doesNotMatch(md, /<script>/);
});
