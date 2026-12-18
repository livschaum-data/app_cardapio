const test = require('node:test');
const assert = require('node:assert/strict');
const nucleo = require('../js/nucleo-cardapio.js');

function criarArmazenamento() {
    const valores = new Map();
    return {
        getItem: chave => valores.has(chave) ? valores.get(chave) : null,
        setItem: (chave, valor) => valores.set(chave, String(valor)),
        removeItem: chave => valores.delete(chave),
        valores,
    };
}

const padroes = {
    tiposRefeicao: ['Café da Manhã', 'Almoço'],
    tiposUso: ['Almoço'],
    categorias: ['Proteínas'],
    categoriasRefeicoes: ['Refeição Principal'],
    categoriasAlimentos: ['Fruta'],
    coresTiposCategorias: { categorias: { proteinas: '#e23d4f' } },
    tags: ['dia a dia'],
    syncMeta: { deletados: {} },
};

function dadosExemplo() {
    return {
        alimentos: [{ id: 'a1', nome: 'Arroz', categoria: 'Carboidrato' }],
        receitas: [{ id: 'r1', nome: 'Bolo', categoria: 'Doce', tags: ['vegano'] }],
        refeicoes: [{ id: 'm1', nome: 'Almoço completo' }],
        planejamentos: [{ id: 'p1', refeicao: 'Almoço', data: '2026-12-06' }],
        agendaReceitas: [{ id: 'agenda_r1_2026_7', receitaId: 'r1', ano: 2026, mes: 7 }],
        historico: [{ id: 'h1', nome: 'Bolo', data: '2026-12-05' }],
        tiposRefeicao: ['Almoço', 'Jantar'],
        tiposUso: ['Almoço'],
        categorias: ['Doce'],
        categoriasRefeicoes: ['Sobremesa'],
        categoriasAlimentos: ['Carboidrato'],
        coresTiposCategorias: { categorias: { doce: '#ff2b75' } },
        configuracoesAtualizadasEm: '2026-12-05T10:00:00.000Z',
        tags: ['vegano'],
        atualizadoEm: '2026-12-06T09:00:00.000Z',
        syncMeta: { deletados: { tags: { antiga: '2026-12-01T00:00:00.000Z' } } },
    };
}

test('salvar e carregar preserva os dados do cardapio', () => {
    const armazenamento = criarArmazenamento();
    const dados = dadosExemplo();

    nucleo.salvarDadosLocais(armazenamento, dados);
    const carregados = nucleo.carregarDadosLocais(armazenamento, padroes);

    assert.deepEqual(carregados.alimentos, dados.alimentos);
    assert.deepEqual(carregados.receitas, dados.receitas);
    assert.deepEqual(carregados.refeicoes, dados.refeicoes);
    assert.deepEqual(carregados.planejamentos, dados.planejamentos);
    assert.deepEqual(carregados.agendaReceitas, dados.agendaReceitas);
    assert.deepEqual(carregados.historico, dados.historico);
    assert.deepEqual(carregados.tiposRefeicao, dados.tiposRefeicao);
    assert.deepEqual(carregados.categorias, dados.categorias);
    assert.deepEqual(carregados.tags, dados.tags);
    assert.equal(carregados.atualizadoEm, dados.atualizadoEm);
    assert.equal(carregados.configuracoesAtualizadasEm, dados.configuracoesAtualizadasEm);
    assert.ok(carregados.syncMeta.deletados.tags.antiga);
});

test('o carregamento usa os padroes quando o armazenamento esta vazio', () => {
    const carregados = nucleo.carregarDadosLocais(criarArmazenamento(), padroes);

    assert.deepEqual(carregados.alimentos, []);
    assert.deepEqual(carregados.receitas, []);
    assert.deepEqual(carregados.agendaReceitas, []);
    assert.deepEqual(carregados.tiposRefeicao, padroes.tiposRefeicao);
    assert.deepEqual(carregados.categorias, padroes.categorias);
    assert.deepEqual(carregados.tags, padroes.tags);
    assert.equal(carregados.atualizadoEm, null);
    assert.equal(carregados.configuracoesAtualizadasEm, null);
});

test('JSON invalido nao derruba o carregamento', () => {
    const armazenamento = criarArmazenamento();
    armazenamento.setItem('cardapio_alimentos', '{invalido');

    const carregados = nucleo.carregarDadosLocais(armazenamento, padroes);
    assert.deepEqual(carregados.alimentos, []);
    assert.deepEqual(carregados.categorias, padroes.categorias);
});

test('salvar grava todas as chaves esperadas', () => {
    const armazenamento = criarArmazenamento();
    nucleo.salvarDadosLocais(armazenamento, dadosExemplo());

    Object.values(nucleo.CHAVES_ARMAZENAMENTO).forEach(chave => {
        if (chave === 'cardapio_atualizado_em') return;
        assert.ok(armazenamento.getItem(chave) !== null, `chave ausente: ${chave}`);
    });
});

test('salvar sem data de atualizacao nao cria chave vazia de atualizacao', () => {
    const armazenamento = criarArmazenamento();
    const dados = dadosExemplo();
    delete dados.atualizadoEm;

    nucleo.salvarDadosLocais(armazenamento, dados);
    assert.equal(armazenamento.getItem('cardapio_atualizado_em'), null);
});

test('cores sao normalizadas ao carregar', () => {
    const armazenamento = criarArmazenamento();
    armazenamento.setItem('cardapio_cores_tipos_categorias', JSON.stringify({
        categorias: { 'Proteínas': 'E23D4F' },
        tags: { 'Sem Glúten': '3A86FF' },
    }));

    const carregados = nucleo.carregarDadosLocais(armazenamento, padroes);
    assert.equal(carregados.coresTiposCategorias.categorias.proteinas, '#e23d4f');
    assert.equal(carregados.coresTiposCategorias.tags['sem gluten'], '#3a86ff');
});
