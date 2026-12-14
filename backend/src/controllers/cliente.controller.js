const clienteService = require('../services/cliente.service');
const conviteService = require('../services/convite.service');

async function listarClientes(req, res, next) {
  try {
    const clientes = await clienteService.listarClientes(req.user);
    res.json(clientes);
  } catch (err) {
    next(err);
  }
}

async function criarCliente(req, res, next) {
  try {
    const cliente = await clienteService.criarCliente(req.body, req.user);
    res.status(201).json(cliente);
  } catch (err) {
    next(err);
  }
}

async function atualizarCliente(req, res, next) {
  try {
    const cliente = await clienteService.atualizarCliente(req.params.id, req.body, req.user);
    res.json(cliente);
  } catch (err) {
    next(err);
  }
}

async function arquivarCliente(req, res, next) {
  try {
    const resultado = await clienteService.arquivarCliente(req.params.id, req.user);
    res.json({
      mensagem: 'Cliente inativado com seguranca.',
      ...resultado
    });
  } catch (err) {
    next(err);
  }
}

async function convidarPortal(req, res, next) {
  try {
    const resultado = await conviteService.convidarClientePortal(req.user, req.params.id);
    res.status(201).json(resultado);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  convidarPortal,
  listarClientes,
  criarCliente,
  atualizarCliente,
  arquivarCliente
};
