const express = require('express');
const { z } = require('zod');
const { db } = require('../config/firebase');
const { authMiddleware } = require('../middlewares/auth.middleware');
const { roleMiddleware } = require('../middlewares/role.middleware');
const { limparHtml, textoPuro, MAX_HTML } = require('../services/documento-html.sanitizer');

const router = express.Router();
const colecao = db.collection('documentosEscritorio');
const LIMITE_POR_ESCRITORIO = 300;

const schema = z.object({
  titulo: z.string().trim().min(1).max(120),
  html: z.string().max(MAX_HTML * 2),
  clienteNome: z.string().trim().max(120).optional()
}).strict();

function erro(status, mensagem) { const e = new Error(mensagem); e.status = status; return e; }
function validarId(id) { if (!/^[A-Za-z0-9]{20}$/.test(String(id))) throw erro(404, 'Documento não encontrado.'); }
function pertence(doc, user) { return doc.exists && doc.data().escritorioId === user.escritorioId; }

function resumo(doc) {
  const d = doc.data();
  return {
    id: doc.id,
    titulo: d.titulo,
    clienteNome: d.clienteNome || '',
    trecho: d.trecho || '',
    criadoPor: d.criadoPor,
    criadoEm: d.criadoEm,
    atualizadoEm: d.atualizadoEm
  };
}

function lerCorpo(body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw erro(400, 'Informe um título (até 120 caracteres) e o conteúdo do documento.');
  const html = limparHtml(parsed.data.html);
  if (html.length > MAX_HTML) throw erro(413, 'O documento está grande demais. Divida em duas partes.');
  return {
    titulo: parsed.data.titulo,
    clienteNome: parsed.data.clienteNome || '',
    html,
    trecho: textoPuro(html).slice(0, 160)
  };
}

router.use(authMiddleware, roleMiddleware('ADMIN', 'ADVOGADO'));

router.get('/', async (req, res, next) => {
  try {
    const snap = await colecao.where('escritorioId', '==', req.user.escritorioId).get();
    res.json(snap.docs.map(resumo).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm)).slice(0, LIMITE_POR_ESCRITORIO));
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    validarId(req.params.id);
    const doc = await colecao.doc(req.params.id).get();
    if (!pertence(doc, req.user)) throw erro(404, 'Documento não encontrado.');
    res.set('Cache-Control', 'private, no-store');
    res.json({ ...resumo(doc), html: doc.data().html || '' });
  } catch (e) { next(e); }
});

router.post('/', async (req, res, next) => {
  try {
    const corpo = lerCorpo(req.body);
    const existentes = await colecao.where('escritorioId', '==', req.user.escritorioId).get();
    if (existentes.size >= LIMITE_POR_ESCRITORIO) throw erro(409, `O escritório atingiu o limite de ${LIMITE_POR_ESCRITORIO} documentos. Apague os que não usa mais.`);
    const agora = new Date().toISOString();
    const ref = colecao.doc();
    await ref.set({ ...corpo, escritorioId: req.user.escritorioId, criadoPor: req.user.uid, criadoEm: agora, atualizadoEm: agora });
    res.status(201).json({ ...resumo(await ref.get()), html: corpo.html });
  } catch (e) { next(e); }
});

router.put('/:id', async (req, res, next) => {
  try {
    validarId(req.params.id);
    const ref = colecao.doc(req.params.id);
    const doc = await ref.get();
    if (!pertence(doc, req.user)) throw erro(404, 'Documento não encontrado.');
    const corpo = lerCorpo(req.body);
    await ref.update({ ...corpo, atualizadoEm: new Date().toISOString() });
    res.json({ ...resumo(await ref.get()), html: corpo.html });
  } catch (e) { next(e); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    validarId(req.params.id);
    const ref = colecao.doc(req.params.id);
    const doc = await ref.get();
    if (!pertence(doc, req.user)) throw erro(404, 'Documento não encontrado.');
    if (req.user.role !== 'ADMIN' && doc.data().criadoPor !== req.user.uid) throw erro(403, 'Apenas quem criou o documento ou o administrador pode apagá-lo.');
    await ref.delete();
    res.status(204).end();
  } catch (e) { next(e); }
});

router.use((e, req, res, next) => { if (e.status && e.status < 500) return res.status(e.status).json({ mensagem: e.message }); next(e); });
module.exports = router;
