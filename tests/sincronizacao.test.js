const test = require('node:test');
const assert = require('node:assert/strict');
const nucleo = require('../js/nucleo-cardapio.js');

const agora = Date.now();
const diasAtras = dias => new Date(agora - (dias * 86400000)).toISOString();

function dadosBase(extras = {}) {
    return {
        alimentos: [],
        receitas: [],
        refeicoes: [],
        planejamentos: [],
        agendaReceitas: [],
        historico: [],
        tiposRefeicao: [],
        tiposUso: [],
        categorias: [],
        categoriasRefeicoes: [],
        categoriasAlimentos: [],
        coresTiposCategorias: {},
        tags: [],
        atualizadoEm: null,
        configuracoesAtualizadasEm: null,
        syncMeta: { deletados: {} },
        ...extras,
    };
}

test('a versao mais recente de um item vence a mesclagem', () => {
    const locais = dadosBase({
        alimentos: [{ id: 'a1', nome: 'Arroz', dataAtualizacao: diasAtras(3) }],
    });
    const remotos = dadosBase({
        alimentos: [{ id: 'a1', nome: 'Arroz integral', dataAtualizacao: diasAtras(1) }],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.equal(mesclado.alimentos.length, 1);
    assert.equal(mesclado.alimentos[0].nome, 'Arroz integral');
});

test('alteracoes locais mais recentes nao sao sobrescritas pela nuvem', () => {
    const locais = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo de cenoura', dataAtualizacao: diasAtras(1) }],
    });
    const remotos = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo antigo', dataAtualizacao: diasAtras(3) }],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.equal(mesclado.receitas[0].nome, 'Bolo de cenoura');
});

test('exclusoes registradas removem itens mesmo quando a nuvem ainda os possui', () => {
    const locais = dadosBase({
        syncMeta: {
            deletados: {
                alimentos: { a1: diasAtras(0) },
            },
        },
    });
    const remotos = dadosBase({
        alimentos: [{ id: 'a1', nome: 'Arroz', dataAtualizacao: diasAtras(2) }],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.deepEqual(mesclado.alimentos, []);
});

test('listas de texto sao unidas e respeitam exclusoes', () => {
    const locais = dadosBase({
        categorias: ['Doce'],
        syncMeta: {
            deletados: {
                categorias: { doce: diasAtras(0) },
            },
        },
    });
    const remotos = dadosBase({
        categorias: ['Doce', 'Salgado'],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.deepEqual(mesclado.categorias, ['Salgado']);
});

test('configuracoes mais recentes definem a ordem das listas', () => {
    const locais = dadosBase({
        categorias: ['B'],
        configuracoesAtualizadasEm: diasAtras(1),
    });
    const remotos = dadosBase({
        categorias: ['A', 'B'],
        configuracoesAtualizadasEm: diasAtras(3),
    });

    assert.deepEqual(nucleo.mesclarDadosCardapio(locais, remotos).categorias, ['B', 'A']);

    locais.configuracoesAtualizadasEm = diasAtras(3);
    remotos.configuracoesAtualizadasEm = diasAtras(1);
    assert.deepEqual(nucleo.mesclarDadosCardapio(locais, remotos).categorias, ['A', 'B']);
});

test('ordem das tags segue as configuracoes mais recentes', () => {
    const locais = dadosBase({
        tags: ['bebê', 'dia a dia'],
        configuracoesAtualizadasEm: diasAtras(1),
    });
    const remotos = dadosBase({
        tags: ['dia a dia', 'bebê'],
        configuracoesAtualizadasEm: diasAtras(3),
    });

    assert.deepEqual(nucleo.mesclarDadosCardapio(locais, remotos).tags, ['bebê', 'dia a dia']);

    locais.configuracoesAtualizadasEm = diasAtras(3);
    remotos.configuracoesAtualizadasEm = diasAtras(1);
    assert.deepEqual(nucleo.mesclarDadosCardapio(locais, remotos).tags, ['dia a dia', 'bebê']);
});

test('exclusao de categoria e tag limpa os vinculos das receitas', () => {
    const locais = dadosBase({
        receitas: [{
            id: 'r1',
            nome: 'Bolo',
            categoria: 'Doce',
            tags: ['vegano', 'sem lactose'],
            dataAtualizacao: diasAtras(2),
        }],
        syncMeta: {
            deletados: {
                categorias: { doce: diasAtras(0) },
                tags: { vegano: diasAtras(0) },
            },
        },
    });
    const remotos = dadosBase();

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.equal(mesclado.receitas[0].categoria, '');
    assert.deepEqual(mesclado.receitas[0].tags, ['sem lactose']);
});

test('cores personalizadas de tags sao mescladas entre aparelhos', () => {
    const locais = dadosBase({
        coresTiposCategorias: { tags: { vegano: '#112233' } },
    });
    const remotos = dadosBase({
        coresTiposCategorias: { tags: { 'sem lactose': '#445566' } },
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.equal(mesclado.coresTiposCategorias.tags.vegano, '#112233');
    assert.equal(mesclado.coresTiposCategorias.tags['sem lactose'], '#445566');
});

test('mescla os registros de exclusao dos dois lados', () => {
    const local = { deletados: { receitas: { r1: diasAtras(2) } } };
    const remoto = { deletados: { receitas: { r2: diasAtras(1) } } };

    const meta = nucleo.mesclarSyncMeta(local, remoto);
    assert.ok(meta.deletados.receitas.r1);
    assert.ok(meta.deletados.receitas.r2);
});

test('a data global mais recente e mantida na mesclagem', () => {
    const locais = dadosBase({ atualizadoEm: diasAtras(3) });
    const remotos = dadosBase({ atualizadoEm: diasAtras(1) });

    assert.equal(
        nucleo.mesclarDadosCardapio(locais, remotos).atualizadoEm,
        remotos.atualizadoEm
    );
});

test('agenda de receitas mantem meses diferentes da mesma receita entre aparelhos', () => {
    const locais = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 7, dataAtualizacao: diasAtras(3) }],
    });
    const remotos = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 12, dataAtualizacao: diasAtras(2) }],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.deepEqual(
        mesclado.agendaReceitas.map(item => item.mes).sort((a, b) => a - b),
        [7, 12]
    );
});

test('exclusao de um mes da agenda nao remove os outros meses', () => {
    const locais = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 12, dataAtualizacao: diasAtras(4) }],
        syncMeta: {
            deletados: {
                agendaReceitas: { 'r1|2026|7': diasAtras(0) },
            },
        },
    });
    const remotos = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [
            { receitaId: 'r1', ano: 2026, mes: 7, dataAtualizacao: diasAtras(4) },
            { receitaId: 'r1', ano: 2026, mes: 12, dataAtualizacao: diasAtras(1) },
        ],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.deepEqual(mesclado.agendaReceitas.map(item => item.mes), [12]);
});

test('todos os meses vence meses especificos antigos na mesclagem', () => {
    const locais = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 0, dataAtualizacao: diasAtras(1) }],
    });
    const remotos = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [
            { receitaId: 'r1', ano: 2026, mes: 3, dataAtualizacao: diasAtras(3) },
            { receitaId: 'r1', ano: 2026, mes: 8, dataAtualizacao: diasAtras(3) },
        ],
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.equal(mesclado.agendaReceitas.length, 1);
    assert.equal(mesclado.agendaReceitas[0].mes, 0);
});

test('agenda de receita removida nao sobrevive a mesclagem', () => {
    const locais = dadosBase({
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 7, dataAtualizacao: diasAtras(1) }],
    });
    const remotos = dadosBase({
        receitas: [{ id: 'r1', nome: 'Bolo', dataAtualizacao: diasAtras(5) }],
        agendaReceitas: [{ receitaId: 'r1', ano: 2026, mes: 7, dataAtualizacao: diasAtras(1) }],
        syncMeta: {
            deletados: {
                receitas: { r1: diasAtras(0) },
            },
        },
    });

    const mesclado = nucleo.mesclarDadosCardapio(locais, remotos);
    assert.deepEqual(mesclado.receitas, []);
    assert.deepEqual(mesclado.agendaReceitas, []);
});
