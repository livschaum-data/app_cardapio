/* ==================== GERENCIADOR DE LISTAS ====================
   Componente unico para as listas configuraveis do app
   (categorias, tipos e tags). Concentra adicionar, renomear,
   remover e renderizar, eliminando seis implementacoes repetidas.

   Cada lista informa os textos, como exibir o item e quais
   atualizacoes de dominio precisam acontecer ao alterar. */

(function (raiz) {
    'use strict';

    function avisar(mensagem) {
        if (typeof raiz.alert === 'function') {
            raiz.alert(mensagem);
            return;
        }

        if (typeof alert === 'function') alert(mensagem);
    }

    function confirmar(mensagem) {
        if (typeof raiz.confirm === 'function') return raiz.confirm(mensagem);
        if (typeof confirm === 'function') return confirm(mensagem);
        return true;
    }

    function criar(config) {
        const api = { adicionar, editar, remover, render };
        return api;

        function obterLista() {
            return app[config.colecao];
        }

        function normalizar() {
            if (typeof config.normalizar === 'function') config.normalizar();
        }

        function persistir() {
            try {
                salvarDados();
                return true;
            } catch (error) {
                // Falha de armazenamento nao pode passar em silencio.
                console.error('Erro ao salvar alteracao da lista:', error);
                avisar(`Nao foi possivel salvar a alteracao. ${error?.message || error}`);
                return false;
            }
        }

        function existeDuplicado(valor, ignorar = null) {
            const alvo = config.duplicadoCaseSensitive ? valor : String(valor).toLowerCase();
            return obterLista().some(item => {
                if (ignorar !== null && item === ignorar) return false;
                const atual = config.duplicadoCaseSensitive ? item : String(item).toLowerCase();
                return atual === alvo;
            });
        }

        function adicionar() {
            const input = document.getElementById(config.inputId);
            if (!input) return;

            const valor = String(input.value || '').trim();
            if (!valor) {
                avisar(config.mensagens.vazio);
                return;
            }

            if (existeDuplicado(valor)) {
                avisar(config.mensagens.duplicado);
                return;
            }

            obterLista().push(valor);
            removerExclusao(config.colecao, normalizarNomeAlimento(valor));
            normalizar();
            config.aoAdicionar?.(valor);
            config.marcarConfiguracoes?.();
            persistir();
            config.aposAdicionar?.(valor);
            input.value = '';
            render();
        }

        function editar(itemAtual) {
            if (!config.permiteEdicao) return;

            const bruto = raiz.prompt(config.mensagens.promptEdicao || 'Novo nome:', itemAtual);
            if (!bruto) return;

            const novo = String(bruto).trim();
            if (!novo || novo === itemAtual) return;

            if (existeDuplicado(novo, itemAtual)) {
                avisar(config.mensagens.duplicado);
                return;
            }

            registrarExclusao(config.colecao, normalizarNomeAlimento(itemAtual));
            removerExclusao(config.colecao, normalizarNomeAlimento(novo));
            if (config.colecaoCor) {
                renomearCorCustomizada(config.colecaoCor, itemAtual, novo);
            }

            app[config.colecao] = obterLista().map(item => item === itemAtual ? novo : item);
            config.aoEditar?.(itemAtual, novo);
            normalizar();
            config.marcarConfiguracoes?.();
            persistir();
            config.aposEditar?.(itemAtual, novo);
            render();
        }

        function remover(item) {
            const emUso = typeof config.estaEmUso === 'function' && config.estaEmUso(item);
            const mensagem = emUso && config.mensagemUsado
                ? config.mensagemUsado(item)
                : (config.mensagemRemover ? config.mensagemRemover(item) : `Remover "${item}"?`);

            if (!confirmar(mensagem)) return;

            registrarExclusao(config.colecao, normalizarNomeAlimento(item));
            if (config.colecaoCor) {
                removerCorCustomizada(config.colecaoCor, item);
            }

            app[config.colecao] = obterLista().filter(valor => valor !== item);
            config.aoRemover?.(item);
            config.marcarConfiguracoes?.();
            persistir();
            config.aposRemover?.(item);
            render();
        }

        function criarBotao(classe, rotulo, acao, item) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = classe;
            botao.textContent = rotulo;
            botao.dataset.acao = acao;
            botao.dataset.item = item;
            return botao;
        }

        function ligarDelegacao(container) {
            if (container.dataset.gerenciadorLigado === 'true') return;

            container.addEventListener('click', evento => {
                const botao = evento.target.closest('button[data-acao][data-item]');
                if (!botao || !container.contains(botao)) return;

                const item = botao.dataset.item;
                if (botao.dataset.acao === 'editar') {
                    editar(item);
                } else if (botao.dataset.acao === 'remover') {
                    remover(item);
                }
            });

            container.dataset.gerenciadorLigado = 'true';
        }

        function render() {
            const container = document.getElementById(config.containerId);
            if (!container) return;

            normalizar();
            container.innerHTML = '';

            const itens = obterLista();
            if (!itens.length) {
                const vazio = document.createElement('div');
                vazio.className = 'sem-resultados';
                vazio.textContent = config.mensagens.vazioLista;
                container.appendChild(vazio);
                ligarDelegacao(container);
                return;
            }

            itens.forEach((item, indice) => {
                const linha = document.createElement('div');
                linha.className = 'item-gerenciavel';

                const nome = document.createElement('span');
                nome.className = 'nome-gerenciavel';
                nome.innerHTML = config.renderNome
                    ? config.renderNome(item)
                    : escaparHtml(item);

                const acoes = document.createElement('div');
                acoes.className = 'acoes-gerenciavel';
                if (config.renderControles) {
                    acoes.innerHTML = config.renderControles(item, indice, itens.length);
                }

                if (config.permiteEdicao) {
                    acoes.appendChild(criarBotao('btn-editar', 'Editar', 'editar', item));
                }
                acoes.appendChild(criarBotao('btn-deletar', 'Remover', 'remover', item));

                linha.appendChild(nome);
                linha.appendChild(acoes);
                container.appendChild(linha);
            });

            ligarDelegacao(container);
        }
    }

    raiz.GerenciadorListas = { criar };
})(typeof window !== 'undefined' ? window : globalThis);
