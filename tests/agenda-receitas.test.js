const test = require('node:test');
const assert = require('node:assert/strict');
const nucleo = require('../js/nucleo-cardapio.js');

const AGORA = '2026-12-18T12:00:00.000Z';
const receitas = [
    { id: 'r1', nome: 'Bolo de cenoura' },
    { id: 'r2', nome: 'Sopa de legumes' },
    { id: 'r3', nome: 'Arroz colorido' },
];

test('chave da agenda usa receita, ano e mes', () => {
    assert.equal(nucleo.chaveAgendaReceita({ receitaId: 'r1', ano: 2026, mes: 7 }), 'r1|2026|7');
    assert.equal(nucleo.chaveAgendaReceita({ receitaId: 'r1', ano: 2026, mes: 0 }), 'r1|2026|0');
    assert.equal(nucleo.chaveAgendaReceita({ receitaId: '', ano: 2026, mes: 7 }), '');
    assert.equal(nucleo.chaveAgendaReceita({ receitaId: 'r1', ano: 2026, mes: 13 }), '');
    assert.equal(nucleo.chaveAgendaReceita({ receitaId: 'r1', ano: 2026, mes: -1 }), '');
});

test('a mesma receita pode ser agendada em varios meses do mesmo ano', () => {
    let agenda = [];
    const primeiro = nucleo.definirMesesReceita(agenda, 'r1', 2026, { meses: [7] }, AGORA);
    assert.equal(primeiro.alterado, true);
    assert.equal(primeiro.adicionados.length, 1);
    agenda = primeiro.agendaReceitas;

    const segundo = nucleo.definirMesesReceita(agenda, 'r1', 2026, { meses: [7, 12] }, '2026-12-18T12:05:00.000Z');
    assert.equal(segundo.alterado, true);
    assert.deepEqual(segundo.adicionados.map(item => item.mes), [12]);
    assert.deepEqual(segundo.removidos, []);
    agenda = segundo.agendaReceitas;

    assert.deepEqual(
        agenda.map(item => [item.receitaId, item.ano, item.mes]).sort((a, b) => a[2] - b[2]),
        [['r1', 2026, 7], ['r1', 2026, 12]]
    );

    const repetido = nucleo.definirMesesReceita(agenda, 'r1', 2026, { meses: [12, 7] }, AGORA);
    assert.equal(repetido.alterado, false);
    assert.equal(repetido.agendaReceitas.length, 2);
});

test('meses de anos diferentes nao se misturam', () => {
    let agenda = nucleo.definirMesesReceita([], 'r1', 2026, { meses: [7] }, AGORA).agendaReceitas;
    agenda = nucleo.definirMesesReceita(agenda, 'r1', 2027, { meses: [1] }, AGORA).agendaReceitas;

    assert.deepEqual(nucleo.listarMesesDaReceita(agenda, 'r1', 2026), { todos: false, meses: [7] });
    assert.deepEqual(nucleo.listarMesesDaReceita(agenda, 'r1', 2027), { todos: false, meses: [1] });

    const removido = nucleo.definirMesesReceita(agenda, 'r1', 2026, { meses: [] }, AGORA);
    assert.deepEqual(removido.removidos.map(item => item.mes), [7]);
    assert.deepEqual(removido.agendaReceitas.map(item => [item.ano, item.mes]), [[2027, 1]]);
});

test('marcar todos os meses substitui os meses especificos da receita', () => {
    let agenda = nucleo.definirMesesReceita([], 'r1', 2026, { meses: [2, 6, 10] }, AGORA).agendaReceitas;
    const antes = agenda.length;

    const resultado = nucleo.definirMesesReceita(agenda, 'r1', 2026, { todos: true, meses: [6] }, '2026-12-18T13:00:00.000Z');
    assert.equal(resultado.alterado, true);
    assert.deepEqual(resultado.removidos.map(item => item.mes).sort((a, b) => a - b), [2, 6, 10]);
    assert.deepEqual(resultado.adicionados.map(item => item.mes), [0]);
    agenda = resultado.agendaReceitas;

    assert.equal(agenda.length, 1);
    assert.equal(agenda[0].mes, 0);
    assert.equal(antes, 3);
    assert.deepEqual(nucleo.listarMesesDaReceita(agenda, 'r1', 2026), { todos: true, meses: [] });

    const voltar = nucleo.definirMesesReceita(agenda, 'r1', 2026, { todos: false, meses: [3, 9] }, AGORA);
    assert.deepEqual(voltar.removidos.map(item => item.mes), [0]);
    assert.deepEqual(voltar.adicionados.map(item => item.mes), [3, 9]);
    assert.deepEqual(nucleo.listarMesesDaReceita(voltar.agendaReceitas, 'r1', 2026), { todos: false, meses: [3, 9] });
});

test('mesmo recebendo dados antigos, todos os meses prevalece sobre meses especificos', () => {
    const agenda = [
        { id: 'a1', receitaId: 'r1', ano: 2026, mes: 3, dataAtualizacao: '2026-01-01T00:00:00.000Z' },
        { id: 'a2', receitaId: 'r1', ano: 2026, mes: 7, dataAtualizacao: '2026-01-02T00:00:00.000Z' },
        { id: 'a3', receitaId: 'r1', ano: 2026, mes: 0, dataAtualizacao: '2026-01-03T00:00:00.000Z' },
        { id: 'b1', receitaId: 'r2', ano: 2026, mes: 5, dataAtualizacao: '2026-01-01T00:00:00.000Z' },
    ];

    const normalizada = nucleo.normalizarAgendaReceitas(agenda);
    assert.deepEqual(
        normalizada.map(item => `${item.receitaId}:${item.mes}`).sort(),
        ['r1:0', 'r2:5']
    );
});

test('duplicatas da mesma chave mantem o registro mais recente', () => {
    const normalizada = nucleo.normalizarAgendaReceitas([
        { id: 'antigo', receitaId: 'r1', ano: 2026, mes: 4, dataAtualizacao: '2026-01-01T00:00:00.000Z' },
        { id: 'novo', receitaId: 'r1', ano: 2026, mes: 4, dataAtualizacao: '2026-02-01T00:00:00.000Z' },
    ]);

    assert.equal(normalizada.length, 1);
    assert.equal(normalizada[0].id, 'novo');
});

test('lista por mes separa os meses, todos os meses e ignora orfaos e outro ano', () => {
    const agenda = [
        ...nucleo.definirMesesReceita([], 'r1', 2026, { meses: [7, 12] }, AGORA).agendaReceitas,
        ...nucleo.definirMesesReceita([], 'r3', 2026, { todos: true }, AGORA).agendaReceitas,
        ...nucleo.definirMesesReceita([], 'r2', 2026, { meses: [7] }, AGORA).agendaReceitas,
        ...nucleo.definirMesesReceita([], 'r2', 2027, { meses: [7] }, AGORA).agendaReceitas,
        { id: 'orfa', receitaId: 'nao-existe', ano: 2026, mes: 7, dataAtualizacao: AGORA },
    ];

    const resultado = nucleo.listarAgendaPorMes(agenda, receitas, 2026);

    assert.deepEqual(resultado.meses[7].map(receita => receita.id), ['r1', 'r2']);
    assert.deepEqual(resultado.meses[12].map(receita => receita.id), ['r1']);
    assert.deepEqual(resultado.meses[1], []);
    assert.deepEqual(resultado.todos.map(receita => receita.id), ['r3']);
    assert.deepEqual(Object.keys(resultado.meses).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test('resumo da agenda conta receitas com meses e marcacoes do ano', () => {
    const agenda = [
        ...nucleo.definirMesesReceita([], 'r1', 2026, { meses: [7, 12] }, AGORA).agendaReceitas,
        ...nucleo.definirMesesReceita([], 'r3', 2026, { todos: true }, AGORA).agendaReceitas,
        ...nucleo.definirMesesReceita([], 'r2', 2027, { meses: [1] }, AGORA).agendaReceitas,
        { id: 'orfa', receitaId: 'nao-existe', ano: 2026, mes: 2, dataAtualizacao: AGORA },
    ];

    assert.deepEqual(
        nucleo.resumirAgendaReceitas(agenda, receitas, 2026),
        { receitasComAgenda: 2, totalMarcacoes: 3 }
    );
});

test('definir meses ignora receita ou ano invalidos', () => {
    const resultado = nucleo.definirMesesReceita([], '', 2026, { meses: [1] }, AGORA);
    assert.equal(resultado.alterado, false);
    assert.deepEqual(resultado.agendaReceitas, []);

    const invalido = nucleo.definirMesesReceita([], 'r1', 'ano', { meses: [1] }, AGORA);
    assert.equal(invalido.alterado, false);
});
