/* ==================== NUCLEO DO CARDAPIO ====================
   Funcoes puras compartilhadas pelo app e pelos testes:
   datas, normalizacao de textos, armazenamento local e mesclagem
   de dados entre aparelhos. Este arquivo nao acessa o DOM. */

(function (raiz, fabrica) {
    'use strict';

    const api = fabrica();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (raiz) raiz.NucleoCardapio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const COLECOES_SYNC = [
        'alimentos',
        'receitas',
        'refeicoes',
        'planejamentos',
        'agendaReceitas',
        'historico',
        'tiposRefeicao',
        'tiposUso',
        'categorias',
        'categoriasRefeicoes',
        'categoriasAlimentos',
        'tags',
    ];

    const GRUPOS_PLANEJAMENTO = ['simplificado', 'adulto', 'bebe'];

    const TIPO_PLANEJAMENTO_NOTA_DIA = 'nota-dia';
    const TIPO_PLANEJAMENTO_NOTA_SEMANA = 'nota-semana';

    const DIAS_SEMANA = [
        { chave: 'segunda', nome: 'Segunda', abrev: 'Seg' },
        { chave: 'terca', nome: 'Terca', abrev: 'Ter', aliases: ['terça'] },
        { chave: 'quarta', nome: 'Quarta', abrev: 'Qua' },
        { chave: 'quinta', nome: 'Quinta', abrev: 'Qui' },
        { chave: 'sexta', nome: 'Sexta', abrev: 'Sex' },
        { chave: 'sabado', nome: 'Sabado', abrev: 'Sab', aliases: ['sábado'] },
        { chave: 'domingo', nome: 'Domingo', abrev: 'Dom' },
    ];

    /* ---------- Texto e normalizacao ---------- */

    function normalizarNomeAlimento(nome) {
        return String(nome || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function escaparHtml(valor) {
        return String(valor || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizarCorHex(cor) {
        const valor = String(cor || '').trim();
        if (/^#[0-9a-f]{6}$/i.test(valor)) return valor.toLowerCase();
        if (/^[0-9a-f]{6}$/i.test(valor)) return `#${valor.toLowerCase()}`;
        return '';
    }

    function normalizarCoresTiposCategorias(valor, fallback = null) {
        const colecoes = ['tiposRefeicao', 'tiposUso', 'categorias', 'categoriasRefeicoes', 'categoriasAlimentos', 'tags'];
        const resultado = {};

        colecoes.forEach(colecao => {
            resultado[colecao] = {};
            const origem = valor?.[colecao] || fallback?.[colecao] || {};
            Object.keys(origem).forEach(chave => {
                const cor = normalizarCorHex(origem[chave]);
                if (chave && cor) {
                    resultado[colecao][normalizarNomeAlimento(chave)] = cor;
                }
            });
        });

        return resultado;
    }

    function normalizarListaTextoConfiguravel(lista, valoresRelacionados = []) {
        const mapa = new Map();

        [...(Array.isArray(lista) ? lista : []), ...(Array.isArray(valoresRelacionados) ? valoresRelacionados : [])]
            .map(item => String(item || '').trim())
            .filter(Boolean)
            .forEach(item => {
                const chave = normalizarNomeAlimento(item);
                if (!mapa.has(chave)) mapa.set(chave, item);
            });

        return Array.from(mapa.values());
    }

    /* ---------- Datas e semana ---------- */

    function formatarDataChave(data) {
        const ano = data.getFullYear();
        const mes = String(data.getMonth() + 1).padStart(2, '0');
        const dia = String(data.getDate()).padStart(2, '0');
        return `${ano}-${mes}-${dia}`;
    }

    function criarDataLocal(dataStr) {
        return new Date(`${dataStr}T00:00:00`);
    }

    function obterIndiceSemanaSegunda(data) {
        return (data.getDay() + 6) % 7;
    }

    function obterNumeroSemana(data) {
        const inicioAno = new Date(data.getFullYear(), 0, 1);
        const inicioPrimeiraSemana = new Date(inicioAno);
        inicioPrimeiraSemana.setDate(inicioAno.getDate() - obterIndiceSemanaSegunda(inicioAno));
        const diferencaDias = (Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) -
            Date.UTC(inicioPrimeiraSemana.getFullYear(), inicioPrimeiraSemana.getMonth(), inicioPrimeiraSemana.getDate())) / 86400000;
        return Math.floor(diferencaDias / 7) + 1;
    }

    function obterInicioSemana(numeroSemana, ano) {
        const primeiroDiaAno = new Date(ano, 0, 1);
        const inicio = new Date(primeiroDiaAno);
        inicio.setDate(primeiroDiaAno.getDate() - obterIndiceSemanaSegunda(primeiroDiaAno) + ((Number(numeroSemana) - 1) * 7));
        return inicio;
    }

    function normalizarDiaSemana(dia) {
        const valor = String(dia || '').toLowerCase();
        if (valor.startsWith('ter')) return 'terca';
        if (valor.startsWith('sab') || valor.includes('bado')) return 'sabado';
        const item = DIAS_SEMANA.find(d => d.chave === valor || d.aliases?.includes(valor));
        return item?.chave || valor;
    }

    function obterDataSemanaDia(semana, dia, ano) {
        const inicio = obterInicioSemana(semana, ano);
        const indiceDia = DIAS_SEMANA.findIndex(d => d.chave === normalizarDiaSemana(dia));
        const data = new Date(inicio);
        data.setDate(inicio.getDate() + Math.max(indiceDia, 0));
        return data;
    }

    function normalizarGrupoPlanejamento(grupo) {
        const id = String(grupo || '').trim().toLowerCase();
        return GRUPOS_PLANEJAMENTO.includes(id) ? id : 'adulto';
    }

    /* ---------- Timestamps e sincronizacao ---------- */

    function obterTimestamp(valor) {
        const data = valor ? new Date(valor) : null;
        return data && !Number.isNaN(data.getTime()) ? data.getTime() : 0;
    }

    function normalizarTimestamp(valor) {
        const timestamp = obterTimestamp(valor);
        return timestamp ? new Date(timestamp).toISOString() : null;
    }

    function obterTimestampItem(item) {
        return Math.max(
            obterTimestamp(item?.dataAtualizacao),
            obterTimestamp(item?.atualizadoEm),
            obterTimestamp(item?.dataCriacao),
            obterTimestamp(item?.dataUltimo)
        );
    }

    function obterTipoItemPlano(plano) {
        return plano?.itemTipo || 'receita';
    }

    function planejamentoEhNotaDia(plano) {
        return obterTipoItemPlano(plano) === TIPO_PLANEJAMENTO_NOTA_DIA;
    }

    function planejamentoEhNotaSemana(plano) {
        return obterTipoItemPlano(plano) === TIPO_PLANEJAMENTO_NOTA_SEMANA;
    }

    function normalizarSyncMeta(meta) {
        const deletados = {};
        COLECOES_SYNC.forEach(colecao => {
            deletados[colecao] = {};
            const origem = meta?.deletados?.[colecao] || {};
            Object.keys(origem).forEach(chave => {
                const timestamp = obterTimestamp(origem[chave]);
                if (chave && timestamp) {
                    deletados[colecao][chave] = new Date(timestamp).toISOString();
                }
            });
        });

        return {
            deletados,
            coresTiposCategorias: normalizarCoresTiposCategorias(meta?.coresTiposCategorias),
            configuracoesAtualizadasEm: normalizarTimestamp(meta?.configuracoesAtualizadasEm),
        };
    }

    function limparSyncMetaAntigo(meta, agora = Date.now()) {
        const normalizado = normalizarSyncMeta(meta);
        const limite = agora - (1000 * 60 * 60 * 24 * 180);

        COLECOES_SYNC.forEach(colecao => {
            Object.keys(normalizado.deletados[colecao]).forEach(chave => {
                if (obterTimestamp(normalizado.deletados[colecao][chave]) < limite) {
                    delete normalizado.deletados[colecao][chave];
                }
            });
        });

        return normalizado;
    }

    function mesclarSyncMeta(metaLocal, metaRemota) {
        const local = normalizarSyncMeta(metaLocal);
        const remoto = normalizarSyncMeta(metaRemota);
        const resultado = normalizarSyncMeta();

        COLECOES_SYNC.forEach(colecao => {
            const chaves = new Set([
                ...Object.keys(local.deletados[colecao] || {}),
                ...Object.keys(remoto.deletados[colecao] || {}),
            ]);

            chaves.forEach(chave => {
                const dataLocal = local.deletados[colecao]?.[chave];
                const dataRemota = remoto.deletados[colecao]?.[chave];
                resultado.deletados[colecao][chave] =
                    obterTimestamp(dataLocal) >= obterTimestamp(dataRemota) ? dataLocal : dataRemota;
            });
        });

        return limparSyncMetaAntigo(resultado);
    }

    function itemFoiExcluido(colecao, chave, item, meta) {
        const excluidoEm = normalizarSyncMeta(meta).deletados[colecao]?.[chave];
        if (!excluidoEm) return false;
        return obterTimestamp(excluidoEm) >= obterTimestampItem(item);
    }

    function escolherItemMesclado(local, remoto) {
        if (!local) return remoto;
        if (!remoto) return local;

        const timestampLocal = obterTimestampItem(local);
        const timestampRemoto = obterTimestampItem(remoto);

        if (timestampRemoto > timestampLocal) {
            return { ...local, ...remoto };
        }

        return { ...remoto, ...local };
    }

    function mesclarListaPorChave(listaLocal, listaRemota, obterChave, colecao, meta) {
        const mapa = new Map();

        [...(Array.isArray(listaRemota) ? listaRemota : []), ...(Array.isArray(listaLocal) ? listaLocal : [])]
            .filter(Boolean)
            .forEach(item => {
                const chave = obterChave(item);
                if (!chave) return;
                mapa.set(chave, escolherItemMesclado(mapa.get(chave), item));
            });

        return Array.from(mapa.entries())
            .filter(([chave, item]) => !itemFoiExcluido(colecao, chave, item, meta))
            .map(([, item]) => item);
    }

    function mesclarListaTexto(listaLocal, listaRemota, colecao, meta, preferirLocal = true) {
        const mapa = new Map();
        const deletados = normalizarSyncMeta(meta).deletados[colecao] || {};
        const listas = preferirLocal
            ? [listaLocal, listaRemota]
            : [listaRemota, listaLocal];

        listas.flatMap(lista => Array.isArray(lista) ? lista : [])
            .map(item => String(item || '').trim())
            .filter(Boolean)
            .forEach(item => {
                const chave = normalizarNomeAlimento(item);
                if (deletados[chave]) return;
                if (!mapa.has(chave)) mapa.set(chave, item);
            });

        return Array.from(mapa.values());
    }

    function obterTimestampConfiguracoesDados(dados) {
        return obterTimestamp(
            dados?.configuracoesAtualizadasEm ||
            dados?.syncMeta?.configuracoesAtualizadasEm ||
            dados?.atualizadoEm
        );
    }

    function mesclarCoresTiposCategorias(local, remoto, localMaisRecente = false) {
        const base = normalizarCoresTiposCategorias(localMaisRecente ? remoto : local);
        const preferencial = normalizarCoresTiposCategorias(localMaisRecente ? local : remoto);
        const resultado = normalizarCoresTiposCategorias(base);

        Object.keys(preferencial).forEach(colecao => {
            resultado[colecao] = {
                ...(resultado[colecao] || {}),
                ...preferencial[colecao],
            };
        });

        return resultado;
    }

    function chaveAlimento(alimento) {
        return alimento?.id || `nome:${normalizarNomeAlimento(alimento?.nome)}`;
    }

    function chaveReceita(receita) {
        return receita?.id || `nome:${normalizarNomeAlimento(receita?.nome)}`;
    }

    function chaveRefeicao(refeicao) {
        return refeicao?.id || `nome:${normalizarNomeAlimento(refeicao?.nome)}`;
    }

    function chavePlanejamento(plano) {
        if (planejamentoEhNotaDia(plano)) {
            return ['nota-dia', plano?.data || ''].join('|');
        }

        if (planejamentoEhNotaSemana(plano)) {
            return ['nota-semana', plano?.data || ''].join('|');
        }

        return plano?.id || [
            normalizarGrupoPlanejamento(plano?.grupo),
            plano?.data || '',
            plano?.semana || '',
            plano?.dia || '',
            plano?.refeicao || '',
            plano?.itemTipo || (plano?.receitaId ? 'receita' : ''),
            plano?.itemId || plano?.receitaId || '',
        ].join('|');
    }

    function chaveHistorico(item) {
        return item?.id || [
            item?.itemTipo || (item?.receitaId ? 'receita' : ''),
            item?.itemId || item?.receitaId || '',
        ].join('|');
    }

    /* ---------- Agenda de receitas (meses do ano) ---------- */

    function obterAnoAgenda(ano) {
        const numero = Number(ano);
        return Number.isInteger(numero) && numero >= 1900 && numero <= 3000 ? numero : null;
    }

    function obterMesAgenda(mes) {
        const numero = Number(mes);
        return Number.isInteger(numero) && numero >= 0 && numero <= 12 ? numero : null;
    }

    function chaveAgendaReceita(item) {
        const receitaId = String(item?.receitaId || '').trim();
        const ano = obterAnoAgenda(item?.ano);
        const mes = obterMesAgenda(item?.mes);
        if (!receitaId || ano === null || mes === null) return '';
        return `${receitaId}|${ano}|${mes}`;
    }

    function normalizarAgendaReceita(item) {
        if (!item || typeof item !== 'object') return null;

        const receitaId = String(item.receitaId || '').trim();
        const ano = obterAnoAgenda(item.ano);
        const mes = obterMesAgenda(item.mes);
        if (!receitaId || ano === null || mes === null) return null;

        return {
            ...item,
            id: String(item.id || `agenda_${receitaId}_${ano}_${mes === 0 ? 'todos' : mes}`),
            receitaId,
            ano,
            mes,
        };
    }

    function normalizarAgendaReceitas(lista) {
        const porChave = new Map();

        (Array.isArray(lista) ? lista : []).forEach(item => {
            const normalizado = normalizarAgendaReceita(item);
            if (!normalizado) return;

            const chave = chaveAgendaReceita(normalizado);
            const existente = porChave.get(chave);
            if (!existente || obterTimestampItem(normalizado) > obterTimestampItem(existente)) {
                porChave.set(chave, normalizado);
            }
        });

        // "Todos os meses" (mes 0) substitui os meses específicos da mesma receita/ano.
        const anuais = new Set();
        porChave.forEach(item => {
            if (item.mes === 0) anuais.add(`${item.receitaId}|${item.ano}`);
        });

        return Array.from(porChave.values()).filter(item =>
            item.mes === 0 || !anuais.has(`${item.receitaId}|${item.ano}`)
        );
    }

    function definirMesesReceita(agendaReceitas, receitaId, ano, opcoes = {}, agora = new Date().toISOString()) {
        const idReceita = String(receitaId || '').trim();
        const anoNumero = obterAnoAgenda(ano);
        const base = normalizarAgendaReceitas(agendaReceitas);

        if (!idReceita || anoNumero === null) {
            return { agendaReceitas: base, adicionados: [], removidos: [], alterado: false };
        }

        const todos = Boolean(opcoes?.todos);
        const mesesDesejados = todos ? [0] : Array.from(new Set(
            (Array.isArray(opcoes?.meses) ? opcoes.meses : [])
                .map(obterMesAgenda)
                .filter(mes => mes !== null && mes >= 1 && mes <= 12)
        )).sort((a, b) => a - b);

        const pertence = item => item.receitaId === idReceita && item.ano === anoNumero;
        const atuais = base.filter(pertence);
        const atuaisPorChave = new Map(atuais.map(item => [chaveAgendaReceita(item), item]));
        const chavesDesejadas = new Set(
            mesesDesejados.map(mes => `${idReceita}|${anoNumero}|${mes}`)
        );

        const removidos = atuais.filter(item => !chavesDesejadas.has(chaveAgendaReceita(item)));
        const adicionados = mesesDesejados
            .filter(mes => !atuaisPorChave.has(`${idReceita}|${anoNumero}|${mes}`))
            .map(mes => ({
                id: `agenda_${idReceita}_${anoNumero}_${mes === 0 ? 'todos' : mes}`,
                receitaId: idReceita,
                ano: anoNumero,
                mes,
                dataCriacao: agora,
                dataAtualizacao: agora,
            }));

        if (!removidos.length && !adicionados.length) {
            return { agendaReceitas: base, adicionados: [], removidos: [], alterado: false };
        }

        const agendaAtualizada = base
            .filter(item => !pertence(item))
            .concat(
                atuais.filter(item => chavesDesejadas.has(chaveAgendaReceita(item))),
                adicionados
            );

        return {
            agendaReceitas: agendaAtualizada,
            adicionados,
            removidos,
            alterado: true,
        };
    }

    function listarAgendaPorMes(agendaReceitas, receitas, ano) {
        const anoNumero = obterAnoAgenda(ano);
        const meses = {};
        for (let mes = 1; mes <= 12; mes += 1) meses[mes] = [];
        const todos = [];

        if (anoNumero === null) return { ano: anoNumero, meses, todos };

        const receitasPorId = new Map(
            (Array.isArray(receitas) ? receitas : [])
                .filter(receita => receita && String(receita.id || '').trim())
                .map(receita => [String(receita.id), receita])
        );

        const ordenar = (a, b) =>
            String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }) ||
            String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');

        normalizarAgendaReceitas(agendaReceitas).forEach(item => {
            if (item.ano !== anoNumero) return;

            const receita = receitasPorId.get(item.receitaId);
            if (!receita) return;

            if (item.mes === 0) todos.push(receita);
            else meses[item.mes].push(receita);
        });

        Object.keys(meses).forEach(mes => meses[mes].sort(ordenar));
        todos.sort(ordenar);

        return { ano: anoNumero, meses, todos };
    }

    function listarMesesDaReceita(agendaReceitas, receitaId, ano) {
        const idReceita = String(receitaId || '').trim();
        const anoNumero = obterAnoAgenda(ano);
        const resultado = { todos: false, meses: [] };

        if (!idReceita || anoNumero === null) return resultado;

        normalizarAgendaReceitas(agendaReceitas).forEach(item => {
            if (item.receitaId !== idReceita || item.ano !== anoNumero) return;
            if (item.mes === 0) resultado.todos = true;
            else resultado.meses.push(item.mes);
        });

        if (resultado.todos) resultado.meses = [];
        resultado.meses.sort((a, b) => a - b);
        return resultado;
    }

    function resumirAgendaReceitas(agendaReceitas, receitas, ano) {
        const anoNumero = obterAnoAgenda(ano);
        const idsValidos = new Set(
            (Array.isArray(receitas) ? receitas : [])
                .filter(receita => receita && String(receita.id || '').trim())
                .map(receita => String(receita.id))
        );
        const receitasComAgenda = new Set();
        let totalMarcacoes = 0;

        if (anoNumero !== null) {
            normalizarAgendaReceitas(agendaReceitas).forEach(item => {
                if (item.ano !== anoNumero || !idsValidos.has(item.receitaId)) return;
                receitasComAgenda.add(item.receitaId);
                totalMarcacoes += 1;
            });
        }

        return {
            receitasComAgenda: receitasComAgenda.size,
            totalMarcacoes,
        };
    }

    function aplicarExclusoesRelacionadas(dados) {
        const meta = normalizarSyncMeta(dados.syncMeta);
        const categoriaExcluida = nome => Boolean(meta.deletados.categorias[normalizarNomeAlimento(nome)]);
        const categoriaRefeicaoExcluida = nome => Boolean(meta.deletados.categoriasRefeicoes[normalizarNomeAlimento(nome)]);
        const categoriaAlimentoExcluida = nome => Boolean(meta.deletados.categoriasAlimentos[normalizarNomeAlimento(nome)]);
        const tagExcluida = nome => Boolean(meta.deletados.tags[normalizarNomeAlimento(nome)]);

        dados.receitas = (dados.receitas || []).map(receita => ({
            ...receita,
            categoria: receita.categoria && categoriaExcluida(receita.categoria) ? '' : receita.categoria,
            tags: Array.isArray(receita.tags) ? receita.tags.filter(tag => !tagExcluida(tag)) : receita.tags,
        }));
        dados.refeicoes = (dados.refeicoes || []).map(refeicao => ({
            ...refeicao,
            categoria: refeicao.categoria && categoriaRefeicaoExcluida(refeicao.categoria) ? '' : refeicao.categoria,
            tags: Array.isArray(refeicao.tags) ? refeicao.tags.filter(tag => !tagExcluida(tag)) : refeicao.tags,
        }));
        dados.alimentos = (dados.alimentos || []).map(alimento => ({
            ...alimento,
            categoria: alimento.categoria && categoriaAlimentoExcluida(alimento.categoria) ? '' : alimento.categoria,
            tags: Array.isArray(alimento.tags) ? alimento.tags.filter(tag => !tagExcluida(tag)) : alimento.tags,
        }));

        return dados;
    }

    function mesclarDadosCardapio(dadosLocais, dadosRemotos) {
        const local = dadosLocais || {};
        const remoto = dadosRemotos || {};
        const atualizadoLocal = obterTimestamp(local.atualizadoEm);
        const atualizadoRemoto = obterTimestamp(remoto.atualizadoEm);
        const configuracoesLocal = obterTimestampConfiguracoesDados(local);
        const configuracoesRemotas = obterTimestampConfiguracoesDados(remoto);
        const preferirConfiguracoesLocais = configuracoesLocal >= configuracoesRemotas;
        const localSemHistorico = !atualizadoLocal && atualizadoRemoto;
        const syncMeta = mesclarSyncMeta(local.syncMeta, remoto.syncMeta);
        const receitas = mesclarListaPorChave(local.receitas, remoto.receitas, chaveReceita, 'receitas', syncMeta);
        const idsReceitas = new Set(
            receitas
                .filter(receita => receita && String(receita.id || '').trim())
                .map(receita => String(receita.id))
        );
        const agendaReceitas = normalizarAgendaReceitas(
            mesclarListaPorChave(local.agendaReceitas, remoto.agendaReceitas, chaveAgendaReceita, 'agendaReceitas', syncMeta)
        ).filter(item => idsReceitas.has(item.receitaId));
        const dados = {
            alimentos: mesclarListaPorChave(local.alimentos, remoto.alimentos, chaveAlimento, 'alimentos', syncMeta),
            receitas,
            refeicoes: mesclarListaPorChave(local.refeicoes, remoto.refeicoes, chaveRefeicao, 'refeicoes', syncMeta),
            planejamentos: mesclarListaPorChave(local.planejamentos, remoto.planejamentos, chavePlanejamento, 'planejamentos', syncMeta),
            agendaReceitas,
            historico: mesclarListaPorChave(local.historico, remoto.historico, chaveHistorico, 'historico', syncMeta),
            tiposRefeicao: mesclarListaTexto(localSemHistorico ? [] : local.tiposRefeicao, remoto.tiposRefeicao, 'tiposRefeicao', syncMeta, preferirConfiguracoesLocais),
            tiposUso: mesclarListaTexto(localSemHistorico ? [] : local.tiposUso, remoto.tiposUso, 'tiposUso', syncMeta, preferirConfiguracoesLocais),
            categorias: mesclarListaTexto(localSemHistorico ? [] : local.categorias, remoto.categorias, 'categorias', syncMeta, preferirConfiguracoesLocais),
            categoriasRefeicoes: mesclarListaTexto(localSemHistorico ? [] : local.categoriasRefeicoes, remoto.categoriasRefeicoes, 'categoriasRefeicoes', syncMeta, preferirConfiguracoesLocais),
            categoriasAlimentos: mesclarListaTexto(localSemHistorico ? [] : local.categoriasAlimentos, remoto.categoriasAlimentos, 'categoriasAlimentos', syncMeta, preferirConfiguracoesLocais),
            coresTiposCategorias: mesclarCoresTiposCategorias(
                local.coresTiposCategorias || local.syncMeta?.coresTiposCategorias,
                remoto.coresTiposCategorias || remoto.syncMeta?.coresTiposCategorias,
                preferirConfiguracoesLocais
            ),
            tags: mesclarListaTexto(localSemHistorico ? [] : local.tags, remoto.tags, 'tags', syncMeta, preferirConfiguracoesLocais),
            atualizadoEm: atualizadoLocal > atualizadoRemoto ? local.atualizadoEm : remoto.atualizadoEm,
            configuracoesAtualizadasEm: configuracoesLocal > configuracoesRemotas
                ? (local.configuracoesAtualizadasEm || local.syncMeta?.configuracoesAtualizadasEm)
                : (remoto.configuracoesAtualizadasEm || remoto.syncMeta?.configuracoesAtualizadasEm),
            syncMeta,
        };

        return aplicarExclusoesRelacionadas(dados);
    }

    /* ---------- Contagem de itens (relatorios) ---------- */

    const PESOS_TIPO_CONTAGEM = { alimento: 1, receita: 2, refeicao: 3 };

    function criarChaveContagem(itemTipo, itemId) {
        return `${itemTipo}:${String(itemId ?? '')}`;
    }

    function dataContagemValida(valor) {
        const texto = String(valor || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
        const data = criarDataLocal(texto);
        return !Number.isNaN(data.getTime()) && formatarDataChave(data) === texto;
    }

    function normalizarPeriodoContagem(dataInicio, dataFim) {
        const inicio = String(dataInicio || '').trim();
        const fim = String(dataFim || '').trim();

        if (!inicio || !fim) {
            return { valido: false, erro: 'incompleto', inicio, fim };
        }

        if (!dataContagemValida(inicio) || !dataContagemValida(fim)) {
            return { valido: false, erro: 'invalido', inicio, fim };
        }

        if (inicio > fim) {
            return { valido: false, erro: 'invertido', inicio, fim };
        }

        return { valido: true, erro: '', inicio, fim };
    }

    function obterOrigemPlanoContagem(plano) {
        // Apenas itens da visao mensal sem dia representam a semana inteira.
        // Itens mensais com dia (ex.: "Geral" de um dia) pertencem a um dia especifico.
        const dia = String(plano?.dia || '').trim();
        return plano?.tipo === 'mensal' && !dia ? 'semana' : 'dia';
    }

    function obterGrupoPlanoContagem(plano) {
        // O planejamento mensal (tipos de uso) pertence sempre ao grupo Simplificado.
        // Dados antigos podem ter ficado com grupo Adulto/Bebe antes dessa unificacao.
        if (plano?.tipo === 'mensal') return 'simplificado';
        return normalizarGrupoPlanejamento(plano?.grupo);
    }

    function obterRotuloOrigemContagem(origem) {
        return origem === 'semana' ? 'Planejamento por semana' : 'Planejamento por dia';
    }

    function obterRotuloTipoContagem(itemTipo) {
        if (itemTipo === 'alimento') return 'Alimento';
        if (itemTipo === 'refeicao') return 'Refeição';
        return 'Receita';
    }

    function planoDentroPeriodoContagem(plano, dataInicio, dataFim, anoReferencia) {
        const periodo = normalizarPeriodoContagem(dataInicio, dataFim);
        if (!periodo.valido) return false;

        const inicio = criarDataLocal(periodo.inicio);
        const fim = criarDataLocal(periodo.fim);
        const anoInicio = inicio.getFullYear();
        const anoFim = fim.getFullYear();
        const semana = Number(plano?.semana);
        const dia = String(plano?.dia || '').trim();

        if (plano?.tipo === 'mensal') {
            if (!semana) return false;

            // Planejamentos mensais sao templates por numero de semana sem ano fixo.
            // Verifica o ano anterior e o seguinte para cobrir semanas na virada do ano.
            for (let ano = anoInicio - 1; ano <= anoFim + 1; ano++) {
                if (dia) {
                    const dataDia = formatarDataChave(obterDataSemanaDia(semana, dia, ano));
                    if (dataDia >= periodo.inicio && dataDia <= periodo.fim) return true;
                    continue;
                }

                const inicioSemana = obterInicioSemana(semana, ano);
                const fimSemana = new Date(inicioSemana);
                fimSemana.setDate(inicioSemana.getDate() + 6);
                if (inicioSemana <= fim && fimSemana >= inicio) return true;
            }

            return false;
        }

        if (plano?.data) {
            return plano.data >= periodo.inicio && plano.data <= periodo.fim;
        }

        if (!semana || !dia) return false;

        const anoBase = Number.isInteger(Number(anoReferencia)) && Number(anoReferencia) > 0
            ? Number(anoReferencia)
            : anoInicio;
        const dataPlano = formatarDataChave(obterDataSemanaDia(semana, dia, anoBase));
        return dataPlano >= periodo.inicio && dataPlano <= periodo.fim;
    }

    function obterTagsItemContagem(item) {
        return (Array.isArray(item?.tags) ? item.tags : [])
            .map(tag => String(tag || '').trim())
            .filter(Boolean);
    }

    function obterItensBaseContagem(dados = {}) {
        const listar = (colecao, itemTipo) => (Array.isArray(colecao) ? colecao : [])
            .filter(item => item && item.id !== undefined && item.id !== null && String(item.id) !== '')
            .map(item => ({
                itemTipo,
                itemId: String(item.id),
                nome: String(item.nome || ''),
                categoria: String(item.categoria || '').trim(),
                tags: obterTagsItemContagem(item),
            }));

        return [
            ...listar(dados.alimentos, 'alimento'),
            ...listar(dados.receitas, 'receita'),
            ...listar(dados.refeicoes, 'refeicao'),
        ];
    }

    function normalizarBuscaContagem(valor) {
        return String(valor ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    function planoPassaFiltrosTipoContagem(plano, tipoRefeicao, tipoUso) {
        const filtroTipoRefeicao = String(tipoRefeicao || '').trim();
        const filtroTipoUso = String(tipoUso || '').trim();
        if (!filtroTipoRefeicao && !filtroTipoUso) return true;

        const refeicao = String(plano?.refeicao || '').trim();
        const ehMensal = plano?.tipo === 'mensal';
        return ehMensal
            ? Boolean(filtroTipoUso) && refeicao === filtroTipoUso
            : Boolean(filtroTipoRefeicao) && refeicao === filtroTipoRefeicao;
    }

    function contarItensNoPeriodo(dados = {}, opcoes = {}) {
        const periodo = normalizarPeriodoContagem(opcoes.dataInicio, opcoes.dataFim);
        if (!periodo.valido) return { total: [] };

        const modo = opcoes.modo === 'indireta' ? 'indireta' : 'direta';
        const filtros = opcoes.filtros || {};
        const filtroGrupo = filtros.grupo ? normalizarGrupoPlanejamento(filtros.grupo) : '';
        const origemInformada = String(filtros.origem || '').trim();
        const filtroOrigem = origemInformada === 'dias'
            ? 'dia'
            : origemInformada === 'semanas'
                ? 'semana'
                : origemInformada;
        const filtroTipoRefeicao = String(filtros.tipoRefeicao || '').trim();
        const filtroTipoUso = String(filtros.tipoUso || '').trim();

        const alimentos = (Array.isArray(dados.alimentos) ? dados.alimentos : []).filter(Boolean);
        const receitas = (Array.isArray(dados.receitas) ? dados.receitas : []).filter(Boolean);
        const refeicoes = (Array.isArray(dados.refeicoes) ? dados.refeicoes : []).filter(Boolean);
        const planejamentos = (Array.isArray(dados.planejamentos) ? dados.planejamentos : []).filter(Boolean);
        const itensBase = obterItensBaseContagem({ alimentos, receitas, refeicoes });
        const itensBasePorChave = new Map(itensBase.map(item => [criarChaveContagem(item.itemTipo, item.itemId), item]));
        const receitasPorId = new Map(receitas.map(receita => [String(receita.id), receita]));
        const refeicoesPorId = new Map(refeicoes.map(refeicao => [String(refeicao.id), refeicao]));
        const alimentosPorNome = new Map(alimentos.map(alimento => [normalizarNomeAlimento(alimento.nome), alimento]));
        const contagem = new Map();

        const somar = (itemTipo, itemId) => {
            if (!itemTipo || itemId === undefined || itemId === null || String(itemId) === '') return;
            const chave = criarChaveContagem(itemTipo, String(itemId));
            if (!itensBasePorChave.has(chave)) return;
            contagem.set(chave, (contagem.get(chave) || 0) + 1);
        };

        const somarAlimentosReceita = (receita, somarSub) => {
            if (!receita || !Array.isArray(receita.ingredientes)) return;

            receita.ingredientes.forEach(ingrediente => {
                if (typeof ingrediente === 'string') {
                    const alimento = alimentosPorNome.get(normalizarNomeAlimento(ingrediente));
                    if (alimento) somarSub('alimento', alimento.id);
                    return;
                }

                if (!ingrediente || typeof ingrediente !== 'object') return;

                if (ingrediente.alimentoId !== undefined && ingrediente.alimentoId !== null && String(ingrediente.alimentoId) !== '') {
                    somarSub('alimento', ingrediente.alimentoId);
                    return;
                }

                if (ingrediente.nome) {
                    const alimento = alimentosPorNome.get(normalizarNomeAlimento(ingrediente.nome));
                    if (alimento) somarSub('alimento', alimento.id);
                }
            });
        };

        const somarAlimentosRefeicao = (refeicao, somarSub) => {
            if (!refeicao || !Array.isArray(refeicao.itens)) return;

            refeicao.itens.forEach(item => {
                if (!item || typeof item !== 'object') return;

                const itemTipo = item.itemTipo || (item.receitaId ? 'receita' : item.alimentoId ? 'alimento' : 'receita');
                const itemId = item.itemId || (itemTipo === 'alimento' ? item.alimentoId : item.receitaId);

                if (itemTipo === 'alimento') {
                    somarSub('alimento', itemId);
                    return;
                }

                somarSub('receita', itemId);
                somarAlimentosReceita(receitasPorId.get(String(itemId)), somarSub);
            });
        };

        planejamentos.forEach(plano => {
            if (planejamentoEhNotaDia(plano) || planejamentoEhNotaSemana(plano)) return;

            const grupo = obterGrupoPlanoContagem(plano);
            const origem = obterOrigemPlanoContagem(plano);

            if (filtroGrupo && grupo !== normalizarGrupoPlanejamento(filtroGrupo)) return;
            if (filtroOrigem && origem !== filtroOrigem) return;
            if (!planoPassaFiltrosTipoContagem(plano, filtroTipoRefeicao, filtroTipoUso)) return;
            if (!planoDentroPeriodoContagem(plano, periodo.inicio, periodo.fim, opcoes.anoReferencia)) return;

            const tipoItem = obterTipoItemPlano(plano);
            const itemId = plano.itemId || plano.receitaId;
            if (!tipoItem || itemId === undefined || itemId === null || String(itemId) === '') return;

            somar(tipoItem, itemId);
            if (modo !== 'indireta') return;

            if (tipoItem === 'receita') {
                somarAlimentosReceita(receitasPorId.get(String(itemId)), somar);
                return;
            }

            if (tipoItem === 'refeicao') {
                somarAlimentosRefeicao(refeicoesPorId.get(String(itemId)), somar);
            }
        });

        return {
            total: itensBase.map(item => ({
                ...item,
                vezes: contagem.get(criarChaveContagem(item.itemTipo, item.itemId)) || 0,
            })),
        };
    }

    function filtrarItensContagem(itens, filtros = {}) {
        const tipo = String(filtros.tipo || '').trim();
        const categoria = String(filtros.categoria || '').trim();
        const categoriaTipo = String(filtros.categoriaTipo || '').trim();
        const termo = normalizarBuscaContagem(filtros.busca);

        return (Array.isArray(itens) ? itens : []).filter(item => {
            if (!item || !(item.vezes > 0)) return false;
            if (tipo && item.itemTipo !== tipo) return false;
            if (categoriaTipo && item.itemTipo !== categoriaTipo) return false;

            const categoriaItem = String(item.categoria || '').trim();
            if (categoria === '__sem_categoria') {
                if (categoriaItem) return false;
            } else if (categoria && categoriaItem !== categoria) {
                return false;
            }

            if (!termo) return true;

            const conteudo = [
                item.nome,
                item.categoria,
                obterRotuloTipoContagem(item.itemTipo),
                ...(Array.isArray(item.tags) ? item.tags : []),
            ].map(normalizarBuscaContagem).join(' ');

            return conteudo.includes(termo);
        });
    }

    function ordenarItensContagem(itens, ordem = 'vezes', ordemCategorias = []) {
        const lista = Array.isArray(itens) ? [...itens] : [];
        const porNome = (a, b) =>
            String(a?.nome || '').localeCompare(String(b?.nome || ''), 'pt-BR', { sensitivity: 'base' }) ||
            String(a?.itemId || '').localeCompare(String(b?.itemId || ''), 'pt-BR');
        const porPeso = (a, b) =>
            (PESOS_TIPO_CONTAGEM[a?.itemTipo] || 9) - (PESOS_TIPO_CONTAGEM[b?.itemTipo] || 9);

        if (ordem === 'nome') return lista.sort(porNome);

        if (ordem === 'categoria') {
            const ordemMapa = new Map();
            (Array.isArray(ordemCategorias) ? ordemCategorias : []).forEach((categoria, indice) => {
                const nome = String(categoria || '').trim();
                if (nome && !ordemMapa.has(nome)) ordemMapa.set(nome, indice);
            });

            return lista.sort((a, b) => {
                const categoriaA = String(a?.categoria || '').trim();
                const categoriaB = String(b?.categoria || '').trim();
                if (!categoriaA !== !categoriaB) return categoriaA ? -1 : 1;
                if (!categoriaA && !categoriaB) return porNome(a, b);
                const ordemA = ordemMapa.has(categoriaA) ? ordemMapa.get(categoriaA) : Number.MAX_SAFE_INTEGER;
                const ordemB = ordemMapa.has(categoriaB) ? ordemMapa.get(categoriaB) : Number.MAX_SAFE_INTEGER;
                if (ordemA !== ordemB) return ordemA - ordemB;
                return categoriaA.localeCompare(categoriaB, 'pt-BR', { sensitivity: 'base' }) || porNome(a, b);
            });
        }

        if (ordem === 'menos') {
            return lista.sort((a, b) => (a?.vezes || 0) - (b?.vezes || 0) || porPeso(a, b) || porNome(a, b));
        }

        return lista.sort((a, b) => (b?.vezes || 0) - (a?.vezes || 0) || porPeso(a, b) || porNome(a, b));
    }

    function separarItensContagemPorTipo(itens) {
        const resultado = { alimento: [], receita: [], refeicao: [] };

        (Array.isArray(itens) ? itens : []).forEach(item => {
            if (!item || !Object.prototype.hasOwnProperty.call(resultado, item.itemTipo)) return;
            resultado[item.itemTipo].push(item);
        });

        return resultado;
    }

    function agruparItensContagemPorCategoria(itens, ordemCategorias = []) {
        const lista = Array.isArray(itens) ? itens.filter(Boolean) : [];
        const ordem = new Map();
        (Array.isArray(ordemCategorias) ? ordemCategorias : []).forEach(categoria => {
            const nome = String(categoria || '').trim();
            if (nome && !ordem.has(nome)) ordem.set(nome, ordem.size);
        });

        const mapa = new Map();
        lista.forEach(item => {
            const categoria = String(item.categoria || '').trim();
            if (!mapa.has(categoria)) mapa.set(categoria, []);
            mapa.get(categoria).push(item);
        });

        return Array.from(mapa.entries())
            .map(([categoria, itensCategoria]) => ({
                categoria,
                itens: itensCategoria,
                totalItens: itensCategoria.length,
                totalOcorrencias: itensCategoria.reduce((total, item) => total + (Number(item.vezes) || 0), 0),
            }))
            .sort((a, b) => {
                if (!a.categoria !== !b.categoria) return a.categoria ? -1 : 1;
                if (!a.categoria && !b.categoria) return 0;
                const ordemA = ordem.has(a.categoria) ? ordem.get(a.categoria) : Number.MAX_SAFE_INTEGER;
                const ordemB = ordem.has(b.categoria) ? ordem.get(b.categoria) : Number.MAX_SAFE_INTEGER;
                if (ordemA !== ordemB) return ordemA - ordemB;
                return a.categoria.localeCompare(b.categoria, 'pt-BR', { sensitivity: 'base' });
            });
    }

    function resumirPainelContagem(itens) {
        const lista = (Array.isArray(itens) ? itens : [])
            .filter(item => item && (Number(item.vezes) || 0) > 0);

        return {
            totalItens: lista.length,
            totalOcorrencias: lista.reduce((total, item) => total + (Number(item.vezes) || 0), 0),
        };
    }

    function calcularIntervaloSemanaContagem(dataStr) {
        const data = criarDataLocal(dataStr);
        const inicio = new Date(data);
        inicio.setDate(data.getDate() - obterIndiceSemanaSegunda(data));
        const fim = new Date(inicio);
        fim.setDate(inicio.getDate() + 6);
        return { inicio: formatarDataChave(inicio), fim: formatarDataChave(fim) };
    }

    function resolverDataOcorrenciaPlanoContagem(plano, periodo, anoReferencia) {
        const semana = Number(plano?.semana);
        const dia = String(plano?.dia || '').trim();

        if (plano?.tipo === 'mensal') {
            if (!semana || !dia) return '';
            const anoInicio = criarDataLocal(periodo.inicio).getFullYear();
            const anoFim = criarDataLocal(periodo.fim).getFullYear();
            for (let ano = anoInicio - 1; ano <= anoFim + 1; ano++) {
                const data = formatarDataChave(obterDataSemanaDia(semana, dia, ano));
                if (data >= periodo.inicio && data <= periodo.fim) return data;
            }
            return '';
        }

        if (plano?.data) {
            return plano.data >= periodo.inicio && plano.data <= periodo.fim ? plano.data : '';
        }

        if (!semana || !dia) return '';
        const anoBase = Number.isInteger(Number(anoReferencia)) && Number(anoReferencia) > 0
            ? Number(anoReferencia)
            : criarDataLocal(periodo.inicio).getFullYear();
        const data = formatarDataChave(obterDataSemanaDia(semana, dia, anoBase));
        return data >= periodo.inicio && data <= periodo.fim ? data : '';
    }

    function obterIntervaloSemanaMensalContagem(plano, periodo) {
        const semana = Number(plano?.semana);
        if (!semana) return null;

        const inicio = criarDataLocal(periodo.inicio);
        const fim = criarDataLocal(periodo.fim);
        const anoInicio = inicio.getFullYear();
        const anoFim = fim.getFullYear();

        for (let ano = anoInicio - 1; ano <= anoFim + 1; ano++) {
            const inicioSemana = obterInicioSemana(semana, ano);
            const fimSemana = new Date(inicioSemana);
            fimSemana.setDate(inicioSemana.getDate() + 6);
            if (inicioSemana <= fim && fimSemana >= inicio) {
                return { inicio: formatarDataChave(inicioSemana), fim: formatarDataChave(fimSemana) };
            }
        }

        return null;
    }

    function percorrerAlimentosReceitaOcorrencia(receita, idAlvo, alimentosPorNome, registrar) {
        if (!receita || !Array.isArray(receita.ingredientes)) return;

        receita.ingredientes.forEach(ingrediente => {
            if (typeof ingrediente === 'string') {
                const alimento = alimentosPorNome.get(normalizarNomeAlimento(ingrediente));
                if (alimento && String(alimento.id) === idAlvo) registrar();
                return;
            }

            if (!ingrediente || typeof ingrediente !== 'object') return;

            if (ingrediente.alimentoId !== undefined && ingrediente.alimentoId !== null && String(ingrediente.alimentoId) !== '') {
                if (String(ingrediente.alimentoId) === idAlvo) registrar();
                return;
            }

            if (ingrediente.nome) {
                const alimento = alimentosPorNome.get(normalizarNomeAlimento(ingrediente.nome));
                if (alimento && String(alimento.id) === idAlvo) registrar();
            }
        });
    }

    function listarOcorrenciasItemContagem(dados = {}, itemTipo, itemId, opcoes = {}) {
        const periodo = normalizarPeriodoContagem(opcoes.dataInicio, opcoes.dataFim);
        const tipoAlvo = String(itemTipo || '').trim();
        const idAlvo = String(itemId ?? '').trim();
        if (!periodo.valido || !['alimento', 'receita', 'refeicao'].includes(tipoAlvo) || !idAlvo) return [];

        const modo = opcoes.modo === 'indireta' ? 'indireta' : 'direta';
        const filtros = opcoes.filtros || {};
        const filtroGrupo = filtros.grupo ? normalizarGrupoPlanejamento(filtros.grupo) : '';
        const origemInformada = String(filtros.origem || '').trim();
        const filtroOrigem = origemInformada === 'dias'
            ? 'dia'
            : origemInformada === 'semanas'
                ? 'semana'
                : origemInformada;
        const filtroTipoRefeicao = String(filtros.tipoRefeicao || '').trim();
        const filtroTipoUso = String(filtros.tipoUso || '').trim();

        const alimentos = (Array.isArray(dados.alimentos) ? dados.alimentos : []).filter(Boolean);
        const receitas = (Array.isArray(dados.receitas) ? dados.receitas : []).filter(Boolean);
        const refeicoes = (Array.isArray(dados.refeicoes) ? dados.refeicoes : []).filter(Boolean);
        const planejamentos = (Array.isArray(dados.planejamentos) ? dados.planejamentos : []).filter(Boolean);
        const grupos = (Array.isArray(dados.planejamentosGrupos) ? dados.planejamentosGrupos : []).filter(Boolean);
        const itensBase = obterItensBaseContagem({ alimentos, receitas, refeicoes });
        const chavesBase = new Set(itensBase.map(item => criarChaveContagem(item.itemTipo, item.itemId)));
        if (!chavesBase.has(criarChaveContagem(tipoAlvo, idAlvo))) return [];

        const receitasPorId = new Map(receitas.map(receita => [String(receita.id), receita]));
        const refeicoesPorId = new Map(refeicoes.map(refeicao => [String(refeicao.id), refeicao]));
        const alimentosPorNome = new Map(alimentos.map(alimento => [normalizarNomeAlimento(alimento.nome), alimento]));
        const nomesGrupos = new Map(grupos.map(grupo => [String(grupo.id), grupo.nome]));
        const ocorrencias = new Map();

        const registrar = (plano, grupo, origem, data, semana, intervalo, via) => {
            const chave = `${chavePlanejamento(plano)}|${via.map(item => `${item.tipo}:${item.id}`).join('>')}`;
            const existente = ocorrencias.get(chave);
            if (existente) {
                existente.repeticoes += 1;
                return;
            }

            ocorrencias.set(chave, {
                planoId: String(plano?.id || ''),
                data: data || '',
                semana: semana || 0,
                dia: String(plano?.dia || '').trim(),
                dataInicioSemana: intervalo?.inicio || '',
                dataFimSemana: intervalo?.fim || '',
                grupo,
                grupoNome: nomesGrupos.get(grupo) || 'Adulto',
                refeicao: String(plano?.refeicao || ''),
                origem,
                origemNome: obterRotuloOrigemContagem(origem),
                via: via.map(item => ({ ...item })),
                repeticoes: 1,
            });
        };

        planejamentos.forEach(plano => {
            if (planejamentoEhNotaDia(plano) || planejamentoEhNotaSemana(plano)) return;

            const grupo = obterGrupoPlanoContagem(plano);
            const origem = obterOrigemPlanoContagem(plano);
            if (filtroGrupo && grupo !== normalizarGrupoPlanejamento(filtroGrupo)) return;
            if (filtroOrigem && origem !== filtroOrigem) return;
            if (!planoPassaFiltrosTipoContagem(plano, filtroTipoRefeicao, filtroTipoUso)) return;
            if (!planoDentroPeriodoContagem(plano, periodo.inicio, periodo.fim, opcoes.anoReferencia)) return;

            const tipoItem = obterTipoItemPlano(plano);
            const idPlano = plano.itemId || plano.receitaId;
            if (!tipoItem || idPlano === undefined || idPlano === null || String(idPlano) === '') return;
            if (!chavesBase.has(criarChaveContagem(tipoItem, String(idPlano)))) return;

            const data = resolverDataOcorrenciaPlanoContagem(plano, periodo, opcoes.anoReferencia);
            const semanaInformada = Number(plano?.semana);
            const semana = Number.isInteger(semanaInformada) && semanaInformada > 0
                ? semanaInformada
                : data ? obterNumeroSemana(criarDataLocal(data)) : 0;
            const intervalo = data
                ? calcularIntervaloSemanaContagem(data)
                : (plano?.tipo === 'mensal' ? obterIntervaloSemanaMensalContagem(plano, periodo) : null);
            const registrarVia = via => registrar(plano, grupo, origem, data, semana, intervalo, via);

            if (tipoItem === tipoAlvo && String(idPlano) === idAlvo) registrarVia([]);
            if (modo !== 'indireta') return;

            if (tipoItem === 'receita') {
                if (tipoAlvo !== 'alimento') return;
                const receita = receitasPorId.get(String(idPlano));
                const via = [{ tipo: 'receita', id: String(idPlano), nome: String(receita?.nome || '') }];
                percorrerAlimentosReceitaOcorrencia(receita, idAlvo, alimentosPorNome, () => registrarVia(via));
                return;
            }

            if (tipoItem === 'refeicao') {
                const refeicao = refeicoesPorId.get(String(idPlano));
                if (!refeicao || !Array.isArray(refeicao.itens)) return;
                const viaRefeicao = [{ tipo: 'refeicao', id: String(idPlano), nome: String(refeicao.nome || '') }];

                refeicao.itens.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    const subTipo = item.itemTipo || (item.receitaId ? 'receita' : item.alimentoId ? 'alimento' : 'receita');
                    const subId = item.itemId || (subTipo === 'alimento' ? item.alimentoId : item.receitaId);

                    if (subTipo === 'alimento') {
                        if (tipoAlvo === 'alimento' && String(subId) === idAlvo) registrarVia(viaRefeicao);
                        return;
                    }

                    if (subTipo !== 'receita') return;
                    if (tipoAlvo === 'receita' && String(subId) === idAlvo) registrarVia(viaRefeicao);
                    if (tipoAlvo !== 'alimento') return;
                    const receita = receitasPorId.get(String(subId));
                    const viaReceita = [...viaRefeicao, { tipo: 'receita', id: String(subId), nome: String(receita?.nome || '') }];
                    percorrerAlimentosReceitaOcorrencia(receita, idAlvo, alimentosPorNome, () => registrarVia(viaReceita));
                });
            }
        });

        return Array.from(ocorrencias.values()).sort((a, b) => {
            const dataA = a.data || a.dataInicioSemana || '';
            const dataB = b.data || b.dataInicioSemana || '';
            return dataA.localeCompare(dataB)
                || (a.semana || 0) - (b.semana || 0)
                || a.grupoNome.localeCompare(b.grupoNome, 'pt-BR', { sensitivity: 'base' })
                || a.refeicao.localeCompare(b.refeicao, 'pt-BR', { sensitivity: 'base' })
                || a.via.map(item => `${item.tipo}:${item.nome}`).join('>')
                    .localeCompare(b.via.map(item => `${item.tipo}:${item.nome}`).join('>'), 'pt-BR', { sensitivity: 'base' });
        });
    }

    /* ---------- Armazenamento local ---------- */

    const CHAVES_ARMAZENAMENTO = {
        alimentos: 'cardapio_alimentos',
        receitas: 'cardapio_receitas',
        refeicoes: 'cardapio_refeicoes',
        planejamentos: 'cardapio_planejamentos',
        agendaReceitas: 'cardapio_agenda_receitas',
        historico: 'cardapio_historico',
        tiposRefeicao: 'cardapio_tipos',
        tiposUso: 'cardapio_tipos_uso',
        categorias: 'cardapio_categorias',
        categoriasRefeicoes: 'cardapio_categorias_refeicoes',
        categoriasAlimentos: 'cardapio_categorias_alimentos',
        coresTiposCategorias: 'cardapio_cores_tipos_categorias',
        tags: 'cardapio_tags',
        syncMeta: 'cardapio_sync_meta',
        configuracoesAtualizadasEm: 'cardapio_configuracoes_atualizadas_em',
        atualizadoEm: 'cardapio_atualizado_em',
    };

    function lerJSONArmazenado(armazenamento, chave, fallback) {
        const valor = armazenamento.getItem(chave);
        if (!valor) return fallback;

        try {
            return JSON.parse(valor);
        } catch (error) {
            console.error(`Dado local invalido em ${chave}. Usando valor seguro.`, error);
            return fallback;
        }
    }

    function carregarDadosLocais(armazenamento, padroes = {}) {
        return {
            alimentos: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.alimentos, []),
            receitas: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.receitas, []),
            refeicoes: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.refeicoes, []),
            planejamentos: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.planejamentos, []),
            agendaReceitas: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.agendaReceitas, []),
            historico: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.historico, []),
            tiposRefeicao: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.tiposRefeicao, padroes.tiposRefeicao),
            tiposUso: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.tiposUso, padroes.tiposUso),
            categorias: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.categorias, padroes.categorias),
            categoriasRefeicoes: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.categoriasRefeicoes, padroes.categoriasRefeicoes),
            categoriasAlimentos: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.categoriasAlimentos, padroes.categoriasAlimentos),
            coresTiposCategorias: normalizarCoresTiposCategorias(
                lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.coresTiposCategorias, null),
                padroes.coresTiposCategorias
            ),
            configuracoesAtualizadasEm: armazenamento.getItem(CHAVES_ARMAZENAMENTO.configuracoesAtualizadasEm) || null,
            tags: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.tags, padroes.tags),
            atualizadoEm: armazenamento.getItem(CHAVES_ARMAZENAMENTO.atualizadoEm) || null,
            syncMeta: lerJSONArmazenado(armazenamento, CHAVES_ARMAZENAMENTO.syncMeta, padroes.syncMeta),
        };
    }

    function salvarDadosLocais(armazenamento, dados = {}) {
        Object.entries(CHAVES_ARMAZENAMENTO).forEach(([propriedade, chave]) => {
            if (propriedade === 'configuracoesAtualizadasEm' || propriedade === 'atualizadoEm') return;

            const valor = propriedade === 'syncMeta'
                ? (dados.syncMeta || normalizarSyncMeta())
                : propriedade === 'coresTiposCategorias'
                    ? (dados.coresTiposCategorias || {})
                    : (dados[propriedade] || []);

            armazenamento.setItem(chave, JSON.stringify(valor));
        });

        armazenamento.setItem(
            CHAVES_ARMAZENAMENTO.configuracoesAtualizadasEm,
            dados.configuracoesAtualizadasEm || ''
        );

        if (dados.atualizadoEm) {
            armazenamento.setItem(CHAVES_ARMAZENAMENTO.atualizadoEm, dados.atualizadoEm);
        }
    }

    return {
        COLECOES_SYNC,
        DIAS_SEMANA,
        CHAVES_ARMAZENAMENTO,
        normalizarNomeAlimento,
        escaparHtml,
        normalizarCorHex,
        normalizarCoresTiposCategorias,
        normalizarListaTextoConfiguravel,
        formatarDataChave,
        criarDataLocal,
        obterIndiceSemanaSegunda,
        obterNumeroSemana,
        obterInicioSemana,
        normalizarDiaSemana,
        obterDataSemanaDia,
        normalizarGrupoPlanejamento,
        obterTimestamp,
        normalizarTimestamp,
        obterTimestampItem,
        normalizarSyncMeta,
        limparSyncMetaAntigo,
        mesclarSyncMeta,
        itemFoiExcluido,
        escolherItemMesclado,
        mesclarListaPorChave,
        mesclarListaTexto,
        obterTimestampConfiguracoesDados,
        mesclarCoresTiposCategorias,
        chaveAlimento,
        chaveReceita,
        chaveRefeicao,
        chavePlanejamento,
        chaveHistorico,
        chaveAgendaReceita,
        normalizarAgendaReceitas,
        definirMesesReceita,
        listarAgendaPorMes,
        listarMesesDaReceita,
        resumirAgendaReceitas,
        criarChaveContagem,
        normalizarPeriodoContagem,
        obterOrigemPlanoContagem,
        obterGrupoPlanoContagem,
        obterRotuloOrigemContagem,
        obterRotuloTipoContagem,
        planoDentroPeriodoContagem,
        obterItensBaseContagem,
        contarItensNoPeriodo,
        filtrarItensContagem,
        ordenarItensContagem,
        separarItensContagemPorTipo,
        agruparItensContagemPorCategoria,
        resumirPainelContagem,
        listarOcorrenciasItemContagem,
        aplicarExclusoesRelacionadas,
        mesclarDadosCardapio,
        lerJSONArmazenado,
        carregarDadosLocais,
        salvarDadosLocais,
    };
});
