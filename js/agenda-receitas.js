/* ==================== AGENDA DE RECEITAS ====================
   Marca receitas em meses especificos ou em todos os meses de um ano.
   Fica dentro do Livro de receitas e e independente do planejamento de refeicoes. */

const AGENDA_MESES = [
    { numero: 1, nome: 'Janeiro', curto: 'Jan' },
    { numero: 2, nome: 'Fevereiro', curto: 'Fev' },
    { numero: 3, nome: 'Março', curto: 'Mar' },
    { numero: 4, nome: 'Abril', curto: 'Abr' },
    { numero: 5, nome: 'Maio', curto: 'Mai' },
    { numero: 6, nome: 'Junho', curto: 'Jun' },
    { numero: 7, nome: 'Julho', curto: 'Jul' },
    { numero: 8, nome: 'Agosto', curto: 'Ago' },
    { numero: 9, nome: 'Setembro', curto: 'Set' },
    { numero: 10, nome: 'Outubro', curto: 'Out' },
    { numero: 11, nome: 'Novembro', curto: 'Nov' },
    { numero: 12, nome: 'Dezembro', curto: 'Dez' },
];

const agendaUi = {
    visao: 'mes',
    ano: new Date().getFullYear(),
    selecionadosAdicao: new Set(),
    contextoAdicao: null,
    contextoEdicao: null,
    contextoPlanejarReceita: null,
};

function obterRotuloMesAgenda(mes) {
    if (Number(mes) === 0) return 'Todos os meses';
    return AGENDA_MESES.find(item => item.numero === Number(mes))?.nome || '';
}

function obterRotuloCurtoMesAgenda(mes) {
    return AGENDA_MESES.find(item => item.numero === Number(mes))?.curto || '';
}

function normalizarBuscaAgenda(valor) {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function receitaCorrespondeBuscaAgenda(receita, termo) {
    if (!termo) return true;
    const conteudo = [
        receita?.nome,
        receita?.categoria,
        ...(Array.isArray(receita?.tags) ? receita.tags : []),
        ...(Array.isArray(receita?.tipos) ? receita.tipos : []),
    ].map(normalizarBuscaAgenda).join(' ');
    return conteudo.includes(termo);
}

function formatarContagemAgenda(total, singular, plural) {
    return `${total} ${total === 1 ? singular : plural}`;
}

function ordenarReceitasAgenda(receitas) {
    return [...receitas].sort((a, b) =>
        String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }) ||
        String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR')
    );
}

function atualizarSeletorAnoAgenda() {
    const select = document.getElementById('agenda-ano');
    if (!select) return;

    const anoAtual = new Date().getFullYear();
    const anos = new Set();
    for (let ano = anoAtual - 1; ano <= anoAtual + 5; ano += 1) anos.add(ano);
    if (Number.isInteger(agendaUi.ano)) anos.add(agendaUi.ano);

    select.innerHTML = [...anos]
        .sort((a, b) => a - b)
        .map(ano => `<option value="${ano}">${ano}</option>`)
        .join('');
    select.value = String(agendaUi.ano);
}

function selecionarVisaoAgenda(visao) {
    agendaUi.visao = visao === 'receita' ? 'receita' : 'mes';
    renderizarAgendaReceitas();
}

function mudarAnoAgenda(ano) {
    const numero = Number(ano);
    if (!Number.isInteger(numero) || numero < 1900 || numero > 3000) return;
    agendaUi.ano = numero;
    renderizarAgendaReceitas();
}

function renderizarAgendaReceitas() {
    const container = document.getElementById('agenda-receitas-conteudo');
    if (!container) return;

    atualizarSeletorAnoAgenda();

    document.querySelectorAll('.agenda-visao-btn').forEach(botao => {
        const ativo = botao.dataset.agendaVisao === agendaUi.visao;
        botao.classList.toggle('ativo', ativo);
        botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });

    const controlesReceita = document.getElementById('agenda-controles-receita');
    if (controlesReceita) controlesReceita.style.display = agendaUi.visao === 'receita' ? '' : 'none';

    if (!app.receitas.length) {
        const contagem = document.getElementById('agenda-contagem');
        if (contagem) contagem.textContent = `Nenhuma receita cadastrada em ${agendaUi.ano}.`;
        container.innerHTML = '<div class="sem-resultados">Nenhuma receita cadastrada. Cadastre uma receita no acervo ou em \"Nova Receita\" para começar a agenda.</div>';
        return;
    }

    if (agendaUi.visao === 'receita') renderizarAgendaPorReceita();
    else renderizarAgendaPorMes();
}

/* ---------- Visao por mes ---------- */

function criarChipReceitaAgenda(receita, titulo, mes) {
    const cor = gerarCorCategoria(receita.categoria || 'Receita', 'receita');
    const corTexto = corTextoParaFundo(cor);
    const nome = escaparHtml(receita.nome);
    const idJs = escaparAtributoJs(receita.id);
    return `<span class="agenda-receita-chip" style="--chip-cor:${cor};--chip-texto:${corTexto};" title="${escaparHtml(receita.categoria || 'Sem categoria')}">
        <button type="button" class="agenda-chip-nome" onclick="abrirFichaLivro('${idJs}')" title="Abrir ficha de ${nome}">${nome}</button>
        <button type="button" class="agenda-chip-remover" onclick="removerReceitaDaAgenda('${idJs}', ${agendaUi.ano}, ${mes})" aria-label="Remover ${nome} de ${escaparHtml(titulo)}" title="Remover de ${escaparHtml(titulo)}">×</button>
    </span>`;
}

function criarCartaoMesAgenda(mes, titulo, receitas, todos) {
    const idTitulo = `agenda-mes-titulo-${mes === 0 ? 'todos' : mes}`;
    const contagem = formatarContagemAgenda(receitas.length, 'receita', 'receitas');
    const rotuloAdicionar = mes === 0
        ? 'Adicionar receita em Todos os meses'
        : `Adicionar receita em ${titulo}`;
    const itens = receitas.length
        ? `<div class="agenda-mes-chips">${receitas.map(receita => criarChipReceitaAgenda(receita, titulo, mes)).join('')}</div>`
        : '<p class="agenda-mes-vazia">Nenhuma receita marcada.</p>';

    return `
        <section class="agenda-mes-cartao${todos ? ' agenda-mes-cartao-todos' : ''}" aria-labelledby="${idTitulo}">
            <header class="agenda-mes-cabecalho">
                <div>
                    <h3 id="${idTitulo}">${escaparHtml(titulo)}</h3>
                    <span class="agenda-mes-contagem">${contagem}</span>
                </div>
                <button type="button" class="agenda-add-btn" onclick="abrirModalAdicionarReceitasAgenda(${agendaUi.ano}, ${mes})" aria-label="${escaparHtml(rotuloAdicionar)}" title="${escaparHtml(rotuloAdicionar)}">+</button>
            </header>
            ${itens}
        </section>
    `;
}

function renderizarAgendaPorMes() {
    const container = document.getElementById('agenda-receitas-conteudo');
    const contagem = document.getElementById('agenda-contagem');
    const { meses, todos } = window.NucleoCardapio.listarAgendaPorMes(app.agendaReceitas, app.receitas, agendaUi.ano);

    const idsEspecificos = new Set();
    Object.values(meses).forEach(lista => lista.forEach(receita => idsEspecificos.add(String(receita.id))));
    if (contagem) {
        contagem.textContent = `${formatarContagemAgenda(idsEspecificos.size, 'receita em meses específicos', 'receitas em meses específicos')} · ${formatarContagemAgenda(todos.length, 'receita em Todos os meses', 'receitas em Todos os meses')} em ${agendaUi.ano}`;
    }

    const cartoes = AGENDA_MESES.map(item => criarCartaoMesAgenda(item.numero, item.nome, meses[item.numero], false));
    cartoes.push(criarCartaoMesAgenda(0, 'Todos os meses', todos, true));
    container.innerHTML = `<div class="agenda-meses-grade">${cartoes.join('')}</div>`;
}

/* ---------- Visao por receita ---------- */

function criarLinhaAgendaReceita({ receita, todos, meses }) {
    const mesesHtml = todos
        ? '<span class="agenda-selo-todos">Todos os meses</span>'
        : meses.length
            ? meses.map(mes => `<span class="agenda-mes-chip" title="${escaparHtml(obterRotuloMesAgenda(mes))}">${escaparHtml(obterRotuloCurtoMesAgenda(mes))}</span>`).join('')
            : '<span class="agenda-sem-meses">Nenhum mês</span>';
    const meta = [receita.categoria, ...(Array.isArray(receita.tags) ? receita.tags.slice(0, 3) : [])]
        .filter(Boolean)
        .map(escaparHtml)
        .join(' · ');

    return `
        <article class="agenda-receita-linha">
            <div class="agenda-receita-identidade">
                <button type="button" class="agenda-receita-link" onclick="abrirFichaLivro('${escaparAtributoJs(receita.id)}')" title="Abrir ficha de ${escaparHtml(receita.nome)}">${escaparHtml(receita.nome)}</button>
                ${meta ? `<span class="agenda-receita-meta">${meta}</span>` : ''}
            </div>
            <div class="agenda-receita-meses" aria-label="Meses marcados em ${agendaUi.ano}">${mesesHtml}</div>
            <button type="button" class="btn-editar-meses-agenda" onclick="abrirModalEditarMesesAgenda('${escaparAtributoJs(receita.id)}')" aria-label="Editar meses de ${escaparHtml(receita.nome)}">Editar meses</button>
        </article>
    `;
}

function renderizarAgendaPorReceita() {
    const container = document.getElementById('agenda-receitas-conteudo');
    const contagem = document.getElementById('agenda-contagem');
    const termo = normalizarBuscaAgenda(document.getElementById('agenda-busca')?.value || '');
    const filtro = document.getElementById('agenda-filtro')?.value || 'todas';

    const linhas = ordenarReceitasAgenda(app.receitas)
        .map(receita => ({
            receita,
            ...window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, receita.id, agendaUi.ano),
        }))
        .filter(item => {
            if (!receitaCorrespondeBuscaAgenda(item.receita, termo)) return false;
            const temAgenda = item.todos || item.meses.length > 0;
            if (filtro === 'com' && !temAgenda) return false;
            if (filtro === 'sem' && temAgenda) return false;
            return true;
        });

    const resumo = window.NucleoCardapio.resumirAgendaReceitas(app.agendaReceitas, app.receitas, agendaUi.ano);
    if (contagem) {
        contagem.textContent = `${resumo.receitasComAgenda} de ${app.receitas.length} receitas com meses marcados em ${agendaUi.ano} · mostrando ${linhas.length}`;
    }

    if (!linhas.length) {
        container.innerHTML = '<div class="sem-resultados">Nenhuma receita encontrada com esses filtros.</div>';
        return;
    }

    container.innerHTML = `<div class="agenda-receitas-lista">${linhas.map(criarLinhaAgendaReceita).join('')}</div>`;
}

/* ---------- Alteracoes e persistencia ---------- */

function aplicarDefinicaoAgenda(receitaId, ano, opcoes) {
    const resultado = window.NucleoCardapio.definirMesesReceita(app.agendaReceitas, receitaId, ano, opcoes);
    if (!resultado.alterado) return resultado;

    resultado.removidos.forEach(item => {
        registrarExclusao('agendaReceitas', window.NucleoCardapio.chaveAgendaReceita(item));
    });
    resultado.adicionados.forEach(item => {
        removerExclusao('agendaReceitas', window.NucleoCardapio.chaveAgendaReceita(item));
    });
    app.agendaReceitas = resultado.agendaReceitas;
    return resultado;
}

function executarAlteracaoAgenda(alteracao) {
    const antes = {
        agendaReceitas: app.agendaReceitas,
        syncMeta: JSON.parse(JSON.stringify(app.syncMeta || { deletados: {} })),
        atualizadoEm: app.atualizadoEm,
    };

    alteracao();

    if (!salvarDadosComAviso('Não foi possível salvar a agenda de receitas.')) {
        app.agendaReceitas = antes.agendaReceitas;
        app.syncMeta = antes.syncMeta;
        app.atualizadoEm = antes.atualizadoEm;
        renderizarLivro();
        return false;
    }

    renderizarLivro();
    return true;
}

function removerReceitaDaAgenda(receitaId, ano, mes) {
    const idReceita = String(receitaId || '').trim();
    const anoNumero = Number(ano);
    const mesNumero = Number(mes);
    if (!idReceita || !Number.isInteger(anoNumero) || !Number.isInteger(mesNumero)) return;

    const atual = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, idReceita, anoNumero);
    if (mesNumero === 0 ? !atual.todos : (atual.todos || !atual.meses.includes(mesNumero))) return;

    const receita = app.receitas.find(item => String(item.id) === idReceita);
    const titulo = obterRotuloMesAgenda(mesNumero);
    const mesesRestantes = mesNumero === 0 ? [] : atual.meses.filter(mesAtual => mesAtual !== mesNumero);

    const salvo = executarAlteracaoAgenda(() => {
        aplicarDefinicaoAgenda(idReceita, anoNumero, { todos: false, meses: mesesRestantes });
    });
    if (salvo) mostrarAvisoTemporario(`${receita?.nome || 'Receita'} removida de ${titulo}.`);
}

/* ---------- Modal: adicionar receitas a um mes (ou Todos os meses) ---------- */

function obterReceitasCandidatasAgenda(ano, mes) {
    const idsTodos = new Set();
    const idsNoMes = new Set();

    window.NucleoCardapio.normalizarAgendaReceitas(app.agendaReceitas).forEach(item => {
        if (item.ano !== ano) return;
        if (item.mes === 0) idsTodos.add(item.receitaId);
        if (item.mes === mes) idsNoMes.add(item.receitaId);
    });

    return ordenarReceitasAgenda(app.receitas).filter(receita => {
        const id = String(receita.id);
        if (idsTodos.has(id)) return false;
        if (mes === 0) return true;
        return !idsNoMes.has(id);
    });
}

function obterMesesEspecificosDaReceita(receitaId, ano) {
    const info = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, receitaId, ano);
    return info.todos ? [] : info.meses;
}

function abrirModalAdicionarReceitasAgenda(ano, mes) {
    const anoNumero = Number(ano);
    const mesNumero = Number(mes);
    if (!Number.isInteger(anoNumero) || !Number.isInteger(mesNumero) || mesNumero < 0 || mesNumero > 12) return;

    agendaUi.contextoAdicao = { ano: anoNumero, mes: mesNumero };
    agendaUi.selecionadosAdicao = new Set();

    const titulo = mesNumero === 0 ? 'Todos os meses' : obterRotuloMesAgenda(mesNumero);
    document.getElementById('agenda-modal-titulo').textContent = `Adicionar receitas em ${titulo}`;
    document.getElementById('agenda-modal-ajuda').textContent = mesNumero === 0
        ? `As receitas marcadas aqui valem para todos os meses de ${anoNumero}. Receitas já marcadas em meses específicos passam para Todos os meses.`
        : `Escolha as receitas que serão feitas em ${titulo} de ${anoNumero}.`;
    document.getElementById('agenda-modal-busca').value = '';

    renderizarListaSelecaoAgenda();
    abrirModal('modal-agenda-receitas');
}

function atualizarBotaoConfirmarAdicaoAgenda() {
    const confirmar = document.getElementById('agenda-modal-confirmar');
    if (!confirmar) return;
    const total = agendaUi.selecionadosAdicao.size;
    confirmar.disabled = total === 0;
    confirmar.textContent = total ? `Adicionar (${total})` : 'Adicionar';
}

function renderizarListaSelecaoAgenda() {
    const lista = document.getElementById('agenda-modal-lista');
    const vazio = document.getElementById('agenda-modal-vazio');
    const ctx = agendaUi.contextoAdicao;
    if (!lista || !vazio || !ctx) return;

    const candidatasTodas = obterReceitasCandidatasAgenda(ctx.ano, ctx.mes);
    const idsCandidatos = new Set(candidatasTodas.map(receita => String(receita.id)));
    [...agendaUi.selecionadosAdicao].forEach(id => {
        if (!idsCandidatos.has(id)) agendaUi.selecionadosAdicao.delete(id);
    });

    const termo = normalizarBuscaAgenda(document.getElementById('agenda-modal-busca')?.value || '');
    const candidatas = candidatasTodas.filter(receita => receitaCorrespondeBuscaAgenda(receita, termo));

    lista.innerHTML = '';

    if (!app.receitas.length) {
        vazio.textContent = 'Nenhuma receita cadastrada. Cadastre uma receita antes de usar a agenda.';
        vazio.style.display = '';
    } else if (!candidatas.length) {
        vazio.textContent = termo
            ? 'Nenhuma receita encontrada com essa busca.'
            : 'Todas as receitas já estão marcadas neste cartão.';
        vazio.style.display = '';
    } else {
        vazio.style.display = 'none';
    }

    candidatas.forEach(receita => {
        const id = String(receita.id);
        const marcada = agendaUi.selecionadosAdicao.has(id);
        const mesesAtuais = ctx.mes === 0 ? obterMesesEspecificosDaReceita(id, ctx.ano) : [];
        const aviso = ctx.mes === 0 && mesesAtuais.length
            ? `<span class="agenda-candidata-aviso">Hoje em ${escaparHtml(mesesAtuais.map(obterRotuloCurtoMesAgenda).join(', '))} — passará para Todos os meses</span>`
            : '';

        const label = document.createElement('label');
        label.className = 'agenda-candidata';
        label.innerHTML = `
            <input type="checkbox" value="${escaparHtml(id)}" ${marcada ? 'checked' : ''}>
            <span class="agenda-candidata-texto">
                <strong>${escaparHtml(receita.nome)}</strong>
                <small>${escaparHtml(receita.categoria || 'Sem categoria')}</small>
                ${aviso}
            </span>
        `;
        const checkbox = label.querySelector('input');
        checkbox.addEventListener('change', () => {
            if (checkbox.checked) agendaUi.selecionadosAdicao.add(id);
            else agendaUi.selecionadosAdicao.delete(id);
            atualizarBotaoConfirmarAdicaoAgenda();
        });
        lista.appendChild(label);
    });

    atualizarBotaoConfirmarAdicaoAgenda();
}

function confirmarAdicaoReceitasAgenda() {
    const ctx = agendaUi.contextoAdicao;
    if (!ctx || !agendaUi.selecionadosAdicao.size) return;

    const ids = [...agendaUi.selecionadosAdicao];
    const salvo = executarAlteracaoAgenda(() => {
        ids.forEach(id => {
            if (!app.receitas.some(receita => String(receita.id) === id)) return;

            if (ctx.mes === 0) {
                aplicarDefinicaoAgenda(id, ctx.ano, { todos: true, meses: [] });
                return;
            }

            const atual = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, id, ctx.ano);
            if (atual.todos) return;
            aplicarDefinicaoAgenda(id, ctx.ano, { todos: false, meses: [...atual.meses, ctx.mes] });
        });
    });
    if (!salvo) return;

    const titulo = ctx.mes === 0 ? 'Todos os meses' : obterRotuloMesAgenda(ctx.mes);
    fecharModal('modal-agenda-receitas');
    agendaUi.contextoAdicao = null;
    agendaUi.selecionadosAdicao = new Set();
    mostrarAvisoTemporario(`${ids.length === 1 ? 'Receita adicionada' : `${ids.length} receitas adicionadas`} em ${titulo}.`);
}

/* ---------- Modal: editar meses de uma receita ---------- */

function renderizarOpcoesMesesEdicaoAgenda() {
    const container = document.getElementById('agenda-editar-meses');
    if (!container) return;
    container.innerHTML = AGENDA_MESES.map(item => `
        <label class="agenda-mes-checkbox">
            <input type="checkbox" value="${item.numero}">
            <span>${escaparHtml(item.nome)}</span>
        </label>
    `).join('');
}

function abrirModalEditarMesesAgenda(receitaId) {
    const receita = app.receitas.find(item => String(item.id) === String(receitaId));
    if (!receita) return;

    const info = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, receita.id, agendaUi.ano);
    agendaUi.contextoEdicao = { receitaId: String(receita.id), ano: agendaUi.ano };

    renderizarOpcoesMesesEdicaoAgenda();
    document.getElementById('agenda-editar-titulo').textContent = `Meses de ${receita.nome}`;
    document.getElementById('agenda-editar-ajuda').textContent = `Marque os meses de ${agendaUi.ano} em que essa receita será feita.`;

    const todos = document.getElementById('agenda-editar-todos');
    todos.checked = Boolean(info.todos);

    document.querySelectorAll('#agenda-editar-meses input[type="checkbox"]').forEach(checkbox => {
        checkbox.disabled = Boolean(info.todos);
        checkbox.checked = info.todos || info.meses.includes(Number(checkbox.value));
    });

    abrirModal('modal-agenda-meses');
}

function alternarTodosMesesAgenda(checkbox) {
    const marcado = Boolean(checkbox.checked);
    document.querySelectorAll('#agenda-editar-meses input[type="checkbox"]').forEach(item => {
        item.disabled = marcado;
        item.checked = marcado;
    });
}

function salvarMesesAgendaModal() {
    const ctx = agendaUi.contextoEdicao;
    if (!ctx) return;

    const todos = Boolean(document.getElementById('agenda-editar-todos').checked);
    const meses = [...document.querySelectorAll('#agenda-editar-meses input[type="checkbox"]:checked')]
        .map(checkbox => Number(checkbox.value));
    const opcoes = todos ? { todos: true, meses: [] } : { todos: false, meses };

    const salvo = executarAlteracaoAgenda(() => {
        aplicarDefinicaoAgenda(ctx.receitaId, ctx.ano, opcoes);
    });
    if (!salvo) return;

    fecharModal('modal-agenda-meses');
    agendaUi.contextoEdicao = null;

    if (todos) mostrarAvisoTemporario('Receita marcada em Todos os meses.');
    else if (meses.length) mostrarAvisoTemporario('Meses atualizados.');
    else mostrarAvisoTemporario('Receita removida da agenda.');
}

/* ---------- Modal: adicionar receita do acervo ao planejamento (ano e mes) ---------- */

function obterAnosDisponiveisAgenda(anoExtra = null) {
    const anoAtual = new Date().getFullYear();
    const anos = new Set();
    for (let ano = anoAtual - 1; ano <= anoAtual + 5; ano += 1) anos.add(ano);
    if (Number.isInteger(anoExtra)) anos.add(anoExtra);
    return [...anos].sort((a, b) => a - b);
}

function abrirModalPlanejarReceitaLivro(receitaId) {
    const receita = app.receitas.find(item => String(item.id) === String(receitaId));
    if (!receita) return;

    const anoInicial = Number.isInteger(agendaUi.ano) ? agendaUi.ano : new Date().getFullYear();
    agendaUi.contextoPlanejarReceita = { receitaId: String(receita.id) };

    document.getElementById('livro-planejar-receita').textContent = receita.nome;

    const anoSelect = document.getElementById('livro-planejar-ano');
    anoSelect.innerHTML = obterAnosDisponiveisAgenda(anoInicial)
        .map(ano => `<option value="${ano}">${ano}</option>`)
        .join('');
    anoSelect.value = String(anoInicial);

    const mesSelect = document.getElementById('livro-planejar-mes');
    mesSelect.innerHTML = AGENDA_MESES
        .map(item => `<option value="${item.numero}">${escaparHtml(item.nome)}</option>`)
        .join('') + '<option value="0">Todos os meses</option>';
    mesSelect.value = String(new Date().getMonth() + 1);

    atualizarStatusPlanejamentoReceitaLivro();
    abrirModal('modal-livro-planejar');
}

function atualizarStatusPlanejamentoReceitaLivro() {
    const ctx = agendaUi.contextoPlanejarReceita;
    const status = document.getElementById('livro-planejar-status');
    const confirmar = document.getElementById('livro-planejar-confirmar');
    if (!ctx || !status || !confirmar) return;

    const ano = Number(document.getElementById('livro-planejar-ano')?.value);
    const mes = Number(document.getElementById('livro-planejar-mes')?.value);
    if (!Number.isInteger(ano) || !Number.isInteger(mes)) return;

    const info = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, ctx.receitaId, ano);
    const jaPlanejada = mes === 0 ? info.todos : (info.todos || info.meses.includes(mes));
    const existentes = info.todos
        ? ['Todos os meses']
        : info.meses.map(item => obterRotuloCurtoMesAgenda(item));
    const detalhe = existentes.length
        ? ` Já planejada em ${ano}: ${existentes.join(', ')}.`
        : '';

    if (mes === 0) {
        if (jaPlanejada) {
            status.textContent = `Esta receita já está em Todos os meses de ${ano}.`;
        } else if (info.meses.length) {
            status.textContent = `A receita passará para Todos os meses de ${ano}; os meses específicos serão substituídos.${detalhe}`;
        } else {
            status.textContent = `A receita será marcada em Todos os meses de ${ano}.`;
        }
    } else if (jaPlanejada) {
        status.textContent = info.todos
            ? `Esta receita já está em Todos os meses de ${ano}.`
            : `Esta receita já está em ${obterRotuloMesAgenda(mes)} de ${ano}.`;
    } else {
        status.textContent = `A receita será adicionada em ${obterRotuloMesAgenda(mes)} de ${ano}.${detalhe}`;
    }

    confirmar.disabled = Boolean(jaPlanejada);
    confirmar.textContent = jaPlanejada ? 'Já planejada' : 'Adicionar';
}

function confirmarPlanejamentoReceitaLivro() {
    const ctx = agendaUi.contextoPlanejarReceita;
    if (!ctx) return;

    const receita = app.receitas.find(item => String(item.id) === ctx.receitaId);
    if (!receita) {
        fecharModal('modal-livro-planejar');
        return;
    }

    const ano = Number(document.getElementById('livro-planejar-ano')?.value);
    const mes = Number(document.getElementById('livro-planejar-mes')?.value);
    if (!Number.isInteger(ano) || !Number.isInteger(mes)) return;

    const info = window.NucleoCardapio.listarMesesDaReceita(app.agendaReceitas, ctx.receitaId, ano);
    const jaPlanejada = mes === 0 ? info.todos : (info.todos || info.meses.includes(mes));
    if (jaPlanejada) {
        atualizarStatusPlanejamentoReceitaLivro();
        return;
    }

    const salvo = executarAlteracaoAgenda(() => {
        aplicarDefinicaoAgenda(
            ctx.receitaId,
            ano,
            mes === 0 ? { todos: true, meses: [] } : { todos: false, meses: [...info.meses, mes] }
        );
    });
    if (!salvo) return;

    fecharModal('modal-livro-planejar');
    agendaUi.contextoPlanejarReceita = null;

    if (mes === 0) {
        mostrarAvisoTemporario(`${receita.nome} ${info.meses.length ? 'movida para' : 'adicionada em'} Todos os meses de ${ano}.`);
    } else {
        mostrarAvisoTemporario(`${receita.nome} adicionada em ${obterRotuloMesAgenda(mes)} de ${ano}.`);
    }
}

/* Opcoes do modal de edicao prontas quando o script carrega (fica no fim do body). */
renderizarOpcoesMesesEdicaoAgenda();
