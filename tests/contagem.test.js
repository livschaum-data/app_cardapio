const test = require('node:test');
const assert = require('node:assert/strict');
const nucleo = require('../js/nucleo-cardapio.js');

const GRUPOS = [
    { id: 'simplificado', nome: 'Simplificado' },
    { id: 'adulto', nome: 'Adulto' },
    { id: 'bebe', nome: 'Bebê' },
];

function dadosBase(extras = {}) {
    return {
        alimentos: [
            { id: 'a1', nome: 'Arroz', categoria: 'Carboidrato', tags: ['dia a dia'] },
            { id: 'a2', nome: 'Ovo', categoria: 'Proteína', tags: [] },
        ],
        receitas: [
            {
                id: 'r1',
                nome: 'Bolo de arroz',
                categoria: 'Bolos',
                tags: ['sem glúten'],
                ingredientes: [
                    { alimentoId: 'a1', nome: 'Arroz', quantidade: '2', unidade: 'xíc' },
                    { alimentoId: 'a2', nome: 'Ovo', quantidade: '1', unidade: 'un' },
                ],
            },
            {
                id: 'r2',
                nome: 'Sopa',
                categoria: 'Cremes',
                tags: [],
                ingredientes: ['Arroz'],
            },
        ],
        refeicoes: [
            {
                id: 'm1',
                nome: 'Café da manhã',
                categoria: 'Refeição Principal',
                tags: [],
                itens: [
                    { itemTipo: 'receita', itemId: 'r1' },
                    { itemTipo: 'alimento', itemId: 'a1' },
                ],
            },
        ],
        planejamentos: [],
        planejamentosGrupos: GRUPOS,
        ...extras,
    };
}

function contar(dados, opcoes = {}) {
    return nucleo.contarItensNoPeriodo(dados, {
        dataInicio: '2026-12-07',
        dataFim: '2026-12-07',
        modo: 'direta',
        filtros: {},
        anoReferencia: 2026,
        ...opcoes,
    });
}

function vezes(resultado, itemTipo, itemId) {
    const item = resultado.total.find(candidato =>
        candidato.itemTipo === itemTipo && candidato.itemId === itemId
    );
    return item ? item.vezes : 0;
}

test('valida o periodo da contagem', () => {
    assert.deepEqual(nucleo.normalizarPeriodoContagem('2026-12-07', '2026-12-13'), {
        valido: true,
        erro: '',
        inicio: '2026-12-07',
        fim: '2026-12-13',
    });
    assert.equal(nucleo.normalizarPeriodoContagem('2026-12-14', '2026-12-07').erro, 'invertido');
    assert.equal(nucleo.normalizarPeriodoContagem('', '2026-12-07').erro, 'incompleto');
    assert.equal(nucleo.normalizarPeriodoContagem('2026-02-31', '2026-12-07').erro, 'invalido');

    const dados = dadosBase({
        planejamentos: [
            { id: 'p1', grupo: 'adulto', itemTipo: 'alimento', itemId: 'a1', tipo: 'calendario', data: '2026-12-07' },
        ],
    });
    const resultado = contar(dados, { dataInicio: '2026-12-14', dataFim: '2026-12-07' });
    assert.deepEqual(resultado, { total: [], secoes: [] });
});

test('classifica a origem do planejamento por dia ou por semana', () => {
    assert.equal(nucleo.obterOrigemPlanoContagem({ tipo: 'calendario', data: '2026-12-07' }), 'dia');
    assert.equal(nucleo.obterOrigemPlanoContagem({ tipo: 'semanal', data: '2026-12-07', semana: 50, dia: 'segunda' }), 'dia');
    assert.equal(nucleo.obterOrigemPlanoContagem({ tipo: 'mensal', semana: 50 }), 'semana');
    assert.equal(nucleo.obterOrigemPlanoContagem({ tipo: 'mensal', semana: 50, dia: 'segunda' }), 'dia');

    assert.equal(nucleo.obterRotuloOrigemContagem('dia'), 'Planejamento por dia');
    assert.equal(nucleo.obterRotuloOrigemContagem('semana'), 'Planejamento por semana');
    assert.equal(nucleo.obterRotuloTipoContagem('refeicao'), 'Refeição');
});

test('item geral de um dia especifico do planejamento mensal conta somente naquele dia', () => {
    // Semana 2 de 2026: segunda 05/01, terca 06/01.
    const dados = dadosBase({
        planejamentos: [
            {
                id: 'p1',
                grupo: 'simplificado',
                itemTipo: 'alimento',
                itemId: 'a1',
                refeicao: 'Geral',
                tipo: 'mensal',
                semana: 2,
                dia: 'terca',
                data: '',
            },
        ],
    });

    const naTerca = contar(dados, { dataInicio: '2026-01-06', dataFim: '2026-01-06' });
    assert.equal(vezes(naTerca, 'alimento', 'a1'), 1);
    assert.equal(naTerca.secoes.length, 1);
    assert.equal(naTerca.secoes[0].chave, 'simplificado:dia');
    assert.equal(naTerca.secoes[0].origemNome, 'Planejamento por dia');

    const naQuarta = contar(dados, { dataInicio: '2026-01-07', dataFim: '2026-01-07' });
    assert.equal(vezes(naQuarta, 'alimento', 'a1'), 0);
    assert.equal(naQuarta.secoes.length, 0);

    const naSemana = contar(dados, { dataInicio: '2026-01-05', dataFim: '2026-01-11' });
    assert.equal(vezes(naSemana, 'alimento', 'a1'), 1);
});

test('item semanal do planejamento mensal conta em qualquer dia da semana', () => {
    const dados = dadosBase({
        planejamentos: [
            {
                id: 'p1',
                grupo: 'simplificado',
                itemTipo: 'alimento',
                itemId: 'a1',
                refeicao: 'Almoço',
                tipo: 'mensal',
                semana: 2,
                dia: '',
                data: '',
            },
        ],
    });

    const naQuarta = contar(dados, { dataInicio: '2026-01-07', dataFim: '2026-01-07' });
    assert.equal(vezes(naQuarta, 'alimento', 'a1'), 1);
    assert.equal(naQuarta.secoes.length, 1);
    assert.equal(naQuarta.secoes[0].chave, 'simplificado:semana');
    assert.equal(naQuarta.secoes[0].origemNome, 'Planejamento por semana');

    const foraDaSemana = contar(dados, { dataInicio: '2026-01-12', dataFim: '2026-01-12' });
    assert.equal(vezes(foraDaSemana, 'alimento', 'a1'), 0);
});

test('planejamento mensal na virada do ano encontra a semana do ano seguinte', () => {
    // Semana 1 de 2026 comeca em 29/12/2025 (segunda) e terca e 30/12/2025.
    const semana = {
        id: 'p1',
        grupo: 'simplificado',
        itemTipo: 'alimento',
        itemId: 'a1',
        tipo: 'mensal',
        semana: 1,
        dia: '',
        data: '',
    };
    const dia = { ...semana, id: 'p2', dia: 'terca' };

    const dadosSemana = dadosBase({ planejamentos: [semana] });
    assert.equal(vezes(contar(dadosSemana, {
        dataInicio: '2025-12-29',
        dataFim: '2025-12-31',
        anoReferencia: 2025,
    }), 'alimento', 'a1'), 1);

    const dadosDia = dadosBase({ planejamentos: [dia] });
    assert.equal(vezes(contar(dadosDia, {
        dataInicio: '2025-12-30',
        dataFim: '2025-12-30',
        anoReferencia: 2025,
    }), 'alimento', 'a1'), 1);
    assert.equal(vezes(contar(dadosDia, {
        dataInicio: '2025-12-29',
        dataFim: '2025-12-29',
        anoReferencia: 2025,
    }), 'alimento', 'a1'), 0);
});

test('plano semanal legado sem data usa o ano de referencia', () => {
    const dados = dadosBase({
        planejamentos: [
            {
                id: 'p1',
                grupo: 'adulto',
                itemTipo: 'alimento',
                itemId: 'a2',
                refeicao: 'Jantar',
                tipo: 'semanal',
                semana: 2,
                dia: 'segunda',
            },
        ],
    });

    assert.equal(vezes(contar(dados, {
        dataInicio: '2026-01-05',
        dataFim: '2026-01-05',
        anoReferencia: 2026,
    }), 'alimento', 'a2'), 1);
    assert.equal(vezes(contar(dados, {
        dataInicio: '2027-01-04',
        dataFim: '2027-01-04',
        anoReferencia: 2027,
    }), 'alimento', 'a2'), 1);
});

test('contagem direta conta apenas o item planejado e indireta inclui componentes', () => {
    const dados = dadosBase({
        planejamentos: [
            {
                id: 'p1',
                grupo: 'adulto',
                itemTipo: 'refeicao',
                itemId: 'm1',
                refeicao: 'Café da manhã',
                tipo: 'calendario',
                data: '2026-12-07',
            },
        ],
    });

    const direta = contar(dados, { dataInicio: '2026-12-07', dataFim: '2026-12-07' });
    assert.equal(vezes(direta, 'refeicao', 'm1'), 1);
    assert.equal(vezes(direta, 'receita', 'r1'), 0);
    assert.equal(vezes(direta, 'alimento', 'a1'), 0);

    const indireta = contar(dados, {
        dataInicio: '2026-12-07',
        dataFim: '2026-12-07',
        modo: 'indireta',
    });
    assert.equal(vezes(indireta, 'refeicao', 'm1'), 1);
    assert.equal(vezes(indireta, 'receita', 'r1'), 1);
    assert.equal(vezes(indireta, 'alimento', 'a1'), 2);
    assert.equal(vezes(indireta, 'alimento', 'a2'), 1);
    assert.equal(vezes(indireta, 'receita', 'r2'), 0);

    const secao = indireta.secoes.find(item => item.chave === 'adulto:dia');
    assert.equal(secao.itens.find(item => item.itemId === 'a1').vezes, 2);
});

test('filtros de grupo e origem, notas e referencias removidas sao tratados', () => {
    const dados = dadosBase({
        planejamentos: [
            { id: 'p1', grupo: 'adulto', itemTipo: 'alimento', itemId: 'a1', tipo: 'calendario', data: '2026-12-07' },
            { id: 'p2', grupo: 'bebe', itemTipo: 'alimento', itemId: 'a2', tipo: 'calendario', data: '2026-12-07' },
            { id: 'p3', grupo: 'simplificado', itemTipo: 'alimento', itemId: 'a1', tipo: 'mensal', semana: 50, dia: '', data: '' },
            { id: 'p4', grupo: 'simplificado', itemTipo: 'alimento', itemId: 'a1', tipo: 'mensal', semana: 50, dia: 'segunda', data: '' },
            { id: 'p5', grupo: 'adulto', itemTipo: 'alimento', itemId: 'a999', tipo: 'calendario', data: '2026-12-07' },
            { id: 'p6', grupo: '', itemTipo: 'nota-dia', itemId: '', tipo: 'nota', data: '2026-12-07' },
            { id: 'p7', grupo: '', itemTipo: 'nota-semana', itemId: '', tipo: 'nota-semana', data: '2026-12-07' },
        ],
    });

    // 07/12/2026 e segunda-feira da semana 50.
    const todos = contar(dados, { dataInicio: '2026-12-07', dataFim: '2026-12-07' });
    assert.equal(vezes(todos, 'alimento', 'a1'), 3);
    assert.equal(vezes(todos, 'alimento', 'a2'), 1);
    assert.deepEqual(
        todos.secoes.map(secao => secao.chave),
        ['simplificado:dia', 'simplificado:semana', 'adulto:dia', 'bebe:dia']
    );

    const adulto = contar(dados, {
        dataInicio: '2026-12-07',
        dataFim: '2026-12-07',
        filtros: { grupo: 'adulto' },
    });
    assert.equal(vezes(adulto, 'alimento', 'a1'), 1);
    assert.equal(vezes(adulto, 'alimento', 'a2'), 0);
    assert.deepEqual(adulto.secoes.map(secao => secao.chave), ['adulto:dia']);

    const porSemana = contar(dados, {
        dataInicio: '2026-12-07',
        dataFim: '2026-12-07',
        filtros: { origem: 'semana' },
    });
    assert.equal(vezes(porSemana, 'alimento', 'a1'), 1);
    assert.equal(vezes(porSemana, 'alimento', 'a2'), 0);
    assert.deepEqual(porSemana.secoes.map(secao => secao.chave), ['simplificado:semana']);

    const porDia = contar(dados, {
        dataInicio: '2026-12-07',
        dataFim: '2026-12-07',
        filtros: { origem: 'dia' },
    });
    assert.equal(vezes(porDia, 'alimento', 'a1'), 2);
    assert.equal(vezes(porDia, 'alimento', 'a2'), 1);
    assert.deepEqual(
        porDia.secoes.map(secao => secao.chave),
        ['simplificado:dia', 'adulto:dia', 'bebe:dia']
    );
});

test('itens base normalizam categoria e tags e ignoram itens sem id', () => {
    const base = nucleo.obterItensBaseContagem({
        alimentos: [
            { id: 'x', nome: 'X', categoria: '  Fruta  ', tags: [' a ', ''] },
            { nome: 'Sem id' },
        ],
        receitas: [],
        refeicoes: [],
    });

    assert.equal(base.length, 1);
    assert.equal(base[0].categoria, 'Fruta');
    assert.deepEqual(base[0].tags, ['a']);
});

test('filtros de tipo, categoria e busca funcionam na lista de contagem', () => {
    const itens = [
        { itemTipo: 'alimento', itemId: 'a1', nome: 'Arroz', categoria: 'Carboidrato', tags: ['dia a dia'], vezes: 2 },
        { itemTipo: 'receita', itemId: 'r1', nome: 'Bolo de arroz', categoria: 'Bolos', tags: ['sem glúten'], vezes: 1 },
        { itemTipo: 'refeicao', itemId: 'm1', nome: 'Café da manhã', categoria: 'Refeição Principal', tags: [], vezes: 0 },
        { itemTipo: 'alimento', itemId: 'a2', nome: 'Ovo', categoria: 'Proteína', tags: [], vezes: 2 },
        { itemTipo: 'receita', itemId: 'r2', nome: 'Sopa', categoria: '   ', tags: [], vezes: 1 },
    ];

    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, {}).map(item => item.itemId),
        ['a1', 'r1', 'a2', 'r2']
    );
    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, { tipo: 'receita' }).map(item => item.itemId),
        ['r1', 'r2']
    );
    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, { categoria: '__sem_categoria' }).map(item => item.itemId),
        ['r2']
    );
    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, { busca: 'arroz' }).map(item => item.itemId),
        ['a1', 'r1']
    );
    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, { busca: 'gluten' }).map(item => item.itemId),
        ['r1']
    );
    assert.deepEqual(
        nucleo.filtrarItensContagem(itens, { busca: 'proteina' }).map(item => item.itemId),
        ['a2']
    );
});

test('ordenacao da contagem suporta mais usados, menos usados, nome e categoria', () => {
    const itens = [
        { itemTipo: 'alimento', itemId: 'a1', nome: 'Arroz', categoria: 'Carboidrato', vezes: 2 },
        { itemTipo: 'receita', itemId: 'r1', nome: 'Bolo de arroz', categoria: 'Bolos', vezes: 1 },
        { itemTipo: 'alimento', itemId: 'a2', nome: 'Ovo', categoria: 'Proteína', vezes: 2 },
        { itemTipo: 'receita', itemId: 'r2', nome: 'Sopa', categoria: '', vezes: 1 },
    ];

    assert.deepEqual(nucleo.ordenarItensContagem(itens, 'vezes').map(item => item.itemId), ['a1', 'a2', 'r1', 'r2']);
    assert.deepEqual(nucleo.ordenarItensContagem(itens, 'menos').map(item => item.itemId), ['r1', 'r2', 'a1', 'a2']);
    assert.deepEqual(nucleo.ordenarItensContagem(itens, 'nome').map(item => item.itemId), ['a1', 'r1', 'a2', 'r2']);
    assert.deepEqual(nucleo.ordenarItensContagem(itens, 'categoria').map(item => item.itemId), ['r1', 'a1', 'a2', 'r2']);
});

test('separa os itens da contagem em alimentos, receitas e refeicoes', () => {
    const itens = [
        { itemTipo: 'receita', itemId: 'r1', vezes: 2 },
        { itemTipo: 'alimento', itemId: 'a1', vezes: 1 },
        { itemTipo: 'refeicao', itemId: 'm1', vezes: 3 },
        { itemTipo: 'outro', itemId: 'x1', vezes: 1 },
        null,
    ];

    const porTipo = nucleo.separarItensContagemPorTipo(itens);
    assert.deepEqual(porTipo.alimento.map(item => item.itemId), ['a1']);
    assert.deepEqual(porTipo.receita.map(item => item.itemId), ['r1']);
    assert.deepEqual(porTipo.refeicao.map(item => item.itemId), ['m1']);
    assert.deepEqual(nucleo.separarItensContagemPorTipo(), { alimento: [], receita: [], refeicao: [] });
});

test('agrupa por categoria respeitando a ordem configurada e deixa sem categoria por ultimo', () => {
    const itens = [
        { itemTipo: 'alimento', itemId: 'a1', nome: 'Arroz', categoria: 'Carboidrato', vezes: 2 },
        { itemTipo: 'alimento', itemId: 'a2', nome: 'Ovo', categoria: 'Proteína', vezes: 1 },
        { itemTipo: 'alimento', itemId: 'a3', nome: 'Banana', categoria: 'Fruta', vezes: 3 },
        { itemTipo: 'alimento', itemId: 'a4', nome: 'Sem categoria', categoria: '   ', vezes: 1 },
        { itemTipo: 'alimento', itemId: 'a5', nome: 'Zinco', categoria: 'Zinco', vezes: 4 },
        { itemTipo: 'alimento', itemId: 'a6', nome: 'Especial', categoria: 'Especial', vezes: 1 },
        { itemTipo: 'alimento', itemId: 'a7', nome: 'Arroz integral', categoria: 'Carboidrato', vezes: 5 },
    ];

    const grupos = nucleo.agruparItensContagemPorCategoria(itens, ['Fruta', 'Carboidrato', 'Proteína']);
    assert.deepEqual(
        grupos.map(grupo => grupo.categoria),
        ['Fruta', 'Carboidrato', 'Proteína', 'Especial', 'Zinco', '']
    );

    const carboidrato = grupos.find(grupo => grupo.categoria === 'Carboidrato');
    assert.deepEqual(carboidrato.itens.map(item => item.itemId), ['a1', 'a7']);
    assert.equal(carboidrato.totalItens, 2);
    assert.equal(carboidrato.totalOcorrencias, 7);

    const semCategoria = grupos[grupos.length - 1];
    assert.equal(semCategoria.totalItens, 1);
    assert.equal(semCategoria.totalOcorrencias, 1);
    assert.deepEqual(nucleo.agruparItensContagemPorCategoria([], ['Fruta']), []);
});

test('resume os totais de um painel ignorando itens sem ocorrencias', () => {
    assert.deepEqual(
        nucleo.resumirPainelContagem([{ vezes: 2 }, { vezes: 0 }, { vezes: 3 }]),
        { totalItens: 2, totalOcorrencias: 5 }
    );
    assert.deepEqual(nucleo.resumirPainelContagem([]), { totalItens: 0, totalOcorrencias: 0 });
    assert.deepEqual(nucleo.resumirPainelContagem(), { totalItens: 0, totalOcorrencias: 0 });
});
