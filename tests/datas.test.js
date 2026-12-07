const test = require('node:test');
const assert = require('node:assert/strict');
const nucleo = require('../js/nucleo-cardapio.js');

test('formata uma data local como chave AAAA-MM-DD', () => {
    assert.equal(nucleo.formatarDataChave(new Date(2026, 11, 6)), '2026-12-06');
    assert.equal(nucleo.formatarDataChave(new Date(2026, 0, 5)), '2026-01-05');
});

test('normaliza variacoes de nome dos dias da semana', () => {
    assert.equal(nucleo.normalizarDiaSemana('Segunda'), 'segunda');
    assert.equal(nucleo.normalizarDiaSemana('terça'), 'terca');
    assert.equal(nucleo.normalizarDiaSemana('TER'), 'terca');
    assert.equal(nucleo.normalizarDiaSemana('Sábado'), 'sabado');
    assert.equal(nucleo.normalizarDiaSemana('domingo'), 'domingo');
});

test('calcula a semana e o inicio da semana pela segunda-feira', () => {
    // 1 de janeiro de 2026 e quinta-feira; a semana 1 comeca em 29/12/2025.
    assert.equal(nucleo.obterNumeroSemana(new Date(2026, 0, 1)), 1);
    assert.equal(nucleo.formatarDataChave(nucleo.obterInicioSemana(1, 2026)), '2025-12-29');
    assert.equal(nucleo.obterNumeroSemana(new Date(2026, 0, 5)), 2);
    assert.equal(nucleo.formatarDataChave(nucleo.obterInicioSemana(2, 2026)), '2026-01-05');
});

test('navega pelos dias de uma semana', () => {
    assert.equal(
        nucleo.formatarDataChave(nucleo.obterDataSemanaDia(1, 'segunda', 2026)),
        '2025-12-29'
    );
    assert.equal(
        nucleo.formatarDataChave(nucleo.obterDataSemanaDia(1, 'domingo', 2026)),
        '2026-01-04'
    );
    assert.equal(
        nucleo.formatarDataChave(nucleo.obterDataSemanaDia(49, 'domingo', 2026)),
        '2026-12-06'
    );
});

test('cria data local a partir da chave sem deslocamento de fuso', () => {
    const data = nucleo.criarDataLocal('2026-12-06');
    assert.equal(data.getFullYear(), 2026);
    assert.equal(data.getMonth(), 11);
    assert.equal(data.getDate(), 6);
    assert.equal(nucleo.formatarDataChave(data), '2026-12-06');
});
