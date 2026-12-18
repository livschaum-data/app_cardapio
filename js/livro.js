/* Consulta das mesmas receitas, sem duplicar cadastros ou alterar o planejamento. */
const rotulosLivro = {
    nome: 'Nome', categoria: 'Categoria', tipos: 'Tipos de refeição', tags: 'Tags',
    ingredientes: 'Ingredientes selecionados', ingredientesTexto: 'Ingredientes em texto livre',
    modoPreparo: 'Modo de preparo', dataCriacao: 'Data de criação', dataAtualizacao: 'Última atualização',
    tempoPreparo: 'Tempo de preparo', tempoCozimento: 'Tempo de cozimento', porcoes: 'Porções',
    imagem: 'Imagem', observacoes: 'Observações'
};
let livroFocoAnterior = null;
let livroReceitaAberta = null;
let livroSecaoAtiva = 'acervo';

function propriedadesLivro() {
    return [...new Set(['nome', 'categoria', 'tipos', 'tags', 'ingredientes', 'ingredientesTexto', 'modoPreparo',
        ...app.receitas.flatMap(receita => Object.keys(receita))])]
        .filter(chave => !['id', 'tipo'].includes(chave));
}
function rotuloLivro(chave) {
    return rotulosLivro[chave] || chave.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
}
function valorLivro(receita, chave) {
    if (chave === 'tipos') return obterTiposReceita(receita);
    if (chave === 'ingredientes') return (receita.ingredientes || []).map(formatarIngredienteReceita);
    return receita[chave];
}
function textoLivro(valor) {
    if (valor == null) return '';
    if (Array.isArray(valor)) return valor.map(textoLivro).filter(Boolean).join(' · ');
    if (typeof valor === 'object') return Object.entries(valor).map(([chave, item]) => `${rotuloLivro(chave)}: ${textoLivro(item)}`).join(' · ');
    return String(valor);
}
function normalizarBuscaLivro(valor) {
    return textoLivro(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}
function preencherOpcoesLivro(select, opcoes, padrao) {
    const anterior = select.value;
    select.replaceChildren(...opcoes.map(([valor, titulo]) => new Option(titulo, valor)));
    select.value = opcoes.some(([valor]) => valor === anterior) ? anterior : padrao;
}
function ordenarValoresLivro(valores) {
    return [...valores].sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true, sensitivity: 'base'}));
}
function atualizarFiltrosLivro() {
    const categorias = [...new Set(app.receitas
        .map(receita => String(receita.categoria || '').trim())
        .filter(Boolean))];
    const tags = [...new Set(app.receitas.flatMap(receita =>
        (Array.isArray(receita.tags) ? receita.tags : [])
            .map(tag => String(tag || '').trim())
            .filter(Boolean)
    ))];

    preencherOpcoesLivro(
        document.getElementById('livro-filtro-categoria'),
        [['', 'Todas as categorias'], ['__vazio__', 'Sem categoria'], ...ordenarValoresLivro(categorias).map(valor => [valor, valor])],
        ''
    );
    preencherOpcoesLivro(
        document.getElementById('livro-filtro-tag'),
        [['', 'Todas as tags'], ['__vazio__', 'Sem tag'], ...ordenarValoresLivro(tags).map(valor => [valor, valor])],
        ''
    );
}
function selecionarReceitasLivro(receitas, {busca = '', categoria = '', tag = '', ordem = 'nome', direcao = 'asc'} = {}) {
    const termo = normalizarBuscaLivro(busca);
    const ordemCategoria = ordem === 'categoria';
    const multiplicador = direcao === 'desc' ? -1 : 1;

    // Ordenacao por categoria segue a ordem configurada em app.categorias.
    const ordemCategorias = new Map();
    (Array.isArray(app.categorias) ? app.categorias : [])
        .map(categoria => String(categoria || '').trim())
        .filter(Boolean)
        .forEach((categoria, indice) => {
            if (!ordemCategorias.has(categoria)) ordemCategorias.set(categoria, indice);
        });
    if (ordemCategoria) {
        const desconhecidas = [...new Set(receitas
            .map(receita => String(receita.categoria || '').trim())
            .filter(categoria => categoria && !ordemCategorias.has(categoria)))]
            .sort((a, b) => a.localeCompare(b, 'pt-BR', {numeric: true, sensitivity: 'base'}));
        const baseDesconhecidas = ordemCategorias.size;
        desconhecidas.forEach((categoria, indice) => {
            ordemCategorias.set(categoria, baseDesconhecidas + indice);
        });
    }

    return receitas.filter(receita => {
        const categoriaReceita = String(receita.categoria || '').trim();
        const tagsReceita = (Array.isArray(receita.tags) ? receita.tags : [])
            .map(item => String(item || '').trim())
            .filter(Boolean);
        const passaCategoria = !categoria ||
            (categoria === '__vazio__' ? !categoriaReceita : categoriaReceita === categoria);
        const passaTag = !tag ||
            (tag === '__vazio__' ? tagsReceita.length === 0 : tagsReceita.includes(tag));
        const passaBusca = !termo ||
            propriedadesLivro().some(chave => normalizarBuscaLivro(valorLivro(receita, chave)).includes(termo));
        return passaCategoria && passaTag && passaBusca;
    }).sort((a, b) => {
        if (ordemCategoria) {
            const categoriaA = String(a.categoria || '').trim();
            const categoriaB = String(b.categoria || '').trim();
            if (!categoriaA !== !categoriaB) return categoriaA ? -1 : 1;
            if (categoriaA && categoriaB) {
                const ordemA = ordemCategorias.get(categoriaA);
                const ordemB = ordemCategorias.get(categoriaB);
                if (ordemA !== ordemB) {
                    return ((ordemA ?? Number.MAX_SAFE_INTEGER) - (ordemB ?? Number.MAX_SAFE_INTEGER)) * multiplicador;
                }
            }
            return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', {numeric: true, sensitivity: 'base'}) ||
                String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');
        }
        return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', {numeric: true, sensitivity: 'base'}) * multiplicador ||
            String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');
    });
}
function renderizarLivro() {
    const naAgenda = livroSecaoAtiva === 'agenda';
    const painelAcervo = document.getElementById('livro-painel-acervo');
    const painelAgenda = document.getElementById('livro-painel-agenda');
    const abaAcervo = document.getElementById('livro-aba-acervo');
    const abaAgenda = document.getElementById('livro-aba-agenda');

    if (painelAcervo) painelAcervo.style.display = naAgenda ? 'none' : '';
    if (painelAgenda) painelAgenda.style.display = naAgenda ? '' : 'none';
    [[abaAcervo, !naAgenda], [abaAgenda, naAgenda]].forEach(([aba, ativa]) => {
        if (!aba) return;
        aba.classList.toggle('ativo', ativa);
        aba.setAttribute('aria-selected', ativa ? 'true' : 'false');
        aba.tabIndex = ativa ? 0 : -1;
    });

    if (naAgenda) {
        if (typeof renderizarAgendaReceitas === 'function') renderizarAgendaReceitas();
        return;
    }

    renderizarAcervoLivro();
}
function selecionarSecaoLivro(secao) {
    livroSecaoAtiva = secao === 'agenda' ? 'agenda' : 'acervo';
    renderizarLivro();
}
function navegarAbasLivro(evento) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const abas = ['acervo', 'agenda'];
    const atual = livroSecaoAtiva === 'agenda' ? 1 : 0;
    let proximo = atual;
    if (evento.key === 'ArrowLeft') proximo = (atual + abas.length - 1) % abas.length;
    if (evento.key === 'ArrowRight') proximo = (atual + 1) % abas.length;
    if (evento.key === 'Home') proximo = 0;
    if (evento.key === 'End') proximo = abas.length - 1;
    selecionarSecaoLivro(abas[proximo]);
    document.getElementById(`livro-aba-${abas[proximo]}`)?.focus();
}
function renderizarAcervoLivro() {
    const container = document.getElementById('livro-lista');
    if (!container) return;
    atualizarFiltrosLivro();
    const receitas = selecionarReceitasLivro(app.receitas, {
        busca: document.getElementById('livro-busca').value,
        categoria: document.getElementById('livro-filtro-categoria').value,
        tag: document.getElementById('livro-filtro-tag').value,
        ordem: document.getElementById('livro-ordem').value,
        direcao: document.getElementById('livro-direcao').value
    });
    document.getElementById('livro-contagem').textContent = `${receitas.length} de ${app.receitas.length} receitas`;
    container.replaceChildren();
    if (!receitas.length) {
        container.innerHTML = '<p class="sem-resultados">Nenhuma receita encontrada.</p>';
    }
    receitas.forEach(receita => {
        const linha = document.createElement('div');
        linha.className = 'livro-linha';
        const categoriaHtml = receita.categoria
            ? renderizarBadgeCategoria(receita.categoria, 'receita')
            : '<span class="livro-chip-vazio">Sem categoria</span>';
        const tagsHtml = obterTagsReceita(receita).map(tag => renderizarBadgeTag(tag)).join('');
        linha.innerHTML = `
            <button type="button" class="livro-linha-nome" title="Abrir ficha de ${escaparHtml(receita.nome)}">${escaparHtml(receita.nome)}</button>
            <span class="livro-linha-categoria">${categoriaHtml}</span>
            <span class="livro-linha-tags">${tagsHtml}</span>
            <span class="livro-linha-tipos">${escaparHtml(obterTiposReceita(receita).join(' · '))}</span>
            <button type="button" class="livro-linha-planejar" title="Adicionar ao planejamento" aria-label="Adicionar ${escaparHtml(receita.nome)} ao planejamento">+ Planejar</button>
            <span class="livro-linha-abrir" aria-hidden="true">›</span>
        `;
        linha.addEventListener('click', () => abrirFichaLivro(receita.id));
        linha.querySelector('.livro-linha-planejar').addEventListener('click', evento => {
            evento.stopPropagation();
            if (typeof abrirModalPlanejarReceitaLivro === 'function') abrirModalPlanejarReceitaLivro(receita.id);
        });
        container.appendChild(linha);
    });
    if (livroReceitaAberta) preencherFichaLivro(livroReceitaAberta);
}
function limparFiltrosLivro() {
    document.getElementById('livro-busca').value = '';
    document.getElementById('livro-filtro-categoria').value = '';
    document.getElementById('livro-filtro-tag').value = '';
    document.getElementById('livro-ordem').value = 'nome';
    document.getElementById('livro-direcao').value = 'asc';
    renderizarLivro();
}
function imagemSeguraLivro(valor) {
    if (typeof valor !== 'string' || !valor.trim()) return '';
    try {
        const url = new URL(valor, document.baseURI);
        return ['http:', 'https:'].includes(url.protocol) || /^data:image\/(png|jpeg|webp|gif);base64,/i.test(valor) ? url.href : '';
    } catch { return ''; }
}
function preencherFichaLivro(id) {
    const receita = buscarReceita(id);
    if (!receita) { fecharFichaLivro(); return; }
    const ingredientes = obterIngredientesReceita(receita);
    const imagem = imagemSeguraLivro(receita.imagem);
    const especiais = new Set(['nome', 'tipo', 'tipos', 'categoria', 'tags', 'ingredientes', 'ingredientesTexto', 'modoPreparo', 'imagem', 'tempoPreparo', 'tempoCozimento', 'porcoes', 'observacoes', 'dataCriacao', 'dataAtualizacao']);
    const extras = propriedadesLivro().filter(chave => !especiais.has(chave) && textoLivro(valorLivro(receita, chave)));
    const metadado = (titulo, valor) => `<div><span>${titulo}</span><strong>${escaparHtml(textoLivro(valor) || 'Não informado')}</strong></div>`;
    document.getElementById('livro-ficha').innerHTML = `
        <header><div class="livro-ficha-topo"><p class="livro-ficha-categoria">${escaparHtml(receita.categoria || 'Livro de receitas')}</p><div class="livro-ficha-botoes"><button type="button" class="livro-editar" onclick="editarReceitaLivro()">Editar receita</button><button type="button" class="btn-fechar" onclick="fecharFichaLivro()" aria-label="Fechar ficha">×</button></div></div><h2 id="livro-ficha-titulo">${escaparHtml(receita.nome)}</h2><p>${escaparHtml([...obterTiposReceita(receita), ...(receita.tags || [])].join(' · '))}</p></header>
        <div class="livro-ficha-meta">${metadado('Preparo', receita.tempoPreparo)}${metadado('Cozimento', receita.tempoCozimento)}${metadado('Porções', receita.porcoes)}</div>
        <div class="livro-ficha-corpo"><aside><h3>Ingredientes</h3>${ingredientes.length ? `<ul>${ingredientes.map(item => `<li>${escaparHtml(item)}</li>`).join('')}</ul>` : '<p>Ingredientes não informados.</p>'}
        ${receita.observacoes ? `<section class="livro-notas"><h3>Observações</h3><p>${escaparHtml(receita.observacoes)}</p></section>` : ''}</aside>
        <div>${imagem ? `<img class="livro-foto" src="${escaparHtml(imagem)}" alt="${escaparHtml(receita.nome)}">` : ''}<section><h3>Modo de preparo</h3><p class="livro-preparo">${escaparHtml(receita.modoPreparo || 'Modo de preparo não informado.')}</p></section>
        ${extras.length ? `<section class="livro-notas"><h3>Mais informações</h3><dl>${extras.map(chave => `<dt>${escaparHtml(rotuloLivro(chave))}</dt><dd>${escaparHtml(textoLivro(valorLivro(receita, chave)))}</dd>`).join('')}</dl></section>` : ''}</div></div>`;
}
function abrirFichaLivro(id) {
    livroFocoAnterior = document.activeElement;
    livroReceitaAberta = id;
    preencherFichaLivro(id);
    abrirModal('modal-ficha-livro');
    document.querySelector('#modal-ficha-livro .btn-fechar').focus();
}
function fecharFichaLivro() {
    fecharModal('modal-ficha-livro');
    livroReceitaAberta = null;
    livroFocoAnterior?.focus();
}
function editarReceitaLivro() {
    const id = livroReceitaAberta;
    if (!id || !buscarReceita(id)) return;
    fecharFichaLivro();
    editarReceita(id);
    document.getElementById('nome-receita').focus();
}
document.getElementById('modal-ficha-livro').addEventListener('click', evento => {
    if (evento.target.id === 'modal-ficha-livro') fecharFichaLivro();
});
document.addEventListener('keydown', evento => {
    const modal = document.getElementById('modal-ficha-livro');
    if (modal.style.display !== 'flex') return;
    if (evento.key === 'Escape') fecharFichaLivro();
    if (evento.key === 'Tab') {
        const botoes = modal.querySelectorAll('button');
        const primeiro = botoes[0], ultimo = botoes[botoes.length - 1];
        if (evento.shiftKey && document.activeElement === primeiro) {
            evento.preventDefault(); ultimo.focus();
        } else if (!evento.shiftKey && document.activeElement === ultimo) {
            evento.preventDefault(); primeiro.focus();
        }
    }
});
