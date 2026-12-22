/* ==================== OBJETO PRINCIPAL DA APP ====================
   Centraliza todo o estado da aplicacao */

// Datas, normalizacao, armazenamento e mesclagem vivem em um modulo puro
// (js/nucleo-cardapio.js) para poderem ser testados sem o navegador.
const {
    COLECOES_SYNC,
    DIAS_SEMANA,
    normalizarNomeAlimento,
    escaparHtml,
    normalizarCorHex,
    normalizarCoresTiposCategorias,
    normalizarListaTextoConfiguravel,
    normalizarPeriodoContagem,
    obterRotuloTipoContagem,
    obterGrupoPlanoContagem,
    obterItensBaseContagem: obterItensBaseContagemNucleo,
    contarItensNoPeriodo: contarItensNoPeriodoNucleo,
    filtrarItensContagem: filtrarItensContagemNucleo,
    ordenarItensContagem: ordenarItensContagemNucleo,
    separarItensContagemPorTipo: separarItensContagemPorTipoNucleo,
    agruparItensContagemPorCategoria: agruparItensContagemPorCategoriaNucleo,
    resumirPainelContagem: resumirPainelContagemNucleo,
    listarOcorrenciasItemContagem: listarOcorrenciasItemContagemNucleo,
    formatarDataChave,
    criarDataLocal,
    obterIndiceSemanaSegunda,
    obterNumeroSemana,
    normalizarDiaSemana,
    normalizarGrupoPlanejamento,
    obterTimestamp,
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
    mesclarDadosCardapio,
    aplicarExclusoesRelacionadas,
} = window.NucleoCardapio;

const app = {
    // Array de alimentos
    alimentos: [],

    // Array de receitas
    receitas: [],

    // Array de refeicoes compostas por receitas e/ou alimentos
    refeicoes: [],

    // Array de planejamentos
    planejamentos: [],

    // Agenda de receitas: receitas marcadas por mes e ano (independente do planejamento)
    agendaReceitas: [],

    // Planejamentos separados que compartilham os mesmos cadastros
    planejamentosGrupos: [
        { id: 'simplificado', nome: 'Simplificado' },
        { id: 'adulto', nome: 'Adulto' },
        { id: 'bebe', nome: 'Beb\u00ea' },
    ],
    planejamentoAtivo: localStorage.getItem('cardapio_planejamento_ativo') || 'adulto',

    // Array de historico de consumo
    historico: [],

    // Estado da area independente de registros
    registrosModo: 'tabela',
    registrosAno: new Date().getFullYear(),
    registrosMes: new Date().getMonth(),
    registroItemAtual: null,

    // Preferencias e estado visual da contagem de itens
    contagemUi: {
        agrupamento: 'categoria',
        ordenacao: 'vezes',
        grupo: '',
        categoriasRecolhidas: new Set(),
        preferenciasCarregadas: false,
        filtrosAbertosMobile: false,
        periodoAberto: false,
        periodoAnoBase: new Date().getFullYear(),
        eventosPeriodoConfigurados: false,
        consultaAtual: null,
    },

    // Tipos de refeicao customizaveis
    tiposRefeicao: ['Café da Manhã', 'Almoço', 'Lanche', 'Jantar', 'Ceia'],

    // Tipos de uso exclusivos da visao mensal
    tiposUso: ['Café da Manhã', 'Almoço', 'Lanche', 'Jantar', 'Ceia'],

    // Categorias customizaveis de receitas
    categorias: ['Proteínas', 'Acompanhamentos', 'Prato Único', 'Legumes', 'Saladas', 'Lanches', 'Cremes e Sopas', 'Caldas e Molhos', 'Doces e Sobremesas', 'Bolos e Tortas', 'Bolachas e Biscoitos', 'Pães e Massas', 'Bebidas'],

    // Categorias customizaveis de refeicoes compostas
    categoriasRefeicoes: ['Refeição Principal', 'Lanche', 'Acompanhamento', 'Sobremesa'],

    // Categorias customizaveis de alimentos
    categoriasAlimentos: ['Fruta', 'Legume', 'Verdura', 'Proteina', 'Carboidrato', 'Laticinio', 'Bebida', 'Tempero', 'Grao', 'Oleaginosa'],

    // Cores customizaveis de tipos, categorias e tags
    coresTiposCategorias: {
        tiposRefeicao: {},
        tiposUso: {},
        categorias: {},
        categoriasRefeicoes: {},
        categoriasAlimentos: {},
        tags: {},
    },
    configuracoesAtualizadasEm: null,

    // Tags customizaveis de receitas
    tags: ['bebê', 'sem glúten', 'sem lactose', 'dia a dia'],

    // Data/semana atual
    dataCurrent: new Date(),
    semanaAtual: obterNumeroSemana(new Date()),
    mesAtual: new Date().getMonth(),
    anoAtual: new Date().getFullYear(),

    // Supabase
    supabase: null,
    supabaseOnline: false,
    usuarioSupabase: null,
    supabaseStatus: 'offline',
    supabaseMensagem: 'Nuvem desconectada',
    salvandoRemoto: false,
    salvarRemotoPendente: false,
    canalSupabase: null,
    sincronizacaoAgendada: null,
    recebendoAtualizacaoRemota: false,
    modoRecuperacaoSenha: false,
    eventosAuthRegistrados: false,
    tokensRecuperacao: null,
    atualizadoEm: null,
    syncMeta: {
        deletados: {},
    },
};

/* ==================== INICIALIZACAO ====================
   Carrega dados e renderiza interface */

async function inicializar() {
    console.log('Inicializando app de cardapio...');

    // Os formularios devem funcionar mesmo se a nuvem estiver lenta ou indisponivel.
    configurarEventosFormularios();
    configurarEventosNuvem();
    aplicarEstadoSidebar();
    configurarFechamentoSidebarMobile();
    configurarSelecaoItemPlanejamento();

    // Carregar dados locais primeiro; a nuvem entra depois se houver conta conectada.
    configurarSupabase();
    await carregarDados();
    const sessaoNuvemPromise = inicializarSessaoNuvem().catch(error => {
        console.error('Falha ao iniciar a nuvem em segundo plano:', error);
        return false;
    });

    // A tela principal vem antes dos filtros: uma falha secundaria nunca pode
    // deixar o aplicativo vazio ate o usuario clicar no status da nuvem.
    atualizarControlePlanejamentoAtivo();
    mostrarVisao('diaria');

    const etapasSecundarias = [
        ['tipos de refeicao', atualizarSelectTipos],
        ['categorias', normalizarCategorias],
        ['seletor de categorias', atualizarSelectCategorias],
        ['filtro de categorias', atualizarFiltroCategoria],
        ['tipos de uso', normalizarTiposUso],
        ['categorias de refeicoes', normalizarCategoriasRefeicoes],
        ['seletor de refeicoes', atualizarSelectCategoriasRefeicao],
        ['filtro de refeicoes', atualizarFiltroCategoriaRefeicao],
        ['tags', normalizarTags],
        ['seletor de tags', atualizarSelectTags],
        ['categorias de alimentos', normalizarCategoriasAlimentos],
        ['seletor de alimentos', atualizarSelectCategoriasAlimentos],
    ];
    etapasSecundarias.forEach(([nome, etapa]) => executarEtapaInicializacao(nome, etapa));

    const btnCategorias = document.getElementById('btn-categorias');
    if (btnCategorias) {
        btnCategorias.addEventListener('click', abrirCategorias);
    }

    const btnTags = document.getElementById('btn-tags');
    if (btnTags) {
        btnTags.addEventListener('click', abrirTags);
    }

    // A sincronizacao comecou em segundo plano e nao bloqueou a montagem da tela.
    await sessaoNuvemPromise;
    console.log('App inicializada!');
}

function executarEtapaInicializacao(nome, etapa) {
    try {
        etapa();
        return true;
    } catch (error) {
        console.error(`Falha ao preparar ${nome}:`, error);
        return false;
    }
}

function configurarEventosFormularios() {
    [
        ['form-receita', salvarReceita],
        ['form-registro', salvarRegistro],
        ['form-refeicao', salvarRefeicao],
    ].forEach(([id, acao]) => {
        const formulario = document.getElementById(id);
        if (!formulario || formulario.dataset.eventoConfigurado === 'true') return;
        formulario.addEventListener('submit', acao);
        formulario.dataset.eventoConfigurado = 'true';
    });
}

/* ==================== ARMAZENAMENTO ====================
   Salvar e carregar dados do localStorage */

/* ==================== NAVEGACAO: TROCAR VISAO ====================
   Mostrar/esconder visoes principais */

function configurarSupabase() {
    const config = window.CARDAPIO_SUPABASE;
    const sdkDisponivel = window.supabase && typeof window.supabase.createClient === 'function';
    const supabaseUrl = limparUrlSupabase(config?.url || '');

    if (!config || !supabaseUrl || !config.anonKey) {
        app.supabaseOnline = false;
        app.supabaseStatus = 'offline';
        app.supabaseMensagem = 'Nuvem não configurada';
        atualizarStatusNuvem();
        console.log('Supabase nao configurado. Usando localStorage.');
        return false;
    }

    if (!sdkDisponivel) {
        app.supabaseOnline = false;
        app.supabaseStatus = 'offline';
        app.supabaseMensagem = 'SDK da nuvem carregando';
        atualizarStatusNuvem();
        console.log('SDK do Supabase indisponivel no momento.');
        return false;
    }

    if (app.supabase) {
        return true;
    }

    app.supabase = window.supabase.createClient(supabaseUrl, config.anonKey, {
        auth: {
            detectSessionInUrl: true,
            persistSession: true,
            autoRefreshToken: true,
        },
    });
    registrarEventosAutenticacaoSupabase();
    atualizarStatusNuvem('offline', 'Salvo neste aparelho');
    detectarRecuperacaoSenhaNaUrl();
    console.log('Supabase configurado.');
    return true;
}

function limparUrlSupabase(url) {
    return String(url)
        .trim()
        .replace(/\/rest\/v1\/?$/i, '')
        .replace(/\/+$/, '');
}

/* ==================== RECUPERACAO DE SENHA ====================
   O link enviado pelo Supabase ja autentica o usuario (o token vem no
   hash da URL). Por isso precisamos detectar `type=recovery` e abrir a
   tela de nova senha em vez de tratar como um login comum. */

function lerParametrosAuthDaUrl() {
    const hash = window.location.hash || '';
    if (hash.length < 2) return null;

    try {
        return new URLSearchParams(hash.replace(/^#/, ''));
    } catch (erro) {
        return null;
    }
}

function limparParametrosAuthDaUrl() {
    if (!window.location.hash) return;

    // Usa href em vez de origin+pathname para tambem funcionar quando o app
    // e aberto direto do disco (file://), onde location.origin e "null".
    const urlLimpa = window.location.href.split('#')[0];
    window.history.replaceState({}, document.title, urlLimpa);
}

function registrarEventosAutenticacaoSupabase() {
    if (!app.supabase || app.eventosAuthRegistrados) return;
    app.eventosAuthRegistrados = true;

    // Precisa ser registrado antes de qualquer getSession() para nao perder
    // o evento disparado ao abrir o link de recuperacao.
    app.supabase.auth.onAuthStateChange((evento, sessao) => {
        if (evento === 'PASSWORD_RECOVERY') {
            if (sessao?.access_token && sessao?.refresh_token) {
                app.tokensRecuperacao = {
                    access_token: sessao.access_token,
                    refresh_token: sessao.refresh_token,
                };
            }
            ativarModoRecuperacaoSenha(sessao?.user || null);
        }
    });
}

function detectarRecuperacaoSenhaNaUrl() {
    const params = lerParametrosAuthDaUrl();
    if (!params) return false;

    const mensagemErro = params.get('error_description') || params.get('error_code') || params.get('error');
    if (mensagemErro) {
        atualizarStatusNuvem('erro', decodificarMensagemUrl(mensagemErro));
        limparParametrosAuthDaUrl();
        return false;
    }

    if (params.get('type') !== 'recovery') return false;

    // Guarda os tokens antes que o SDK limpe o hash da URL. Se o SDK nao
    // conseguir montar a sessao sozinho, ainda podemos usar setSession().
    app.tokensRecuperacao = {
        access_token: params.get('access_token') || '',
        refresh_token: params.get('refresh_token') || '',
    };

    ativarModoRecuperacaoSenha(null);
    return true;
}

function decodificarMensagemUrl(valor) {
    const texto = String(valor || '').replace(/\+/g, ' ');
    try {
        return decodeURIComponent(texto);
    } catch (erro) {
        return texto;
    }
}

async function garantirSessaoRecuperacao() {
    if (!app.supabase) return null;

    const resultado = await comTimeout(app.supabase.auth.getSession(), 10000);
    if (resultado?.data?.session) return resultado.data.session;

    const tokens = app.tokensRecuperacao;
    if (!tokens?.access_token || !tokens?.refresh_token) return null;

    // Alguns cenarios (aba reaberta, bloqueio de storage, falha ao validar o
    // token na primeira carga) deixam o SDK sem sessao. Recuperamos direto
    // com os tokens do link.
    const dadosSessao = await comTimeout(app.supabase.auth.setSession({
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
    }), 10000);

    if (!dadosSessao || dadosSessao.error || !dadosSessao.data?.session) {
        console.warn('Nao foi possivel restabelecer a sessao de recuperacao:', dadosSessao?.error?.message || 'sem sessao');
        return null;
    }

    return dadosSessao.data.session;
}

function comTimeout(promessa, milissegundos) {
    return Promise.race([
        promessa.catch((erro) => ({ error: erro })),
        new Promise((resolver) => setTimeout(() => resolver(null), milissegundos)),
    ]);
}

function encerrarModoRecuperacaoPorLinkInvalido() {
    app.modoRecuperacaoSenha = false;
    app.tokensRecuperacao = null;
    app.usuarioSupabase = null;
    app.supabaseOnline = false;
    atualizarUINuvem(null);
    atualizarStatusNuvem('erro', 'Link de recuperacao expirado ou invalido. Informe seu email e clique em "Esqueci minha senha" para receber outro.');
}

function ativarModoRecuperacaoSenha(usuario = null) {
    const jaEstavaEmRecuperacao = app.modoRecuperacaoSenha;
    app.modoRecuperacaoSenha = true;
    if (usuario) app.usuarioSupabase = usuario;

    const email = app.usuarioSupabase?.email || '';
    const info = document.getElementById('nuvem-recuperacao-info');
    if (info) {
        info.textContent = email
            ? `Defina uma nova senha para ${email}.`
            : 'Defina sua nova senha para concluir a recuperacao.';
    }

    atualizarUINuvem(app.usuarioSupabase);
    atualizarStatusNuvem('conectando', 'Defina uma nova senha para concluir a recuperacao');

    const painel = document.getElementById('painel-nuvem');
    if (painel) painel.style.display = 'grid';
    document.getElementById('btn-conectar-nuvem')?.setAttribute('aria-expanded', 'true');

    const campoSenha = document.getElementById('nuvem-nova-senha');
    const campoConfirmacao = document.getElementById('nuvem-confirmar-senha');

    // Nao apaga o que o usuario ja digitou se o modo apenas for revalidado.
    if (campoSenha && !jaEstavaEmRecuperacao) {
        campoSenha.value = '';
        if (campoConfirmacao) campoConfirmacao.value = '';
        campoSenha.focus();
    }
}

async function solicitarRecuperacaoSenha() {
    if (!configurarSupabase()) return false;

    const email = document.getElementById('nuvem-email')?.value?.trim();
    if (!email) {
        atualizarStatusNuvem('erro', 'Informe o email para receber o link de recuperacao.');
        document.getElementById('nuvem-email')?.focus();
        return false;
    }

    atualizarStatusNuvem('conectando', 'Enviando link de recuperacao...');
    const opcoes = {};
    const urlRedirect = obterUrlRedirectNuvem();
    if (urlRedirect) opcoes.redirectTo = urlRedirect;

    const { error } = await app.supabase.auth.resetPasswordForEmail(email, opcoes);

    if (error) {
        atualizarStatusNuvem('erro', error.message);
        return false;
    }

    atualizarStatusNuvem('online', 'Link enviado. Confira seu email para definir a nova senha.');
    mostrarAvisoTemporario('Link de recuperacao enviado para o seu email.');
    return true;
}

async function salvarNovaSenhaNuvem() {
    if (!configurarSupabase()) return false;

    const senha = document.getElementById('nuvem-nova-senha')?.value || '';
    const confirmacao = document.getElementById('nuvem-confirmar-senha')?.value || '';

    if (senha.length < 6) {
        atualizarStatusNuvem('erro', 'A senha precisa ter pelo menos 6 caracteres.');
        document.getElementById('nuvem-nova-senha')?.focus();
        return false;
    }

    if (senha !== confirmacao) {
        atualizarStatusNuvem('erro', 'As senhas nao coincidem.');
        document.getElementById('nuvem-confirmar-senha')?.focus();
        return false;
    }

    atualizarStatusNuvem('salvando', 'Salvando nova senha...');

    const sessao = await garantirSessaoRecuperacao();
    if (!sessao) {
        encerrarModoRecuperacaoPorLinkInvalido();
        return false;
    }

    const resultado = await comTimeout(app.supabase.auth.updateUser({ password: senha }), 20000);

    if (!resultado) {
        atualizarStatusNuvem('erro', 'Tempo esgotado ao salvar a senha. Tente novamente.');
        return false;
    }

    const { error } = resultado;

    if (error) {
        if (/session/i.test(error.message)) {
            encerrarModoRecuperacaoPorLinkInvalido();
            return false;
        }
        atualizarStatusNuvem('erro', error.message);
        return false;
    }

    app.modoRecuperacaoSenha = false;
    app.tokensRecuperacao = null;
    document.getElementById('nuvem-nova-senha').value = '';
    document.getElementById('nuvem-confirmar-senha').value = '';
    limparParametrosAuthDaUrl();

    app.usuarioSupabase = resultado.data?.user || sessao.user || app.usuarioSupabase;
    app.supabaseOnline = Boolean(app.usuarioSupabase);
    atualizarUINuvem(app.usuarioSupabase);

    if (app.usuarioSupabase) {
        await baixarDadosSupabase({ silencioso: true });
        iniciarAssinaturaSupabase();
    }

    atualizarStatusNuvem('online', 'Senha atualizada. Voce ja esta conectado.');
    mostrarAvisoTemporario('Senha atualizada com sucesso!');
    return true;
}

async function cancelarRecuperacaoSenha() {
    app.modoRecuperacaoSenha = false;
    app.tokensRecuperacao = null;
    document.getElementById('nuvem-nova-senha').value = '';
    document.getElementById('nuvem-confirmar-senha').value = '';
    limparParametrosAuthDaUrl();

    // Nao encerra a sessao aqui: se o usuario ja estava conectado antes do
    // link, ele continua conectado (antes o "Cancelar" deslogava a conta).
    const resultado = await comTimeout(app.supabase.auth.getSession(), 8000);
    app.usuarioSupabase = resultado?.data?.session?.user || null;
    app.supabaseOnline = Boolean(app.usuarioSupabase);
    atualizarUINuvem(app.usuarioSupabase);

    if (app.usuarioSupabase) {
        iniciarAssinaturaSupabase();
        atualizarStatusNuvem('online', 'Recuperacao cancelada. Voce continua conectado.');
        return;
    }

    atualizarStatusNuvem('offline', 'Recuperacao cancelada. Entre com sua senha.');
}

function atualizarStatusNuvem(status = app.supabaseStatus, mensagem = app.supabaseMensagem) {
    app.supabaseStatus = status;
    app.supabaseMensagem = mensagem;

    const indicador = document.getElementById('status-nuvem-indicador');
    const texto = document.getElementById('status-nuvem-texto');
    const botao = document.getElementById('btn-conectar-nuvem');
    const statusPainel = document.getElementById('nuvem-status');

    if (statusPainel) {
        statusPainel.textContent = mensagem;
        statusPainel.className = `texto-ajuda ${status}`.trim();
    }

    if (!indicador || !texto || !botao) {
        return;
    }

    indicador.className = `status-indicador status-${status}`;
    texto.textContent = mensagem;
    botao.dataset.status = status;
}

async function conectarNuvem() {
    const conectado = configurarSupabase();
    if (!conectado) {
        atualizarStatusNuvem(app.supabaseStatus, app.supabaseMensagem);
        return;
    }

    await inicializarSessaoNuvem();
}

function configurarEventosNuvem() {
    const eventos = [
        ['nuvem-entrar', entrarNuvem],
        ['nuvem-criar-conta', criarContaNuvem],
        ['nuvem-esqueci-senha', solicitarRecuperacaoSenha],
        ['nuvem-salvar-senha', salvarNovaSenhaNuvem],
        ['nuvem-cancelar-recuperacao', cancelarRecuperacaoSenha],
        ['nuvem-sair', sairNuvem],
        ['nuvem-sincronizar', sincronizarSupabase],
        ['nuvem-baixar', () => baixarDadosSupabase()],
        ['nuvem-enviar', () => enviarDadosSupabase()],
    ];

    eventos.forEach(([id, acao]) => {
        const botao = document.getElementById(id);
        if (!botao || botao.dataset.eventoConfigurado === 'true') return;
        botao.addEventListener('click', () => {
            // Acoes da nuvem sao assincronas: sem o catch, uma falha ficava
            // apenas como promessa rejeitada e o usuario nao via nada.
            Promise.resolve()
                .then(acao)
                .catch(error => {
                    console.error(`Erro na acao da nuvem (${id}):`, error);
                    atualizarStatusNuvem('erro', error?.message || 'Falha na conexao com a nuvem');
                });
        });
        botao.dataset.eventoConfigurado = 'true';
    });

    ['nuvem-nova-senha', 'nuvem-confirmar-senha'].forEach((id) => {
        const campo = document.getElementById(id);
        if (!campo || campo.dataset.eventoConfigurado === 'true') return;
        campo.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter') salvarNovaSenhaNuvem();
        });
        campo.dataset.eventoConfigurado = 'true';
    });
}

async function inicializarSessaoNuvem() {
    if (!app.supabase) {
        atualizarUINuvem(null);
        return false;
    }

    // O link de recuperacao cria uma sessao valida. Nesse caso NAO tratamos
    // como login: apenas mantemos a sessao para permitir updateUser().
    if (app.modoRecuperacaoSenha) {
        atualizarStatusNuvem('conectando', 'Validando link de recuperacao...');
        const sessao = await garantirSessaoRecuperacao();
        app.usuarioSupabase = sessao?.user || null;
        limparParametrosAuthDaUrl();

        if (!sessao) {
            encerrarModoRecuperacaoPorLinkInvalido();
            return false;
        }

        app.supabaseOnline = false;
        ativarModoRecuperacaoSenha(app.usuarioSupabase);
        return false;
    }

    atualizarStatusNuvem('conectando', 'Verificando conta na nuvem...');
    const { data, error } = await app.supabase.auth.getSession();

    if (error) {
        app.usuarioSupabase = null;
        app.supabaseOnline = false;
        atualizarUINuvem(null);
        atualizarStatusNuvem('erro', error.message);
        return false;
    }

    app.usuarioSupabase = data.session?.user || null;
    app.supabaseOnline = Boolean(app.usuarioSupabase);
    atualizarUINuvem(app.usuarioSupabase);

    if (!app.usuarioSupabase) {
        atualizarStatusNuvem('offline', 'Salvo neste aparelho');
        return false;
    }

    await baixarDadosSupabase({ silencioso: true });
    iniciarAssinaturaSupabase();
    atualizarStatusNuvem('online', 'Nuvem conectada');
    return true;
}

function atualizarUINuvem(usuario) {
    const login = document.getElementById('nuvem-login');
    const logado = document.getElementById('nuvem-logado');
    const recuperacao = document.getElementById('nuvem-recuperacao');
    const usuarioEl = document.getElementById('nuvem-usuario');
    const emRecuperacao = Boolean(app.modoRecuperacaoSenha);

    if (login) login.style.display = emRecuperacao || usuario ? 'none' : 'grid';
    if (logado) logado.style.display = !emRecuperacao && usuario ? 'grid' : 'none';
    if (recuperacao) recuperacao.style.display = emRecuperacao ? 'grid' : 'none';
    if (usuarioEl) usuarioEl.textContent = usuario ? `Conectado como ${usuario.email}` : '';
}

function alternarPainelNuvem(forcarAbrir = null) {
    const painel = document.getElementById('painel-nuvem');
    if (!painel) return;

    const abrir = forcarAbrir === null ? painel.style.display === 'none' : Boolean(forcarAbrir);
    painel.style.display = abrir ? 'grid' : 'none';
    document.getElementById('btn-conectar-nuvem')?.setAttribute('aria-expanded', String(abrir));

    if (abrir) conectarNuvem();
}

function fecharPainelNuvem() {
    const painel = document.getElementById('painel-nuvem');
    if (painel) painel.style.display = 'none';
    document.getElementById('btn-conectar-nuvem')?.setAttribute('aria-expanded', 'false');
}

function obterCredenciaisNuvem() {
    const email = document.getElementById('nuvem-email')?.value?.trim();
    const password = document.getElementById('nuvem-senha')?.value || '';

    if (!email || !password) {
        alert('Preencha email e senha.');
        return null;
    }

    return { email, password };
}

function obterUrlRedirectNuvem() {
    // O Supabase so aceita redirecionamentos http/https. Quando o app e aberto
    // direto do disco (file://), deixamos o Supabase usar a Site URL do projeto.
    if (window.location.protocol === 'file:') return undefined;

    // Sempre o endereco atual, sem hash nem query: e esse valor que precisa
    // estar em Authentication > URL Configuration > Redirect URLs.
    return window.location.href.split('#')[0].split('?')[0];
}

async function entrarNuvem() {
    if (!configurarSupabase()) return;

    const credenciais = obterCredenciaisNuvem();
    if (!credenciais) return;

    atualizarStatusNuvem('conectando', 'Entrando na nuvem...');
    const { data, error } = await app.supabase.auth.signInWithPassword(credenciais);

    if (error) {
        atualizarStatusNuvem('erro', error.message);
        return false;
    }

    app.usuarioSupabase = data.session?.user || data.user;
    app.supabaseOnline = Boolean(app.usuarioSupabase);
    app.modoRecuperacaoSenha = false;
    atualizarUINuvem(app.usuarioSupabase);
    await baixarDadosSupabase();
    iniciarAssinaturaSupabase();
    return true;
}

async function criarContaNuvem() {
    if (!configurarSupabase()) return;

    const credenciais = obterCredenciaisNuvem();
    if (!credenciais) return;

    atualizarStatusNuvem('conectando', 'Criando conta...');
    const { data, error } = await app.supabase.auth.signUp({
        email: credenciais.email,
        password: credenciais.password,
        options: {
            emailRedirectTo: obterUrlRedirectNuvem(),
        },
    });

    if (error) {
        atualizarStatusNuvem('erro', error.message);
        return false;
    }

    if (!data.session) {
        atualizarStatusNuvem('online', 'Conta criada. Confirme o email e depois entre.');
        return true;
    }

    app.usuarioSupabase = data.session.user;
    app.supabaseOnline = true;
    atualizarUINuvem(app.usuarioSupabase);
    await enviarDadosSupabase({ silencioso: true });
    iniciarAssinaturaSupabase();
    atualizarStatusNuvem('online', 'Conta criada e sincronizada');
    return true;
}

async function sairNuvem() {
    if (!app.supabase) return;

    encerrarAssinaturaSupabase();
    await app.supabase.auth.signOut();
    app.modoRecuperacaoSenha = false;
    app.usuarioSupabase = null;
    app.supabaseOnline = false;
    atualizarUINuvem(null);
    atualizarStatusNuvem('offline', 'Nuvem desconectada');
}

async function sincronizarSupabase() {
    if (!app.supabase || !app.usuarioSupabase) {
        atualizarStatusNuvem('erro', 'Entre na conta antes de sincronizar');
        return false;
    }

    atualizarStatusNuvem('salvando', 'Sincronizando...');
    await baixarDadosSupabase({ silencioso: true });
    const enviou = await enviarDadosSupabase({ silencioso: true, mesclarAntes: false });

    if (enviou) {
        atualizarStatusNuvem('online', 'Sincronizado com a nuvem');
    }

    return enviou;
}

async function baixarDadosSupabase({ silencioso = false } = {}) {
    if (!app.supabase || !app.usuarioSupabase) {
        atualizarStatusNuvem('erro', 'Entre na conta antes de baixar');
        return false;
    }

    if (!silencioso) atualizarStatusNuvem('conectando', 'Baixando dados da nuvem...');

    try {
        const dadosLocais = obterSnapshotDadosApp();
        const dadosRemotos = await carregarDadosSupabase();

        if (dadosRemotos) {
            const dadosMesclados = mesclarDadosCardapio(dadosLocais, dadosRemotos);
            aplicarDados(dadosMesclados);
            marcarDadosAlterados();
            salvarDadosLocais();
            renderizarTudoAposSync();
            await enviarDadosSupabase({ silencioso: true, mesclarAntes: false });
            if (!silencioso) atualizarStatusNuvem('online', 'Dados mesclados com a nuvem');
            return true;
        }

        await enviarDadosSupabase({ silencioso: true, mesclarAntes: false });
        if (!silencioso) atualizarStatusNuvem('online', 'Nuvem iniciada com os dados locais');
        return true;
    } catch (error) {
        app.salvandoRemoto = false;
        atualizarStatusNuvem('erro', 'Dados locais disponiveis; nuvem indisponivel');
        console.error('Erro ao baixar do Supabase:', error);
        return false;
    }
}

function aplicarEstadoSidebar() {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const telaPequena = window.matchMedia('(max-width: 680px)').matches;
    const sidebarOculta = telaPequena || localStorage.getItem('cardapio-sidebar-oculta') === 'true';
    appEl.classList.toggle('sidebar-oculta', sidebarOculta);
    atualizarBotoesSidebar(sidebarOculta);
}

function atualizarBotoesSidebar(sidebarOculta) {
    const btnOcultar = document.querySelector('.btn-sidebar-toggle');
    const btnMostrar = document.getElementById('btn-expandir-sidebar');

    if (btnOcultar) {
        btnOcultar.setAttribute('aria-label', sidebarOculta ? 'Mostrar barra lateral' : 'Ocultar barra lateral');
        btnOcultar.setAttribute('title', sidebarOculta ? 'Mostrar barra lateral' : 'Ocultar barra lateral');
    }

    if (btnMostrar) {
        btnMostrar.setAttribute('aria-expanded', String(!sidebarOculta));
    }
}

function telaMobileSidebar() {
    return window.matchMedia('(max-width: 680px)').matches;
}

function sidebarAbertaMobile() {
    const appEl = document.getElementById('app');
    return Boolean(appEl && telaMobileSidebar() && !appEl.classList.contains('sidebar-oculta'));
}

function fecharSidebarMobile() {
    const appEl = document.getElementById('app');
    if (!appEl || !sidebarAbertaMobile()) return;

    appEl.classList.add('sidebar-oculta');
    localStorage.setItem('cardapio-sidebar-oculta', 'true');
    atualizarBotoesSidebar(true);
}

function configurarFechamentoSidebarMobile() {
    if (document.body.dataset.fechamentoSidebarMobile === 'true') return;
    document.body.dataset.fechamentoSidebarMobile = 'true';

    const toqueForaSidebar = (alvo) => {
        const sidebar = document.querySelector('.header.sidebar');
        const botaoAbrir = document.getElementById('btn-expandir-sidebar');

        return sidebarAbertaMobile() &&
            !sidebar?.contains(alvo) &&
            !botaoAbrir?.contains(alvo);
    };

    document.addEventListener('pointerdown', (evento) => {
        if (toqueForaSidebar(evento.target)) {
            fecharSidebarMobile();
        }
    });

    document.addEventListener('touchmove', (evento) => {
        if (toqueForaSidebar(evento.target)) {
            fecharSidebarMobile();
        }
    }, { passive: true });
}

function alternarSidebar() {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const sidebarOculta = !appEl.classList.contains('sidebar-oculta');
    appEl.classList.toggle('sidebar-oculta', sidebarOculta);
    localStorage.setItem('cardapio-sidebar-oculta', String(sidebarOculta));
    atualizarBotoesSidebar(sidebarOculta);
}

function dadosLocaisMaisRecentesQueNuvem(dadosRemotos) {
    const local = obterTimestamp(app.atualizadoEm);
    const remoto = obterTimestamp(dadosRemotos?.atualizadoEm);

    if (!local) return false;
    if (!remoto) return true;

    return local > remoto;
}

function obterSnapshotDadosApp() {
    return {
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        agendaReceitas: app.agendaReceitas,
        historico: app.historico,
        tiposRefeicao: app.tiposRefeicao,
        tiposUso: app.tiposUso,
        categorias: app.categorias,
        categoriasRefeicoes: app.categoriasRefeicoes,
        categoriasAlimentos: app.categoriasAlimentos,
        coresTiposCategorias: app.coresTiposCategorias,
        configuracoesAtualizadasEm: app.configuracoesAtualizadasEm,
        tags: app.tags,
        atualizadoEm: app.atualizadoEm,
        syncMeta: obterSyncMetaAtual(),
    };
}

function obterSyncMetaAtual() {
    const meta = normalizarSyncMeta(app.syncMeta);
    meta.coresTiposCategorias = normalizarCoresTiposCategorias(app.coresTiposCategorias, meta.coresTiposCategorias);
    meta.configuracoesAtualizadasEm = app.configuracoesAtualizadasEm || meta.configuracoesAtualizadasEm || app.atualizadoEm || null;
    app.syncMeta = meta;
    return meta;
}

function registrarExclusao(colecao, chave, data = new Date().toISOString()) {
    if (!colecao || !chave) return;
    app.syncMeta = normalizarSyncMeta(app.syncMeta);
    app.syncMeta.deletados[colecao][String(chave)] = data;
}

function removerExclusao(colecao, chave) {
    if (!colecao || !chave) return;
    app.syncMeta = normalizarSyncMeta(app.syncMeta);
    delete app.syncMeta.deletados[colecao][String(chave)];
}

async function enviarDadosSupabase({ silencioso = false, mesclarAntes = false } = {}) {
    if (!app.supabase || !app.usuarioSupabase) {
        atualizarStatusNuvem('erro', 'Entre na conta antes de enviar');
        return false;
    }

    if (mesclarAntes) {
        await baixarDadosSupabase({ silencioso: true });
    }

    if (!silencioso) atualizarStatusNuvem('salvando', 'Enviando dados para a nuvem...');
    await salvarDadosSupabase();

    if (app.supabaseOnline) {
        if (!silencioso) atualizarStatusNuvem('online', 'Dados enviados para a nuvem');
        return true;
    }

    return false;
}

function iniciarAssinaturaSupabase() {
    if (!app.supabase || !app.usuarioSupabase || app.canalSupabase) return;

    const config = window.CARDAPIO_SUPABASE;
    app.canalSupabase = app.supabase
        .channel(`cardapio-${app.usuarioSupabase.id}-${config.recordId}`)
        .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: config.table,
            filter: `user_id=eq.${app.usuarioSupabase.id}`,
        }, async (evento) => {
            const registro = evento.new;
            if (!registro || registro.id !== config.recordId || app.recebendoAtualizacaoRemota) return;

            try {
                app.recebendoAtualizacaoRemota = true;
                const dadosRemotos = converterRegistroSupabase(registro);
                const dadosMesclados = mesclarDadosCardapio(obterSnapshotDadosApp(), dadosRemotos);
                aplicarDados(dadosMesclados);
                salvarDadosLocais();
                renderizarTudoAposSync();
                atualizarStatusNuvem('online', 'Atualizado pela nuvem');
            } catch (error) {
                console.error('Erro ao receber atualizacao da nuvem:', error);
            } finally {
                app.recebendoAtualizacaoRemota = false;
            }
        })
        .subscribe((status) => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                console.warn('Atualizacao em tempo real indisponivel:', status);
            }
        });
}

function encerrarAssinaturaSupabase() {
    if (!app.supabase || !app.canalSupabase) return;
    app.supabase.removeChannel(app.canalSupabase);
    app.canalSupabase = null;
}

function agendarSincronizacaoAposAlteracao() {
    if (!app.supabaseOnline || !app.usuarioSupabase || app.recebendoAtualizacaoRemota) return;

    clearTimeout(app.sincronizacaoAgendada);
    app.sincronizacaoAgendada = setTimeout(() => {
        app.sincronizacaoAgendada = null;
        // Primeiro incorpora qualquer mudanca feita em outro aparelho. So entao
        // envia o resultado, evitando substituir a copia remota por dados antigos.
        enviarDadosSupabase({ silencioso: true, mesclarAntes: true }).catch(error => {
            atualizarStatusNuvem('erro', 'Salvo neste aparelho; nuvem indisponivel');
            console.error('Erro ao sincronizar alteracao:', error);
        });
    }, 500);
}

function renderizarTudoAposSync() {
    if (typeof renderizarLivro === 'function') renderizarLivro();
    atualizarControlePlanejamentoAtivo();
    atualizarSelectTipos();
    atualizarSelectCategorias();
    atualizarFiltroCategoria();
    normalizarTiposUso();
    normalizarCategoriasRefeicoes();
    atualizarSelectCategoriasRefeicao();
    atualizarFiltroCategoriaRefeicao();
    atualizarSelectTags();
    atualizarSelectTagsAlimento();
    atualizarSelectCategoriasAlimentos();
    atualizarFiltrosModalSelecao();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
    renderizarReceitas();
    renderizarRefeicoes();
    renderizarAlimentos();
    renderizarCategoriasAlimentos();
    renderizarContagemAlimentos();
    renderizarRegistros();
}

function aplicarDados(dados) {
    if (!dados) return;

    app.alimentos = Array.isArray(dados.alimentos) ? dados.alimentos : [];
    app.receitas = Array.isArray(dados.receitas) ? dados.receitas : [];
    app.refeicoes = Array.isArray(dados.refeicoes) ? dados.refeicoes : [];
    app.planejamentos = Array.isArray(dados.planejamentos) ? dados.planejamentos : [];
    app.agendaReceitas = normalizarAgendaReceitas(Array.isArray(dados.agendaReceitas) ? dados.agendaReceitas : []);
    app.historico = Array.isArray(dados.historico) ? dados.historico : [];
    app.tiposRefeicao = Array.isArray(dados.tiposRefeicao)
        ? dados.tiposRefeicao
        : app.tiposRefeicao;
    app.tiposUso = Array.isArray(dados.tiposUso)
        ? dados.tiposUso
        : app.tiposUso;
    app.categorias = Array.isArray(dados.categorias)
        ? dados.categorias
        : app.categorias;
    app.categoriasRefeicoes = Array.isArray(dados.categoriasRefeicoes)
        ? dados.categoriasRefeicoes
        : app.categoriasRefeicoes;
    app.categoriasAlimentos = Array.isArray(dados.categoriasAlimentos)
        ? dados.categoriasAlimentos
        : app.categoriasAlimentos;
    app.coresTiposCategorias = normalizarCoresTiposCategorias(
        dados.coresTiposCategorias || dados.syncMeta?.coresTiposCategorias,
        app.coresTiposCategorias
    );
    app.configuracoesAtualizadasEm = dados.configuracoesAtualizadasEm ||
        dados.syncMeta?.configuracoesAtualizadasEm ||
        app.configuracoesAtualizadasEm;
    app.tags = Array.isArray(dados.tags)
        ? dados.tags
        : app.tags;
    app.atualizadoEm = dados.atualizadoEm || app.atualizadoEm;
    app.syncMeta = normalizarSyncMeta(dados.syncMeta || app.syncMeta);

    const normalizou = normalizarEncodingApp();
    const migrou = normalizarDadosAlimentos();

    if (normalizou || migrou) {
        marcarDadosAlterados();
        salvarDadosLocais();
    }
}

function normalizarEncodingApp() {
    const antes = JSON.stringify({
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        agendaReceitas: app.agendaReceitas,
        historico: app.historico,
        tiposRefeicao: app.tiposRefeicao,
        tiposUso: app.tiposUso,
        categorias: app.categorias,
        categoriasRefeicoes: app.categoriasRefeicoes,
        categoriasAlimentos: app.categoriasAlimentos,
        coresTiposCategorias: app.coresTiposCategorias,
        configuracoesAtualizadasEm: app.configuracoesAtualizadasEm,
        tags: app.tags,
    });

    app.alimentos = normalizarEncodingValor(app.alimentos);
    app.receitas = normalizarEncodingValor(app.receitas);
    app.refeicoes = normalizarEncodingValor(app.refeicoes);
    app.planejamentos = normalizarEncodingValor(app.planejamentos);
    app.agendaReceitas = normalizarEncodingValor(app.agendaReceitas);
    app.historico = normalizarEncodingValor(app.historico);
    app.tiposRefeicao = normalizarEncodingValor(app.tiposRefeicao);
    app.tiposUso = normalizarEncodingValor(app.tiposUso);
    app.categorias = normalizarEncodingValor(app.categorias);
    app.categoriasRefeicoes = normalizarEncodingValor(app.categoriasRefeicoes);
    app.categoriasAlimentos = normalizarEncodingValor(app.categoriasAlimentos);
    app.coresTiposCategorias = normalizarEncodingValor(app.coresTiposCategorias);
    app.tags = normalizarEncodingValor(app.tags);

    const depois = JSON.stringify({
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        agendaReceitas: app.agendaReceitas,
        historico: app.historico,
        tiposRefeicao: app.tiposRefeicao,
        tiposUso: app.tiposUso,
        categorias: app.categorias,
        categoriasRefeicoes: app.categoriasRefeicoes,
        categoriasAlimentos: app.categoriasAlimentos,
        coresTiposCategorias: app.coresTiposCategorias,
        configuracoesAtualizadasEm: app.configuracoesAtualizadasEm,
        tags: app.tags,
    });

    return antes !== depois;
}

function chaveCategoria(valor) {
    return normalizarNomeAlimento(valor)
        .replace(/\s+/g, '-');
}

const CORES_CATEGORIAS_RECEITA = {
    proteinas: '#e23d4f',
    acompanhamentos: '#f7b928',
    'prato-unico': '#e84949',
    legumes: '#0d5f25',
    saladas: '#27c83f',
    lanches: '#6542f5',
    'cremes-e-sopas': '#e1d36d',
    'caldas-e-molhos': '#e996a3',
    'doces-e-sobremesas': '#ff2b75',
    'bolos-e-tortas': '#63b9d8',
    'bolachas-e-biscoitos': '#9a6580',
    'paes-e-massas': '#3d2a0d',
    bebidas: '#9b9b9b',
    doce: '#ff2b75',
    salgado: '#f7b928',
    vegetariano: '#27c83f',
    vegan: '#0d5f25',
    'sem-gluten': '#63b9d8',
    'sem-lactose': '#e996a3',
};

const CORES_CATEGORIAS_ALIMENTO = {
    fruta: '#ff8a3d',
    legume: '#16803a',
    verdura: '#32c766',
    proteina: '#d94747',
    proteinas: '#d94747',
    carboidrato: '#c7852f',
    laticinio: '#6bb7d6',
    bebida: '#8fa4b8',
    tempero: '#7b5bd6',
    grao: '#9c7a36',
    oleaginosa: '#7d4f2a',
};

// Paleta rapida do seletor de cores de categorias, tipos e tags
const PALETA_CORES_CONFIGURAVEIS = [
    '#e23d4f', '#e84949', '#f7b928', '#e9963d',
    '#27c83f', '#0d7f4b', '#1f9d8b', '#2aa8d8',
    '#3a86ff', '#6542f5', '#9b51e0', '#ff2b75',
    '#8a5a44', '#7d6b5d', '#6c757d', '#2f2f2f',
];

function gerarCorCategoria(nome, tipo = 'receita') {
    const colecao = tipo === 'alimento'
        ? 'categoriasAlimentos'
        : tipo === 'refeicao'
            ? 'categoriasRefeicoes'
            : 'categorias';
    const corCustomizada = obterCorCustomizada(colecao, nome);
    if (corCustomizada) return corCustomizada;
    return gerarCorCategoriaAutomatica(nome, tipo);
}

function gerarCorCategoriaAutomatica(nome, tipo = 'receita') {
    const chave = chaveCategoria(nome);
    const paleta = tipo === 'alimento' ? CORES_CATEGORIAS_ALIMENTO : CORES_CATEGORIAS_RECEITA;
    if (paleta[chave]) return paleta[chave];

    let hash = 0;
    for (let i = 0; i < chave.length; i++) {
        hash = ((hash << 5) - hash) + chave.charCodeAt(i);
        hash |= 0;
    }
    const hue = Math.abs(hash) % 360;
    return hslParaHex(hue, 58, 44);
}

function hslParaHex(h, s, l) {
    const saturacao = s / 100;
    const luminosidade = l / 100;
    const c = (1 - Math.abs(2 * luminosidade - 1)) * saturacao;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = luminosidade - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;

    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];

    const paraHex = valor => Math.round((valor + m) * 255).toString(16).padStart(2, '0');
    return `#${paraHex(r)}${paraHex(g)}${paraHex(b)}`;
}

function gerarCorTipo(nome, colecao = 'tiposRefeicao') {
    const corCustomizada = obterCorCustomizada(colecao, nome);
    if (corCustomizada) return corCustomizada;
    return gerarCorCategoriaAutomatica(nome, 'receita');
}

function obterCorCustomizada(colecao, nome) {
    const chave = normalizarNomeAlimento(nome);
    return app.coresTiposCategorias?.[colecao]?.[chave] || '';
}

function definirCorCustomizada(colecao, nome, cor) {
    const chave = normalizarNomeAlimento(nome);
    const corLimpa = normalizarCorHex(cor);
    if (!chave || !corLimpa) return;

    app.coresTiposCategorias = normalizarCoresTiposCategorias(app.coresTiposCategorias);
    app.coresTiposCategorias[colecao][chave] = corLimpa;
}

function removerCorCustomizada(colecao, nome) {
    const chave = normalizarNomeAlimento(nome);
    if (!chave || !app.coresTiposCategorias?.[colecao]) return;
    delete app.coresTiposCategorias[colecao][chave];
}

function renomearCorCustomizada(colecao, nomeAtual, novoNome) {
    const cor = obterCorCustomizada(colecao, nomeAtual);
    removerCorCustomizada(colecao, nomeAtual);
    if (cor) definirCorCustomizada(colecao, novoNome, cor);
}

function moverItemConfiguravel(colecao, indice, direcao, callbackRender) {
    const lista = app[colecao];
    const novoIndice = indice + direcao;
    if (!Array.isArray(lista) || novoIndice < 0 || novoIndice >= lista.length) return;

    [lista[indice], lista[novoIndice]] = [lista[novoIndice], lista[indice]];
    marcarConfiguracoesAlteradas();
    salvarDadosComAviso('Não foi possível salvar a nova ordem.');
    callbackRender?.();
}

function propagarAlteracaoCorConfiguravel() {
    renderizarReceitas();
    renderizarRefeicoes();
    renderizarAlimentos();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
    renderizarReceitasModalSelecao();
    atualizarSelectTags();
    atualizarSelectTagsAlimento();
    atualizarSelectTagsRefeicao();
    renderizarTags();
    if (typeof renderizarLivro === 'function') renderizarLivro();
}

function alterarCorConfiguravel(colecao, nome, cor, callbackRender) {
    definirCorCustomizada(colecao, nome, cor);
    marcarConfiguracoesAlteradas();
    salvarDadosComAviso('Não foi possível salvar a cor.');
    callbackRender?.();
    propagarAlteracaoCorConfiguravel();
}

function removerCorConfiguravel(colecao, nome, callbackRender) {
    if (!obterCorCustomizada(colecao, nome)) return;
    removerCorCustomizada(colecao, nome);
    marcarConfiguracoesAlteradas();
    salvarDadosComAviso('Não foi possível salvar a cor.');
    callbackRender?.();
    propagarAlteracaoCorConfiguravel();
}

function renderizarAcoesOrdemConfiguravel(colecao, indice, total, callbackRender) {
    const callback = callbackRender.name;
    return `
        <button type="button" class="btn-ordem" ${indice === 0 ? 'disabled' : ''} onclick="moverItemConfiguravel('${colecao}', ${indice}, -1, ${callback})" title="Subir">↑</button>
        <button type="button" class="btn-ordem" ${indice === total - 1 ? 'disabled' : ''} onclick="moverItemConfiguravel('${colecao}', ${indice}, 1, ${callback})" title="Descer">↓</button>
    `;
}

function obterCorConfiguravel(colecao, nome, tipoVisual) {
    if (colecao === 'tags') return gerarCorTag(nome);
    if (String(colecao).startsWith('categorias')) return gerarCorCategoria(nome, tipoVisual);
    return gerarCorTipo(nome, colecao);
}

function obterCorAutomaticaConfiguravel(colecao, nome, tipoVisual) {
    if (colecao === 'tags') return gerarCorTagAutomatica(nome);
    if (String(colecao).startsWith('categorias')) return gerarCorCategoriaAutomatica(nome, tipoVisual);
    return gerarCorCategoriaAutomatica(nome, 'receita');
}

function renderizarControleCorConfiguravel(colecao, nome, tipoVisual, callbackRender) {
    const cor = obterCorConfiguravel(colecao, nome, tipoVisual);
    const personalizada = Boolean(obterCorCustomizada(colecao, nome));
    const callback = callbackRender?.name || '';

    return `
        <button type="button" class="seletor-cor-gatilho${personalizada ? ' cor-personalizada' : ''}"
            title="${personalizada ? 'Cor personalizada' : 'Escolher cor'}"
            aria-label="Escolher cor de ${escaparHtml(nome)}"
            aria-haspopup="dialog"
            aria-expanded="false"
            data-cor-gatilho
            data-colecao="${escaparHtml(colecao)}"
            data-nome="${escaparHtml(nome)}"
            data-tipo-visual="${escaparHtml(tipoVisual || '')}"
            data-callback="${escaparHtml(callback)}">
            <span class="amostra-cor" style="--cor-configuravel:${cor};"></span>
            <span class="seletor-cor-ponta" aria-hidden="true"></span>
        </button>
    `;
}

let paletaCoresConfiguraveis = null;
let gatilhoPaletaCoresAtual = null;

function obterPaletaCoresConfiguraveis() {
    if (paletaCoresConfiguraveis && paletaCoresConfiguraveis.isConnected) {
        return paletaCoresConfiguraveis;
    }

    paletaCoresConfiguraveis = document.createElement('div');
    paletaCoresConfiguraveis.className = 'paleta-cores-configuraveis';
    paletaCoresConfiguraveis.setAttribute('role', 'dialog');
    paletaCoresConfiguraveis.setAttribute('aria-label', 'Escolher cor');
    paletaCoresConfiguraveis.hidden = true;
    document.body.appendChild(paletaCoresConfiguraveis);
    return paletaCoresConfiguraveis;
}

function obterCallbackRenderConfiguravel(nome) {
    if (!nome) return null;
    const callback = window[nome];
    return typeof callback === 'function' ? callback : null;
}

function restaurarFocoSeletorCor(colecao, nome) {
    const gatilho = Array.from(document.querySelectorAll('[data-cor-gatilho]'))
        .find(elemento => elemento.dataset.colecao === colecao && elemento.dataset.nome === nome);
    gatilho?.focus({ preventScroll: true });
}

function fecharPaletaCoresConfiguraveis() {
    if (paletaCoresConfiguraveis) paletaCoresConfiguraveis.hidden = true;
    if (gatilhoPaletaCoresAtual) {
        gatilhoPaletaCoresAtual.setAttribute('aria-expanded', 'false');
        gatilhoPaletaCoresAtual = null;
    }
}

function posicionarPaletaCoresConfiguraveis(gatilho) {
    const paleta = paletaCoresConfiguraveis;
    if (!paleta) return;

    const margem = 8;
    const rect = gatilho.getBoundingClientRect();
    const largura = paleta.offsetWidth;
    const altura = paleta.offsetHeight;
    let esquerda = rect.right - largura;
    let topo = rect.bottom + 8;

    esquerda = Math.max(margem, Math.min(esquerda, window.innerWidth - largura - margem));
    if (topo + altura > window.innerHeight - margem) {
        topo = Math.max(margem, rect.top - altura - 8);
    }

    paleta.style.left = `${Math.round(esquerda)}px`;
    paleta.style.top = `${Math.round(topo)}px`;
}

function abrirPaletaCoresConfiguraveis(gatilho) {
    fecharPaletaCoresConfiguraveis();

    const paleta = obterPaletaCoresConfiguraveis();
    const modal = obterModalAberto();
    const destino = modal || document.body;
    if (paleta.parentElement !== destino) destino.appendChild(paleta);

    const colecao = gatilho.dataset.colecao || '';
    const nome = gatilho.dataset.nome || '';
    const tipoVisual = gatilho.dataset.tipoVisual || '';
    const corAtual = obterCorConfiguravel(colecao, nome, tipoVisual);
    const corAutomatica = obterCorAutomaticaConfiguravel(colecao, nome, tipoVisual);
    const personalizada = Boolean(obterCorCustomizada(colecao, nome));

    paleta.dataset.colecao = colecao;
    paleta.dataset.nome = nome;
    paleta.dataset.tipoVisual = tipoVisual;
    paleta.dataset.callback = gatilho.dataset.callback || '';
    paleta.innerHTML = `
        <p class="paleta-cores-titulo">Cor de <strong>${escaparHtml(nome)}</strong></p>
        <div class="paleta-cores-grade">
            ${PALETA_CORES_CONFIGURAVEIS.map(cor => `
                <button type="button" class="paleta-cor${personalizada && cor === corAtual ? ' selecionada' : ''}"
                    style="--cor-paleta:${cor};" data-cor-paleta="${cor}"
                    title="${cor}" aria-label="Usar cor ${cor}"></button>
            `).join('')}
        </div>
        <label class="paleta-cores-personalizada">
            <span>Outra cor</span>
            <input type="color" value="${corAtual}" data-cor-personalizada aria-label="Escolher outra cor">
        </label>
        <button type="button" class="paleta-cores-automatica${personalizada ? '' : ' selecionada'}" data-cor-automatica>
            <span class="amostra-cor" style="--cor-configuravel:${corAutomatica};"></span>
            Usar cor automática
        </button>
    `;

    gatilhoPaletaCoresAtual = gatilho;
    gatilho.setAttribute('aria-expanded', 'true');
    paleta.hidden = false;
    posicionarPaletaCoresConfiguraveis(gatilho);
}

function aplicarCorConfiguravelDaPaleta(cor) {
    const paleta = paletaCoresConfiguraveis;
    if (!paleta) return;

    const colecao = paleta.dataset.colecao;
    const nome = paleta.dataset.nome;
    const callback = obterCallbackRenderConfiguravel(paleta.dataset.callback);
    fecharPaletaCoresConfiguraveis();
    alterarCorConfiguravel(colecao, nome, cor, callback);
    restaurarFocoSeletorCor(colecao, nome);
}

document.addEventListener('click', evento => {
    const gatilho = evento.target.closest('[data-cor-gatilho]');
    if (gatilho) {
        evento.preventDefault();
        if (gatilhoPaletaCoresAtual === gatilho) {
            fecharPaletaCoresConfiguraveis();
        } else {
            abrirPaletaCoresConfiguraveis(gatilho);
        }
        return;
    }

    const paleta = paletaCoresConfiguraveis;
    if (!paleta || paleta.hidden) return;

    if (paleta.contains(evento.target)) {
        const opcao = evento.target.closest('[data-cor-paleta]');
        if (opcao) {
            aplicarCorConfiguravelDaPaleta(opcao.dataset.corPaleta);
            return;
        }

        const automatica = evento.target.closest('[data-cor-automatica]');
        if (automatica) {
            const callback = obterCallbackRenderConfiguravel(paleta.dataset.callback);
            const colecao = paleta.dataset.colecao;
            const nome = paleta.dataset.nome;
            fecharPaletaCoresConfiguraveis();
            removerCorConfiguravel(colecao, nome, callback);
            restaurarFocoSeletorCor(colecao, nome);
        }
        return;
    }

    fecharPaletaCoresConfiguraveis();
});

document.addEventListener('input', evento => {
    const input = evento.target.closest('[data-cor-personalizada]');
    const paleta = paletaCoresConfiguraveis;
    if (!input || !paleta || paleta.hidden) return;

    const gatilho = gatilhoPaletaCoresAtual;
    gatilho?.querySelector('.amostra-cor')?.style.setProperty('--cor-configuravel', input.value);
    paleta.querySelectorAll('[data-cor-paleta]').forEach(botao => {
        botao.classList.toggle('selecionada', botao.dataset.corPaleta === input.value.toLowerCase());
    });
    paleta.querySelector('[data-cor-automatica]')?.classList.remove('selecionada');
});

document.addEventListener('change', evento => {
    const input = evento.target.closest('[data-cor-personalizada]');
    const paleta = paletaCoresConfiguraveis;
    if (!input || !paleta || paleta.hidden) return;
    aplicarCorConfiguravelDaPaleta(input.value);
});

document.addEventListener('keydown', evento => {
    if (evento.key !== 'Escape') return;
    const paleta = paletaCoresConfiguraveis;
    if (!paleta || paleta.hidden) return;

    // Fecha apenas a paleta, sem fechar tambem o modal que esta aberto.
    evento.preventDefault();
    evento.stopImmediatePropagation();
    fecharPaletaCoresConfiguraveis();
});

window.addEventListener('resize', fecharPaletaCoresConfiguraveis);
window.addEventListener('scroll', fecharPaletaCoresConfiguraveis, true);

function escaparAtributoJs(valor) {
    return escaparHtml(String(valor || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
}

function corTextoParaFundo(cor) {
    if (!cor || !cor.startsWith('#') || cor.length !== 7) return '#ffffff';
    const r = parseInt(cor.slice(1, 3), 16);
    const g = parseInt(cor.slice(3, 5), 16);
    const b = parseInt(cor.slice(5, 7), 16);
    const luminancia = (0.299 * r + 0.587 * g + 0.114 * b);
    return luminancia > 150 ? '#262626' : '#ffffff';
}

function renderizarBadgeCategoria(categoria, tipo = 'receita') {
    if (!categoria) return '';
    const cor = gerarCorCategoria(categoria, tipo);
    const texto = corTextoParaFundo(cor);
    return `<span class="badge-categoria badge-categoria-colorida" style="--categoria-cor:${cor};--categoria-texto:${texto};">${escaparHtml(categoria)}</span>`;
}

function criarIdAlimento() {
    return `alimento_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buscarAlimento(id) {
    return app.alimentos.find(alimento => alimento.id === id);
}

function buscarAlimentoPorNome(nome) {
    const chave = normalizarNomeAlimento(nome);
    if (!chave) return null;
    return app.alimentos.find(alimento => normalizarNomeAlimento(alimento.nome) === chave) || null;
}

function obterOuCriarAlimento(nome, categoria = '') {
    const nomeLimpo = String(nome || '').trim();
    if (!nomeLimpo) return null;

    const existente = buscarAlimentoPorNome(nomeLimpo);
    if (existente) return existente;

    const alimento = {
        id: criarIdAlimento(),
        nome: nomeLimpo,
        categoria: categoria || '',
        unidadePadrao: '',
        dataCriacao: new Date().toISOString(),
    };

    app.alimentos.push(alimento);
    return alimento;
}

function normalizarIngredienteReceita(ingrediente) {
    if (typeof ingrediente === 'string') {
        const alimento = obterOuCriarAlimento(ingrediente);
        return alimento ? {
            alimentoId: alimento.id,
            nome: alimento.nome,
            quantidade: '',
            unidade: '',
        } : null;
    }

    if (ingrediente && typeof ingrediente === 'object') {
        let alimento = ingrediente.alimentoId ? buscarAlimento(ingrediente.alimentoId) : null;
        if (!alimento && ingrediente.nome) {
            alimento = obterOuCriarAlimento(ingrediente.nome);
        }

        return alimento ? {
            alimentoId: alimento.id,
            nome: alimento.nome,
            quantidade: ingrediente.quantidade || '',
            unidade: ingrediente.unidade || '',
        } : null;
    }

    return null;
}

function normalizarItemRefeicao(item) {
    if (!item || typeof item !== 'object') return null;

    const itemTipo = item.itemTipo === 'alimento' ? 'alimento' : 'receita';
    const itemId = item.itemId || item.receitaId || item.alimentoId || '';
    const entidade = itemTipo === 'alimento' ? buscarAlimento(itemId) : buscarReceita(itemId);

    if (!entidade) return null;

    return {
        itemTipo,
        itemId,
        nome: entidade.nome,
        quantidade: item.quantidade || '',
        unidade: item.unidade || '',
    };
}

function normalizarDadosAlimentos() {
    const antes = JSON.stringify({
        alimentos: app.alimentos,
        categoriasAlimentos: app.categoriasAlimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
    });

    app.alimentos = app.alimentos
        .filter(alimento => alimento && alimento.nome && String(alimento.nome).trim())
        .map(alimento => ({
            id: String(alimento.id || criarIdAlimento()),
            nome: String(alimento.nome).trim(),
            categoria: alimento.categoria || '',
            unidadePadrao: alimento.unidadePadrao || alimento.unidade || '',
            tags: Array.isArray(alimento.tags) ? alimento.tags.filter(Boolean) : [],
            dataCriacao: alimento.dataCriacao || new Date().toISOString(),
        }));

    normalizarCategoriasAlimentos();
    normalizarTiposUso();

    app.receitas = app.receitas
        .filter(receita => receita && receita.nome && String(receita.nome).trim())
        .map(receita => ({
            ...receita,
            id: String(receita.id || `receita_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
            nome: String(receita.nome).trim(),
            ingredientes: Array.isArray(receita.ingredientes)
                ? receita.ingredientes.map(normalizarIngredienteReceita).filter(Boolean)
                : [],
            dataCriacao: receita.dataCriacao || new Date().toISOString(),
        }));

    app.refeicoes = app.refeicoes
        .filter(refeicao => refeicao && refeicao.nome && String(refeicao.nome).trim())
        .map(refeicao => ({
            id: String(refeicao.id || `refeicao_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
            nome: String(refeicao.nome).trim(),
            tipo: refeicao.tipo || (Array.isArray(refeicao.tipos) ? refeicao.tipos[0] : ''),
            tipos: Array.isArray(refeicao.tipos) ? refeicao.tipos.filter(Boolean) : (refeicao.tipo ? [refeicao.tipo] : []),
            categoria: refeicao.categoria || '',
            tags: Array.isArray(refeicao.tags) ? refeicao.tags.filter(Boolean) : [],
            itens: Array.isArray(refeicao.itens)
                ? refeicao.itens.map(normalizarItemRefeicao).filter(Boolean)
                : [],
            observacoes: refeicao.observacoes || '',
            dataCriacao: refeicao.dataCriacao || new Date().toISOString(),
        }));

    normalizarCategoriasRefeicoes();

    app.planejamentos.forEach(plano => {
        if (!plano.itemTipo) plano.itemTipo = 'receita';
        if (!plano.itemId && plano.receitaId) plano.itemId = plano.receitaId;
        if (planejamentoEhNotaDia(plano) || planejamentoEhNotaSemana(plano)) return;
        const grupoAnterior = plano.grupo;
        plano.grupo = obterGrupoPlanoContagem(plano);
        if (plano.grupo !== grupoAnterior) {
            plano.dataAtualizacao = new Date().toISOString();
        }
    });

    normalizarNotasPlanejamentoDiarias();

    const depois = JSON.stringify({
        alimentos: app.alimentos,
        categoriasAlimentos: app.categoriasAlimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
    });

    return antes !== depois;
}

function normalizarEncodingValor(valor) {
    if (typeof valor === 'string') {
        return corrigirTextoEncoding(valor);
    }

    if (Array.isArray(valor)) {
        return valor.map(item => normalizarEncodingValor(item));
    }

    if (valor && typeof valor === 'object') {
        const corrigido = {};
        Object.entries(valor).forEach(([chave, item]) => {
            corrigido[chave] = normalizarEncodingValor(item);
        });
        return corrigido;
    }

    return valor;
}

function corrigirTextoEncoding(texto) {
    if (!/[\u00c3\u00c2\u00e2\u00f0\u00ef\uFFFD]/.test(texto)) return texto;

    let atual = texto;
    for (let i = 0; i < 3; i++) {
        const corrigido = decodificarWindows1252ComoUtf8(atual);
        if (corrigido === atual) break;
        atual = corrigido;
    }

    return atual
        .replace(/\uFFFD/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function decodificarWindows1252ComoUtf8(texto) {
    if (typeof TextDecoder === 'undefined') return texto;

    const mapaWindows1252 = {
        0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84,
        0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
        0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
        0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
        0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
        0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
        0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
    };

    const bytes = [];
    for (const caractere of texto) {
        const codigo = caractere.codePointAt(0);
        if (codigo <= 0xff) {
            bytes.push(codigo);
        } else if (mapaWindows1252[codigo]) {
            bytes.push(mapaWindows1252[codigo]);
        } else {
            return texto;
        }
    }

    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    } catch {
        return texto;
    }
}

function carregarDadosLocais() {
    return window.NucleoCardapio.carregarDadosLocais(localStorage, app);
}

function salvarDadosLocais() {
    window.NucleoCardapio.salvarDadosLocais(localStorage, {
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        agendaReceitas: app.agendaReceitas,
        historico: app.historico,
        tiposRefeicao: app.tiposRefeicao,
        tiposUso: app.tiposUso,
        categorias: app.categorias,
        categoriasRefeicoes: app.categoriasRefeicoes,
        categoriasAlimentos: app.categoriasAlimentos,
        coresTiposCategorias: app.coresTiposCategorias,
        configuracoesAtualizadasEm: app.configuracoesAtualizadasEm,
        tags: app.tags,
        atualizadoEm: app.atualizadoEm,
        syncMeta: obterSyncMetaAtual(),
    });
}

async function carregarDadosSupabase() {
    if (!app.usuarioSupabase) return null;

    const config = window.CARDAPIO_SUPABASE;
    let { data, error } = await app.supabase
        .from(config.table)
        .select('alimentos, receitas, refeicoes, planejamentos, agenda_receitas, historico, tipos_refeicao, tipos_uso, categorias, categorias_refeicoes, categorias_alimentos, tags, sync_meta, atualizado_em')
        .eq('user_id', app.usuarioSupabase.id)
        .eq('id', config.recordId)
        .maybeSingle();

    if (error && String(error.message || '').toLowerCase().includes('agenda_receitas')) {
        const fallback = await app.supabase
            .from(config.table)
            .select('alimentos, receitas, refeicoes, planejamentos, historico, tipos_refeicao, tipos_uso, categorias, categorias_refeicoes, categorias_alimentos, tags, sync_meta, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error && (String(error.message || '').toLowerCase().includes('tipos_uso') ||
        String(error.message || '').toLowerCase().includes('categorias_refeicoes'))) {
        const fallback = await app.supabase
            .from(config.table)
            .select('alimentos, receitas, refeicoes, planejamentos, historico, tipos_refeicao, categorias, categorias_alimentos, tags, sync_meta, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('sync_meta')) {
        const fallback = await app.supabase
            .from(config.table)
            .select('alimentos, receitas, refeicoes, planejamentos, historico, tipos_refeicao, categorias, categorias_alimentos, tags, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('refeicoes')) {
        const fallback = await app.supabase
            .from(config.table)
            .select('alimentos, receitas, planejamentos, historico, tipos_refeicao, categorias, categorias_alimentos, tags, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('categorias_alimentos')) {
        const fallback = await app.supabase
            .from(config.table)
            .select('alimentos, receitas, planejamentos, historico, tipos_refeicao, categorias, tags, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('alimentos')) {
        const fallback = await app.supabase
            .from(config.table)
            .select('receitas, planejamentos, historico, tipos_refeicao, categorias, tags, atualizado_em')
            .eq('user_id', app.usuarioSupabase.id)
            .eq('id', config.recordId)
            .maybeSingle();
        data = fallback.data;
        error = fallback.error;
    }

    if (error) throw error;
    if (!data) return null;

    return converterRegistroSupabase(data);
}

function converterRegistroSupabase(data) {
    if (!data) return null;

    return {
        alimentos: data.alimentos,
        receitas: data.receitas,
        refeicoes: data.refeicoes,
        planejamentos: data.planejamentos,
        agendaReceitas: data.agenda_receitas,
        historico: data.historico,
        tiposRefeicao: data.tipos_refeicao,
        tiposUso: data.tipos_uso,
        categorias: data.categorias,
        categoriasRefeicoes: data.categorias_refeicoes,
        categoriasAlimentos: data.categorias_alimentos,
        coresTiposCategorias: data.sync_meta?.coresTiposCategorias,
        configuracoesAtualizadasEm: data.sync_meta?.configuracoesAtualizadasEm,
        tags: data.tags,
        atualizadoEm: data.atualizado_em,
        syncMeta: data.sync_meta,
    };
}

async function salvarDadosSupabase() {
    if (!app.supabaseOnline || !app.usuarioSupabase) return;

    if (app.salvandoRemoto) {
        app.salvarRemotoPendente = true;
        return;
    }

    const config = window.CARDAPIO_SUPABASE;
    app.salvandoRemoto = true;
    app.salvarRemotoPendente = false;
    atualizarStatusNuvem('salvando', 'Salvando na nuvem...');

    let { error } = await app.supabase
        .from(config.table)
        .upsert({
            id: config.recordId,
            user_id: app.usuarioSupabase.id,
            alimentos: app.alimentos,
            receitas: app.receitas,
            refeicoes: app.refeicoes,
            planejamentos: app.planejamentos,
            agenda_receitas: app.agendaReceitas,
            historico: app.historico,
            tipos_refeicao: app.tiposRefeicao,
            tipos_uso: app.tiposUso,
            categorias: app.categorias,
            categorias_refeicoes: app.categoriasRefeicoes,
            categorias_alimentos: app.categoriasAlimentos,
            tags: app.tags,
            sync_meta: obterSyncMetaAtual(),
            atualizado_em: app.atualizadoEm || new Date().toISOString(),
        }, { onConflict: 'user_id,id' });

    if (error && String(error.message || '').toLowerCase().includes('agenda_receitas')) {
        const fallback = await app.supabase
            .from(config.table)
            .upsert({
                id: config.recordId,
                user_id: app.usuarioSupabase.id,
                alimentos: app.alimentos,
                receitas: app.receitas,
                refeicoes: app.refeicoes,
                planejamentos: app.planejamentos,
                historico: app.historico,
                tipos_refeicao: app.tiposRefeicao,
                tipos_uso: app.tiposUso,
                categorias: app.categorias,
                categorias_refeicoes: app.categoriasRefeicoes,
                categorias_alimentos: app.categoriasAlimentos,
                tags: app.tags,
                sync_meta: obterSyncMetaAtual(),
                atualizado_em: app.atualizadoEm || new Date().toISOString(),
            }, { onConflict: 'user_id,id' });
        error = fallback.error;
    }

    if (error && (String(error.message || '').toLowerCase().includes('tipos_uso') ||
        String(error.message || '').toLowerCase().includes('categorias_refeicoes'))) {
        const fallback = await app.supabase
            .from(config.table)
            .upsert({
                id: config.recordId,
                user_id: app.usuarioSupabase.id,
                alimentos: app.alimentos,
                receitas: app.receitas,
                refeicoes: app.refeicoes,
                planejamentos: app.planejamentos,
                historico: app.historico,
                tipos_refeicao: app.tiposRefeicao,
                categorias: app.categorias,
                categorias_alimentos: app.categoriasAlimentos,
                tags: app.tags,
                sync_meta: obterSyncMetaAtual(),
                atualizado_em: app.atualizadoEm || new Date().toISOString(),
            }, { onConflict: 'user_id,id' });
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('sync_meta')) {
        const fallback = await app.supabase
            .from(config.table)
            .upsert({
                id: config.recordId,
                user_id: app.usuarioSupabase.id,
                alimentos: app.alimentos,
                receitas: app.receitas,
                refeicoes: app.refeicoes,
                planejamentos: app.planejamentos,
                historico: app.historico,
                tipos_refeicao: app.tiposRefeicao,
                categorias: app.categorias,
                categorias_alimentos: app.categoriasAlimentos,
                tags: app.tags,
                atualizado_em: app.atualizadoEm || new Date().toISOString(),
            }, { onConflict: 'user_id,id' });
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('refeicoes')) {
        const fallback = await app.supabase
            .from(config.table)
            .upsert({
                id: config.recordId,
                user_id: app.usuarioSupabase.id,
                alimentos: app.alimentos,
                receitas: app.receitas,
                planejamentos: app.planejamentos,
                historico: app.historico,
                tipos_refeicao: app.tiposRefeicao,
                categorias: app.categorias,
                categorias_alimentos: app.categoriasAlimentos,
                tags: app.tags,
                atualizado_em: app.atualizadoEm || new Date().toISOString(),
            }, { onConflict: 'user_id,id' });
        error = fallback.error;
    }

    if (error && String(error.message || '').toLowerCase().includes('categorias_alimentos')) {
        const fallback = await app.supabase
            .from(config.table)
            .upsert({
                id: config.recordId,
                user_id: app.usuarioSupabase.id,
                alimentos: app.alimentos,
                receitas: app.receitas,
                planejamentos: app.planejamentos,
                historico: app.historico,
                tipos_refeicao: app.tiposRefeicao,
                categorias: app.categorias,
                tags: app.tags,
                atualizado_em: app.atualizadoEm || new Date().toISOString(),
            }, { onConflict: 'user_id,id' });
        error = fallback.error;
    }

    app.salvandoRemoto = false;

    if (error) {
        atualizarStatusNuvem('erro', 'Salvo neste aparelho; nuvem indisponivel');
        console.error('Erro ao salvar no Supabase:', error);
        return;
    }

    atualizarStatusNuvem('online', 'Nuvem conectada');
    console.log('Dados salvos no Supabase.');

    if (app.salvarRemotoPendente) {
        agendarSincronizacaoAposAlteracao();
    }
}

function salvarDados() {
    marcarDadosAlterados();
    try {
        salvarDadosLocais();
    } catch (error) {
        console.error('Erro ao salvar dados locais:', error);

        if (erroQuotaLocalStorage(error)) {
            compactarSyncMetaParaSalvar();
            salvarDadosLocais();
        } else {
            throw error;
        }
    }

    agendarSincronizacaoAposAlteracao();
    console.log('Dados salvos localmente.');
}

// Acoes que alteram dados devem avisar quando o armazenamento falhar;
// caso contrario o usuario ve o clique "nao fazer nada".
function salvarDadosComAviso(mensagemFalha = 'Não foi possível salvar a alteração.') {
    try {
        salvarDados();
        return true;
    } catch (error) {
        console.error(mensagemFalha, error);
        alert(`${mensagemFalha} ${error?.message || error}`);
        return false;
    }
}

function erroQuotaLocalStorage(error) {
    const nome = String(error?.name || '');
    const mensagem = String(error?.message || '');
    return nome.includes('Quota') ||
        nome.includes('NS_ERROR_DOM_QUOTA_REACHED') ||
        mensagem.toLowerCase().includes('quota');
}

function compactarSyncMetaParaSalvar() {
    const meta = normalizarSyncMeta(app.syncMeta);
    const limite = Date.now() - (1000 * 60 * 60 * 24 * 30);

    COLECOES_SYNC.forEach(colecao => {
        Object.keys(meta.deletados[colecao]).forEach(chave => {
            if (obterTimestamp(meta.deletados[colecao][chave]) < limite) {
                delete meta.deletados[colecao][chave];
            }
        });
    });

    app.syncMeta = meta;
}

function marcarDadosAlterados() {
    app.atualizadoEm = new Date().toISOString();
}

function marcarConfiguracoesAlteradas() {
    marcarDadosAlterados();
    app.configuracoesAtualizadasEm = app.atualizadoEm;
}

async function carregarDados() {
    const dadosLocais = carregarDadosLocais();
    aplicarDados(dadosLocais);

    if (!app.supabaseOnline) {
        console.log('Dados carregados do localStorage.');
        return;
    }

    try {
        const dadosRemotos = await carregarDadosSupabase();

        if (dadosRemotos) {
            aplicarDados(mesclarDadosCardapio(dadosLocais, dadosRemotos));
            marcarDadosAlterados();
            salvarDadosLocais();
            await salvarDadosSupabase();
            console.log('Dados carregados do Supabase.');
            return;
        }

        if (app.alimentos.length || app.receitas.length || app.refeicoes.length || app.planejamentos.length || app.agendaReceitas.length || app.historico.length) {
            await salvarDadosSupabase();
            console.log('Dados locais enviados ao Supabase.');
        }
    } catch (error) {
        app.supabaseOnline = false;
        atualizarStatusNuvem('erro', 'Erro ao conectar nuvem');
        console.error('Nao foi possivel carregar do Supabase. Usando localStorage:', error);
    }
}

function mostrarVisao(nomeVisao) {
    // Esconde todas as visoes
    document.querySelectorAll('.visao').forEach(visao => {
        visao.style.display = 'none';
    });

    // Desativa todos os botoes de aba
    document.querySelectorAll('.aba-btn').forEach(btn => {
        btn.classList.remove('ativo');
    });

    // Mostra a visao selecionada
    const visao = document.getElementById(`visao-${nomeVisao}`);
    if (visao) {
        visao.style.display = 'block';
    }

    posicionarSeletorPlanejamento(nomeVisao, visao);

    const alvoEvento = window.event?.target;
    const botaoAtivo = alvoEvento?.classList?.contains('aba-btn')
        ? alvoEvento
        : document.querySelector(`.aba-btn[onclick*="${nomeVisao}"]`);
    if (botaoAtivo?.classList) {
        botaoAtivo.classList.add('ativo');
    }

    // Renderiza conteudo apropriado
    if (nomeVisao === 'semanal') {
        renderizarSemanal();
    } else if (nomeVisao === 'mensal') {
        renderizarMensal();
    } else if (nomeVisao === 'diaria') {
        renderizarDiaria();
    } else if (nomeVisao === 'calendario') {
        renderizarCalendario();
    } else if (nomeVisao === 'livro') {
        renderizarLivro();
    } else if (nomeVisao === 'receitas') {
        renderizarReceitas();
    } else if (nomeVisao === 'refeicoes') {
        renderizarRefeicoes();
    } else if (nomeVisao === 'alimentos') {
        renderizarAlimentos();
    } else if (nomeVisao === 'contagem') {
        renderizarContagemAlimentos();
    } else if (nomeVisao === 'registros') {
        renderizarRegistros();
    }
}

function posicionarSeletorPlanejamento(nomeVisao, visao) {
    const seletor = document.querySelector('.planejamento-switch');
    const controle = visao?.querySelector('.controles');
    const visoesComPlanejamento = ['diaria', 'semanal', 'mensal', 'calendario'];
    const visoesComSeletorGrupo = ['semanal'];

    if (!seletor) return;

    if (controle && visoesComPlanejamento.includes(nomeVisao)) {
        controle.classList.add('cabecalho-planejamento');

        if (visoesComSeletorGrupo.includes(nomeVisao)) {
            const titulo = controle.querySelector('h2');
            titulo?.insertAdjacentElement('afterend', seletor);
            seletor.hidden = false;
        } else {
            seletor.hidden = true;
        }
        return;
    }

    seletor.hidden = true;
}

function abrirCalendarioNavegacao(rotulo) {
    const input = rotulo.querySelector('input[type="date"]');
    if (!input) return;
    try {
        input.showPicker();
    } catch {
        input.focus();
    }
}

function alternarMenuPlanejamento(botao) {
    const item = botao.closest('.celula-refeicao, .item-planejamento-diario, .linha-planejamento-data');
    if (!item) return;

    const abrir = !item.classList.contains('menu-acoes-aberto');
    fecharMenusPlanejamento();

    if (abrir) {
        item.classList.add('menu-acoes-aberto');
        botao.setAttribute('aria-expanded', 'true');
    }
}

function fecharMenusPlanejamento() {
    document.querySelectorAll('.menu-acoes-aberto').forEach(item => {
        item.classList.remove('menu-acoes-aberto');
        item.querySelector('.btn-menu-planejamento')?.setAttribute('aria-expanded', 'false');
    });
}

const TIPO_PLANEJAMENTO_NOTA_DIA = 'nota-dia';
const REFEICAO_NOTA_DIA = '__nota_dia__';
const TIPO_PLANEJAMENTO_NOTA_SEMANA = 'nota-semana';
const REFEICAO_NOTA_SEMANA = '__nota_semana__';

function obterInicioSemana(numeroSemana, ano = app.anoAtual) {
    return window.NucleoCardapio.obterInicioSemana(numeroSemana, ano);
}

function obterDataSemanaDia(semana, dia, ano = app.anoAtual) {
    return window.NucleoCardapio.obterDataSemanaDia(semana, dia, ano);
}

function obterGrupoPlanejamentoAtivo() {
    app.planejamentoAtivo = normalizarGrupoPlanejamento(app.planejamentoAtivo);
    return app.planejamentoAtivo;
}

function planejamentoPertenceAoAtivo(plano) {
    return normalizarGrupoPlanejamento(plano?.grupo) === obterGrupoPlanejamentoAtivo();
}

function atualizarControlePlanejamentoAtivo() {
    const container = document.getElementById('controle-planejamento-ativo');
    if (!container) return;

    const ativo = obterGrupoPlanejamentoAtivo();
    container.innerHTML = app.planejamentosGrupos.map(grupo => `
        <button type="button"
                class="btn-planejamento-opcao ${grupo.id === ativo ? 'ativo' : ''}"
                aria-pressed="${grupo.id === ativo}"
                onclick="selecionarPlanejamentoAtivo('${grupo.id}')">
            ${escaparHtml(grupo.nome)}
        </button>
    `).join('');
}

function selecionarPlanejamentoAtivo(grupo) {
    const novoGrupo = normalizarGrupoPlanejamento(grupo);
    if (novoGrupo === app.planejamentoAtivo) return;

    app.planejamentoAtivo = novoGrupo;
    localStorage.setItem('cardapio_planejamento_ativo', novoGrupo);
    atualizarControlePlanejamentoAtivo();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
    renderizarContagemAlimentos();
}

function obterSemanaDiaPorData(data) {
    return {
        semana: obterNumeroSemana(data),
        dia: DIAS_SEMANA[obterIndiceSemanaSegunda(data)].chave,
    };
}

function buscarPlanejamentoPorData(dataStr, tipo) {
    return buscarPlanejamentosPorData(dataStr, tipo)[0] || null;
}

function buscarPlanejamentosPorData(dataStr, tipo) {
    return buscarPlanejamentosPorDataGrupo(dataStr, tipo, obterGrupoPlanejamentoAtivo());
}

function buscarPlanejamentosPorDataGrupo(dataStr, tipo, grupo) {
    const data = criarDataLocal(dataStr);
    const legado = obterSemanaDiaPorData(data);
    const grupoNormalizado = normalizarGrupoPlanejamento(grupo);

    return app.planejamentos.filter(p =>
        normalizarGrupoPlanejamento(p?.grupo) === grupoNormalizado &&
        p.data === dataStr &&
        p.refeicao === tipo
    ).concat(app.planejamentos.filter(p =>
        normalizarGrupoPlanejamento(p?.grupo) === grupoNormalizado &&
        !p.data &&
        Number(p.semana) === legado.semana &&
        normalizarDiaSemana(p.dia) === legado.dia &&
        p.refeicao === tipo
    ));
}

function buscarNotaPlanejamentoPorData(dataStr) {
    return app.planejamentos.find(plano =>
        planejamentoEhNotaDia(plano) &&
        plano.data === dataStr
    ) || null;
}

function criarIdNotaPlanejamento(dataStr) {
    return `nota_${dataStr}`;
}

function obterTimestampPlano(plano) {
    return obterTimestamp(plano?.dataAtualizacao || plano?.dataCriacao);
}

function normalizarNotasPlanejamentoDiarias() {
    const notasPorData = new Map();
    const planejamentosSemNotas = [];

    app.planejamentos.forEach(plano => {
        if (!planejamentoEhNotaDia(plano)) {
            planejamentosSemNotas.push(plano);
            return;
        }

        const dataStr = plano.data || (plano.semana && plano.dia ? formatarDataChave(obterDataSemanaDia(plano.semana, plano.dia)) : '');
        if (!dataStr) return;

        const notaAtual = notasPorData.get(dataStr);
        if (!notaAtual || obterTimestampPlano(plano) >= obterTimestampPlano(notaAtual)) {
            notasPorData.set(dataStr, plano);
        }
    });

    notasPorData.forEach((plano, dataStr) => {
        const data = criarDataLocal(dataStr);
        const semanaDia = obterSemanaDiaPorData(data);
        planejamentosSemNotas.push({
            ...plano,
            id: criarIdNotaPlanejamento(dataStr),
            grupo: '',
            itemTipo: TIPO_PLANEJAMENTO_NOTA_DIA,
            itemId: '',
            receitaId: '',
            refeicao: REFEICAO_NOTA_DIA,
            tipo: 'nota',
            data: dataStr,
            semana: semanaDia.semana,
            dia: semanaDia.dia,
            nota: String(plano.nota || ''),
        });
    });

    app.planejamentos = planejamentosSemNotas;
}

function salvarNotaPlanejamentoData(dataStr, texto) {
    const data = criarDataLocal(dataStr);
    const semanaDia = obterSemanaDiaPorData(data);
    const nota = buscarNotaPlanejamentoPorData(dataStr);
    const conteudo = String(texto || '');
    const agora = new Date().toISOString();

    if (!conteudo.trim()) {
        if (nota) {
            registrarExclusao('planejamentos', chavePlanejamento(nota));
            app.planejamentos = app.planejamentos.filter(plano =>
                !(planejamentoEhNotaDia(plano) && plano.data === dataStr)
            );
            salvarDados();
            renderizarCalendario();
        }
        return;
    }

    if (nota) {
        nota.id = criarIdNotaPlanejamento(dataStr);
        nota.grupo = '';
        nota.nota = conteudo;
        nota.itemTipo = TIPO_PLANEJAMENTO_NOTA_DIA;
        nota.itemId = '';
        nota.receitaId = '';
        nota.refeicao = REFEICAO_NOTA_DIA;
        nota.tipo = 'nota';
        nota.data = dataStr;
        nota.semana = semanaDia.semana;
        nota.dia = semanaDia.dia;
        nota.dataAtualizacao = agora;
    } else {
        const novoPlano = {
            id: criarIdNotaPlanejamento(dataStr),
            grupo: '',
            itemTipo: TIPO_PLANEJAMENTO_NOTA_DIA,
            itemId: '',
            receitaId: '',
            refeicao: REFEICAO_NOTA_DIA,
            tipo: 'nota',
            data: dataStr,
            semana: semanaDia.semana,
            dia: semanaDia.dia,
            nota: conteudo,
            dataCriacao: agora,
            dataAtualizacao: agora,
        };

        app.planejamentos.push(novoPlano);
    }

    removerExclusao('planejamentos', ['nota-dia', dataStr].join('|'));
    normalizarNotasPlanejamentoDiarias();
    salvarDados();
    renderizarCalendario();
}

function renderizarCampoNotaPlanejamento(dataStr, compacto = false) {
    const nota = buscarNotaPlanejamentoPorData(dataStr);
    const valor = escaparHtml(nota?.nota || '');
    const classeCompacta = compacto ? ' nota-planejamento-compacta' : '';

    return `
        <label class="nota-planejamento${classeCompacta}" onclick="event.stopPropagation()">
            <span>Notas</span>
            <textarea
                placeholder="Escreva livremente..."
                onblur="salvarNotaPlanejamentoData('${dataStr}', this.value)"
                onclick="event.stopPropagation()">${valor}</textarea>
        </label>
    `;
}

function obterTipoItemPlano(plano) {
    return plano.itemTipo || 'receita';
}

function planejamentoEhNotaDia(plano) {
    return obterTipoItemPlano(plano || {}) === TIPO_PLANEJAMENTO_NOTA_DIA;
}

function planejamentoEhNotaSemana(plano) {
    return obterTipoItemPlano(plano || {}) === TIPO_PLANEJAMENTO_NOTA_SEMANA;
}

function obterItemIdPlano(plano) {
    return plano.itemId || plano.receitaId;
}

function buscarRefeicao(id) {
    return app.refeicoes.find(refeicao => refeicao.id === id);
}

function buscarItemPorTipo(itemTipo, itemId) {
    const id = String(itemId || '');

    if (itemTipo === 'alimento') {
        return app.alimentos.find(alimento => String(alimento.id || '') === id);
    }

    if (itemTipo === 'refeicao') {
        return app.refeicoes.find(refeicao => String(refeicao.id || '') === id);
    }

    return app.receitas.find(receita => String(receita.id || '') === id);
}

function buscarItemPlanejamento(plano) {
    const itemTipo = obterTipoItemPlano(plano);
    const itemId = obterItemIdPlano(plano);
    return { tipo: itemTipo, item: buscarItemPorTipo(itemTipo, itemId) };
}

function renderizarResumoReceitaPlano(plano, compacto = false) {
    const { tipo, item } = buscarItemPlanejamento(plano);

    if (!item) {
        return `
            <div class="celula-refeicao receita-removida">
                <div class="conteudo-planejamento">
                    <div class="nome-refeicao">Item removido</div>
                </div>
                <button type="button" class="btn-menu-planejamento" aria-label="Acoes do item" title="Acoes do item" aria-expanded="false" onclick="event.stopPropagation(); alternarMenuPlanejamento(this)">&#8942;</button>
                <div class="acoes-planejamento-mini">
                    <button onclick="event.stopPropagation(); fecharMenusPlanejamento(); abrirEdicaoPlanejamento('${plano.id}')"
                            class="btn-editar-mini">
                        Editar
                    </button>
                    <button onclick="event.stopPropagation(); fecharMenusPlanejamento(); removerPlanejamento('${plano.id}')"
                            class="btn-remover-mini">
                        Remover
                    </button>
                </div>
            </div>
        `;
    }

    return `
        <div class="celula-refeicao ${tipo === 'alimento' ? 'celula-alimento' : tipo === 'refeicao' ? 'celula-refeicao-composta' : 'celula-receita'}" style="--categoria-cor:${gerarCorCategoria(item.categoria || tipo, tipo)};">
            <div class="conteudo-planejamento">
                <div class="nome-refeicao">${escaparHtml(item.nome)}</div>
            </div>
            <button type="button" class="btn-menu-planejamento" aria-label="Acoes de ${escaparHtml(item.nome)}" title="Acoes do item" aria-expanded="false" onclick="event.stopPropagation(); alternarMenuPlanejamento(this)">&#8942;</button>
            <div class="acoes-planejamento-mini">
                <button onclick="event.stopPropagation(); fecharMenusPlanejamento(); abrirEdicaoPlanejamento('${plano.id}')"
                        class="btn-editar-mini">
                    Editar
                </button>
                <button onclick="event.stopPropagation(); fecharMenusPlanejamento(); removerPlanejamento('${plano.id}')"
                        class="btn-remover-mini">
                    Remover
                </button>
            </div>
        </div>
    `;
}

function renderizarListaPlanejamentos(planos, compacto = false) {
    return `
        <div class="lista-planejamentos-refeicao">
            ${planos.map(plano => renderizarResumoReceitaPlano(plano, compacto)).join('')}
        </div>
    `;
}

/* ==================== VISAO SEMANAL ====================
   Renderiza tabela com 7 dias da semana */

function renderizarSemanal() {
    const tbody = document.getElementById('corpo-tabela-semanal');
    tbody.innerHTML = '';
    document.querySelector('#visao-semanal .card-semana-diaria')?.remove();
    atualizarTituloSemana();
    atualizarCabecalhoSemanal();
    const hojeStr = formatarDataChave(new Date());

    if (obterGrupoPlanejamentoAtivo() === 'simplificado' && obterTipoUsoGeral()) {
        const trGeral = document.createElement('tr');
        const tipoGeral = obterTipoUsoGeral();
        trGeral.className = 'linha-planejamento-geral-semanal';
        let geralHtml = '<td class="refeicao-nome refeicao-nome-colorida">Geral</td>';
        DIAS_SEMANA.forEach(diaInfo => {
            const dataStr = formatarDataChave(obterDataSemanaDia(app.semanaAtual, diaInfo.chave));
            const planosGerais = buscarPlanejamentosGeraisCalendarioData(dataStr);
            const classeHoje = dataStr === hojeStr ? ' coluna-hoje' : '';
            geralHtml += `<td class="${classeHoje}">
                ${planosGerais.length > 0 ? renderizarListaPlanejamentos(planosGerais) : ''}
                <button class="btn-adicionar-mini" aria-label="Adicionar item geral" title="Adicionar item geral" onclick="abrirModalPlanejarGeralDia('${app.semanaAtual}', '${diaInfo.chave}')">+</button>
            </td>`;
        });
        trGeral.innerHTML = geralHtml;
        tbody.appendChild(trGeral);
    }

    app.tiposRefeicao.forEach(tipo => {
        const tr = document.createElement('tr');
        const corTipo = gerarCorTipo(tipo, 'tiposRefeicao');
        let html = `<td class="refeicao-nome refeicao-nome-colorida" style="--tipo-cor:${corTipo};--tipo-texto:${corTextoParaFundo(corTipo)};">${escaparHtml(tipo)}</td>`;

        DIAS_SEMANA.forEach(diaInfo => {
            const data = obterDataSemanaDia(app.semanaAtual, diaInfo.chave);
            const dataStr = formatarDataChave(data);
            const planos = buscarPlanejamentos(app.semanaAtual, diaInfo.chave, tipo);
            const classeHoje = dataStr === hojeStr ? ' coluna-hoje' : '';

            if (planos.length > 0) {
                html += `
                    <td class="${classeHoje}">
                        ${renderizarListaPlanejamentos(planos)}
                        <button class="btn-adicionar-mini" aria-label="Adicionar item" title="Adicionar item" onclick="abrirModalPlanejar('${app.semanaAtual}', '${diaInfo.chave}', '${tipo}', '${dataStr}')">
                            +
                        </button>
                    </td>
                `;
            } else {
                html += `
                    <td class="celula-vazia${classeHoje}" onclick="abrirModalPlanejar('${app.semanaAtual}', '${diaInfo.chave}', '${tipo}', '${dataStr}')">
                        <span class="btn-add-celula">+</span>
                    </td>
                `;
            }
        });

        tr.innerHTML = html;
        tbody.appendChild(tr);
    });

    const trNotas = document.createElement('tr');
    trNotas.className = 'linha-notas-planejamento';
    trNotas.innerHTML = `<td class="refeicao-nome">Notas</td>` + DIAS_SEMANA.map(diaInfo => {
        const dataStr = formatarDataChave(obterDataSemanaDia(app.semanaAtual, diaInfo.chave));
        return `<td>${renderizarCampoNotaPlanejamento(dataStr, true)}</td>`;
    }).join('');
    tbody.appendChild(trNotas);

    const inicioSemanaStr = formatarDataChave(obterInicioSemana(app.semanaAtual, app.anoAtual));
    const notaSemana = buscarNotaSemanaCalendario(inicioSemanaStr);
    const trNotaSemana = document.createElement('tr');
    trNotaSemana.className = 'linha-nota-semana-planejamento';
    trNotaSemana.innerHTML = `
        <td class="refeicao-nome">Nota da semana</td>
        <td colspan="7">
            <textarea class="textarea-nota-semana" aria-label="Nota da semana" placeholder="Nota para toda a semana" onblur="salvarNotaSemanaCalendario('${inicioSemanaStr}', this.value)">${escaparHtml(notaSemana?.nota || '')}</textarea>
        </td>
    `;
    tbody.appendChild(trNotaSemana);

    const dataInicioSemana = obterDataSemanaDia(app.semanaAtual, 'segunda');
    document.querySelector('#visao-semanal .tabela-container')?.insertAdjacentHTML(
        'afterend',
        renderizarResumoSemanaDiaria(dataInicioSemana)
    );
}

function atualizarCabecalhoSemanal() {
    const tabela = document.querySelector('#visao-semanal .tabela-semanal thead tr');
    if (!tabela) return;

    const inicio = obterInicioSemana(app.semanaAtual);
    const hojeStr = formatarDataChave(new Date());
    tabela.innerHTML = '<th>Refeicao</th>' + DIAS_SEMANA.map((dia, indice) => {
        const data = new Date(inicio);
        data.setDate(inicio.getDate() + indice);
        const classeHoje = formatarDataChave(data) === hojeStr ? 'coluna-hoje ' : '';
        const dataStr = formatarDataChave(data);
        return `<th class="${classeHoje}cabecalho-navegavel-dia" onclick="abrirDiaNaVisaoDiaria('${dataStr}')" title="Abrir visão diária">${dia.nome}<br><span class="data-cabecalho">${data.getDate()}/${data.getMonth() + 1}</span></th>`;
    }).join('');
}

function buscarPlanejamento(semana, dia, tipo) {
    return buscarPlanejamentos(semana, dia, tipo)[0] || null;
}

function buscarPlanejamentos(semana, dia, tipo) {
    const dataStr = formatarDataChave(obterDataSemanaDia(semana, dia));

    const planejamentosData = buscarPlanejamentosPorData(dataStr, tipo);
    const ids = new Set(planejamentosData.map(p => p.id));
    const planejamentosLegados = app.planejamentos.filter(p =>
        planejamentoPertenceAoAtivo(p) &&
        Number(p.semana) === Number(semana) &&
        normalizarDiaSemana(p.dia) === normalizarDiaSemana(dia) &&
        p.refeicao === tipo &&
        !ids.has(p.id)
    );

    return planejamentosData.concat(planejamentosLegados);
}

function buscarPlanejamentosPorSemana(semana, tipo) {
    return app.planejamentos.filter(p =>
        !planejamentoEhNotaDia(p) &&
        !planejamentoEhNotaSemana(p) &&
        normalizarGrupoPlanejamento(p?.grupo) === 'simplificado' &&
        p.tipo === 'mensal' &&
        Number(p.semana) === Number(semana) &&
        p.refeicao === tipo
    );
}

function buscarReceita(id) {
    return app.receitas.find(r => r.id === id);
}

function abrirModalPlanejar(semana, dia, tipo, data = '') {
    // Guardar contexto
    window.contextoPlanejar = {
        modo: 'semanal',
        grupo: obterGrupoPlanejamentoAtivo(),
        semana,
        dia: normalizarDiaSemana(dia),
        data: data || formatarDataChave(obterDataSemanaDia(semana, dia)),
        refeicao: tipo,
        planejamentoId: null,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function abrirModalPlanejarSemana(semana, tipo) {
    window.contextoPlanejar = {
        modo: 'mensal',
        grupo: 'simplificado',
        semana,
        dia: '',
        data: '',
        refeicao: tipo,
        planejamentoId: null,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function abrirModalPlanejarGeralDia(semana, dia) {
    window.contextoPlanejar = {
        modo: 'mensal',
        grupo: 'simplificado',
        semana,
        dia: normalizarDiaSemana(dia),
        data: '',
        refeicao: obterTipoUsoGeral(),
        planejamentoId: null,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function abrirEdicaoPlanejamento(id) {
    const plano = app.planejamentos.find(p => p.id === id);
    if (!plano) return;

    window.contextoPlanejar = {
        modo: plano.tipo || 'semanal',
        grupo: normalizarGrupoPlanejamento(plano.grupo),
        semana: plano.semana,
        dia: normalizarDiaSemana(plano.dia),
        data: plano.data || (plano.semana && plano.dia ? formatarDataChave(obterDataSemanaDia(plano.semana, plano.dia)) : ''),
        refeicao: plano.refeicao,
        planejamentoId: id,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function atualizarFiltrosModalSelecao() {
    const tipoSelect = document.getElementById('filtro-selecao-tipo');
    const categoriaSelect = document.getElementById('filtro-selecao-categoria');
    const tagSelect = document.getElementById('filtro-selecao-tag');

    if (tipoSelect) {
        const valorAtual = tipoSelect.value;
        tipoSelect.innerHTML = '<option value="">Todos os tipos</option>' +
            app.tiposRefeicao.map(tipo => `<option value="${escaparHtml(tipo)}">${escaparHtml(tipo)}</option>`).join('');
        tipoSelect.value = app.tiposRefeicao.includes(valorAtual) ? valorAtual : '';
    }

    if (categoriaSelect) {
        const valorAtual = categoriaSelect.value;
        const categorias = Array.from(new Set([
            ...app.categorias,
            ...app.categoriasRefeicoes,
            ...app.categoriasAlimentos,
        ])).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));

        categoriaSelect.innerHTML = '<option value="">Todas as categorias</option>' +
            categorias.map(categoria => `<option value="${escaparHtml(categoria)}">${escaparHtml(categoria)}</option>`).join('');
        categoriaSelect.value = categorias.includes(valorAtual) ? valorAtual : '';
    }

    if (tagSelect) {
        const valorAtual = tagSelect.value;
        tagSelect.innerHTML = '<option value="">Todas as tags</option>' +
            app.tags.map(tag => `<option value="${escaparHtml(tag)}">${escaparHtml(tag)}</option>`).join('');
        tagSelect.value = app.tags.includes(valorAtual) ? valorAtual : '';
    }
}

function selecionarFiltroItemModal(botao) {
    const input = document.getElementById('filtro-selecao-item');
    if (!input) return;

    document.querySelectorAll('.segmentos-selecao .segmento').forEach(item => {
        item.classList.remove('ativo');
    });

    botao.classList.add('ativo');
    input.value = botao.dataset.filtroItem || '';
    buscarReceitasModal();
}

function limparFiltrosModalSelecao() {
    const busca = document.getElementById('busca-selecionar');
    const item = document.getElementById('filtro-selecao-item');
    const tipo = document.getElementById('filtro-selecao-tipo');
    const categoria = document.getElementById('filtro-selecao-categoria');
    const tag = document.getElementById('filtro-selecao-tag');
    const ordenacao = document.getElementById('ordenacao-selecao');

    if (busca) busca.value = '';
    if (item) item.value = '';
    if (tipo) tipo.value = '';
    if (categoria) categoria.value = '';
    if (tag) tag.value = '';
    if (ordenacao) ordenacao.value = 'tipo';

    document.querySelectorAll('.segmentos-selecao .segmento').forEach(botao => {
        botao.classList.toggle('ativo', !botao.dataset.filtroItem);
    });

    buscarReceitasModal();
}

function alternarNovoItemPlanejamento(forcarAbrir = null) {
    const painel = document.getElementById('opcoes-novo-item-planejamento');
    if (!painel) return;

    const abrir = forcarAbrir === null ? painel.style.display === 'none' : Boolean(forcarAbrir);
    painel.style.display = abrir ? 'grid' : 'none';
}

function alternarOpcoesNovoItemSidebar(forcarAbrir = null) {
    const painel = document.getElementById('opcoes-novo-item-sidebar');
    const botao = document.getElementById('btn-novo-item-sidebar');
    if (!painel) return;

    const abrir = forcarAbrir === null ? painel.style.display === 'none' : Boolean(forcarAbrir);
    painel.style.display = abrir ? 'grid' : 'none';
    if (botao) botao.setAttribute('aria-expanded', String(abrir));
}

function iniciarNovoItemSidebar(itemTipo) {
    alternarOpcoesNovoItemSidebar(false);
    window.reabrirSelecaoAposCadastro = false;
    window.contextoPlanejar = null;

    if (itemTipo === 'alimento') {
        abrirModalAlimento();
        return;
    }

    if (itemTipo === 'refeicao') {
        abrirModalRefeicao();
        return;
    }

    abrirModalReceita();
}

function criarItemParaPlanejamento(itemTipo) {
    window.reabrirSelecaoAposCadastro = true;
    alternarNovoItemPlanejamento(false);
    fecharModal('modal-selecionar-receita');

    if (itemTipo === 'alimento') {
        abrirModalAlimento('', true);
        return;
    }

    if (itemTipo === 'refeicao') {
        abrirModalRefeicao('', true);
        return;
    }

    abrirModalReceita(true);
}

function reabrirSelecaoPlanejamentoAposCadastro() {
    if (!window.reabrirSelecaoAposCadastro || !window.contextoPlanejar) return;

    window.reabrirSelecaoAposCadastro = false;
    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function configurarSelecaoItemPlanejamento() {
    const lista = document.getElementById('lista-selecionar-receita');
    if (!lista || lista.dataset.listenerSelecao === 'true') return;

    lista.addEventListener('click', (evento) => {
        const botao = evento.target.closest('.btn-selecionar-linha');
        if (!botao || !lista.contains(botao)) return;

        const linha = botao.closest('.linha-selecao');
        const itemTipo = botao.dataset.itemTipo || linha?.dataset.itemTipo || '';
        const itemId = botao.dataset.itemId || linha?.dataset.itemId || '';
        selecionarItemParaPlano(itemTipo, itemId);
    });

    lista.dataset.listenerSelecao = 'true';
}

function renderizarReceitasModalSelecao() {
    const lista = document.getElementById('lista-selecionar-receita');
    configurarSelecaoItemPlanejamento();
    atualizarFiltrosModalSelecao();
    lista.innerHTML = '';

    if (normalizarDadosAlimentos()) {
        salvarDadosComAviso('Não foi possível salvar os dados normalizados.');
        salvarDadosSupabase().catch(error => {
            console.error('Erro ao salvar dados normalizados na nuvem:', error);
        });
    }

    if (app.receitas.length === 0 && app.refeicoes.length === 0 && app.alimentos.length === 0) {
        lista.innerHTML = '<div class="sem-resultados">Nenhuma receita, refeicao ou alimento cadastrado ainda.</div>';
        return;
    }

    obterItensOrdenadosModalSelecao().forEach(item => {
        lista.appendChild(criarLinhaModalSelecao(item));
    });

    atualizarCabecalhoOrdenacaoModalSelecao();
    buscarReceitasModal();
}

function ordenarModalSelecao(campo) {
    const ordenacao = document.getElementById('ordenacao-selecao');
    if (!ordenacao) return;

    if (ordenacao.value === campo) {
        window.direcaoOrdenacaoSelecao = window.direcaoOrdenacaoSelecao === 'desc' ? 'asc' : 'desc';
    } else {
        ordenacao.value = campo;
        window.direcaoOrdenacaoSelecao = 'asc';
    }

    renderizarReceitasModalSelecao();
}

function atualizarCabecalhoOrdenacaoModalSelecao() {
    const campo = document.getElementById('ordenacao-selecao')?.value || 'tipo';
    const direcao = window.direcaoOrdenacaoSelecao || 'asc';

    document.querySelectorAll('[data-ordenacao-selecao]').forEach(botao => {
        const ativo = botao.dataset.ordenacaoSelecao === campo;
        botao.classList.toggle('ativo', ativo);
        botao.setAttribute('aria-sort', ativo ? (direcao === 'asc' ? 'ascending' : 'descending') : 'none');
    });
}

function obterItensOrdenadosModalSelecao() {
    const itens = [
        ...app.receitas.map(receita => criarItemModalSelecao('receita', receita)),
        ...app.refeicoes.map(refeicao => criarItemModalSelecao('refeicao', refeicao)),
        ...app.alimentos.map(alimento => criarItemModalSelecao('alimento', alimento)),
    ];

    const ordenacao = document.getElementById('ordenacao-selecao')?.value || 'tipo';
    const direcao = window.direcaoOrdenacaoSelecao === 'desc' ? -1 : 1;
    const pesoTipo = { alimento: 1, receita: 2, refeicao: 3 };

    return itens.sort((a, b) => {
        if (ordenacao === 'nome') {
            return direcao * (a.nome.localeCompare(b.nome, 'pt-BR') ||
                (pesoTipo[a.itemTipo] - pesoTipo[b.itemTipo]));
        }

        if (ordenacao === 'categoria') {
            return direcao * (a.categoria.localeCompare(b.categoria, 'pt-BR') ||
                a.nome.localeCompare(b.nome, 'pt-BR'));
        }

        return direcao * ((pesoTipo[a.itemTipo] - pesoTipo[b.itemTipo]) ||
            a.nome.localeCompare(b.nome, 'pt-BR'));
    });
}

function criarItemModalSelecao(itemTipo, item) {
    const tipos = itemTipo === 'alimento' ? [] : obterTiposReceita(item);
    const tags = obterTagsReceita(item);

    return {
        itemTipo,
        id: item.id,
        nome: item.nome || '',
        categoria: item.categoria || '',
        tipos,
        tags,
    };
}

function obterRotuloItemModalSelecao(itemTipo) {
    if (itemTipo === 'alimento') return 'Alimento';
    if (itemTipo === 'refeicao') return 'Refeicao';
    return 'Receita';
}

function criarLinhaModalSelecao(item) {
    const div = document.createElement('div');
    div.className = `item-selecao linha-selecao linha-selecao-${item.itemTipo}`;
    div.dataset.itemTipo = item.itemTipo;
    div.dataset.itemId = item.id || '';
    div.dataset.nome = item.nome;
    div.dataset.tipos = item.tipos.join('|');
    div.dataset.categoria = item.categoria;
    div.dataset.tags = item.tags.join('|');

    const tipoClasse = item.itemTipo === 'alimento'
        ? 'badge-alimento'
        : item.itemTipo === 'refeicao'
            ? 'badge-refeicao'
            : 'badge-receita';
    const tagsHtml = item.tags.length > 0
        ? `<div class="tags-selecao">${item.tags.slice(0, 3).map(tag => renderizarBadgeTag(tag)).join('')}</div>`
        : '<div class="tags-selecao"></div>';

    div.innerHTML = `
        <div class="linha-selecao-identidade">
            <span class="icone-selecao" aria-hidden="true">${item.itemTipo === 'alimento' ? 'A' : item.itemTipo === 'refeicao' ? 'M' : 'R'}</span>
            <div class="linha-selecao-nome">
                <h3>${escaparHtml(item.nome)}</h3>
                ${tagsHtml}
            </div>
        </div>
        <span class="categoria-selecao">${escaparHtml(item.categoria || 'Sem categoria')}</span>
        <span class="badge-item ${tipoClasse}">${obterRotuloItemModalSelecao(item.itemTipo)}</span>
        <button type="button" class="btn-principal btn-selecionar-linha" aria-label="Selecionar ${escaparHtml(item.nome)}" title="Selecionar">
            +
        </button>
    `;

    const botaoSelecionar = div.querySelector('.btn-selecionar-linha');
    if (botaoSelecionar) {
        botaoSelecionar.dataset.itemTipo = item.itemTipo;
        botaoSelecionar.dataset.itemId = item.id || '';
    }

    return div;
}

function selecionarReceitaParaPlano(receitaId) {
    selecionarItemParaPlano('receita', receitaId);
}

function selecionarItemParaPlano(itemTipo, itemId) {
    try {
        const ctx = window.contextoPlanejar;
        if (!ctx) {
            alert('Nao foi possivel identificar onde adicionar este item. Clique em Adicionar novamente.');
            return;
        }

        if (!buscarItemPorTipo(itemTipo, itemId)) {
            alert('Este item nao foi encontrado. Atualize a lista e tente novamente.');
            return;
        }

        const planejamentoExistente = ctx.planejamentoId
            ? app.planejamentos.find(p => p.id === ctx.planejamentoId)
            : null;

        if (planejamentoExistente) {
            const agora = new Date().toISOString();
            planejamentoExistente.itemTipo = itemTipo;
            planejamentoExistente.itemId = itemId;
            planejamentoExistente.receitaId = itemTipo === 'receita' ? itemId : '';
            planejamentoExistente.grupo = normalizarGrupoPlanejamento(ctx.grupo || planejamentoExistente.grupo);
            planejamentoExistente.refeicao = ctx.refeicao;
            planejamentoExistente.data = ctx.data || '';
            planejamentoExistente.semana = ctx.semana || planejamentoExistente.semana;
            planejamentoExistente.dia = ctx.dia || '';
            planejamentoExistente.tipo = ctx.modo === 'calendario'
                ? 'calendario'
                : ctx.modo === 'mensal'
                    ? 'mensal'
                    : 'semanal';
            planejamentoExistente.dataAtualizacao = agora;
            salvarDados();
            fecharModal('modal-selecionar-receita');
            renderizarAposPlanejamento(ctx.modo);
            console.log('Planejamento atualizado:', planejamentoExistente);
            return;
        }

        const isCalendario = ctx.modo === 'calendario';
        const isMensal = ctx.modo === 'mensal';

        const agora = new Date().toISOString();
        const planeamento = {
            id: 'plan_' + Date.now(),
            grupo: normalizarGrupoPlanejamento(ctx.grupo || app.planejamentoAtivo),
            itemTipo,
            itemId,
            receitaId: itemTipo === 'receita' ? itemId : '',
            refeicao: ctx.refeicao,
            tipo: isCalendario ? 'calendario' : isMensal ? 'mensal' : 'semanal',
            data: isMensal ? '' : ctx.data,
            semana: ctx.semana,
            dia: ctx.dia || '',
            dataCriacao: agora,
            dataAtualizacao: agora,
        };

        app.planejamentos.push(planeamento);
        removerExclusao('planejamentos', chavePlanejamento(planeamento));
        salvarDados();
        fecharModal('modal-selecionar-receita');
        renderizarAposPlanejamento(ctx.modo);

        console.log('Refeicao planejada:', planeamento);
    } catch (error) {
        console.error('Erro ao selecionar item para o planejamento:', error);
        const detalhe = error?.message ? ` Detalhe: ${error.message}` : '';
        alert(`Nao foi possivel adicionar este item.${detalhe}`);
    }
}

function renderizarAposPlanejamento(modo) {
    [
        ['semanal', renderizarSemanal],
        ['mensal', renderizarMensal],
        ['diaria', renderizarDiaria],
        ['calendario', renderizarCalendario],
        ['contagem', renderizarContagemAlimentos],
    ].forEach(([nome, renderizar]) => {
        try {
            renderizar();
        } catch (error) {
            console.error(`Erro ao renderizar ${nome} apos alterar planejamento:`, error);
        }
    });
}

function removerPlanejamento(id) {
    if (confirm('Remover este planejamento?')) {
        const plano = app.planejamentos.find(p => p.id === id);
        if (plano) registrarExclusao('planejamentos', chavePlanejamento(plano));
        app.planejamentos = app.planejamentos.filter(p => p.id !== id);
        salvarDadosComAviso('Não foi possível salvar a remoção.');
        renderizarTudoAposSync();
    }
}

/* Navegacao de semanas */
function semanaAnterior() {
    navegarSemana(-1);
    renderizarSemanal();
}

function proxSemana() {
    navegarSemana(1);
    renderizarSemanal();
}

function navegarSemana(direcao) {
    const domingo = obterInicioSemana(app.semanaAtual, app.anoAtual);
    domingo.setDate(domingo.getDate() + (direcao * 7) + 6);
    app.anoAtual = domingo.getFullYear();
    app.semanaAtual = obterNumeroSemana(domingo);
}

function mudarDataSemanal(data) {
    if (!data) return;

    const dataSelecionada = criarDataLocal(data);
    app.anoAtual = dataSelecionada.getFullYear();
    app.semanaAtual = obterNumeroSemana(dataSelecionada);
    atualizarTituloSemana();
    renderizarSemanal();
}

function irParaSemanaAtual() {
    const hoje = new Date();
    app.anoAtual = hoje.getFullYear();
    app.semanaAtual = obterNumeroSemana(hoje);
    atualizarTituloSemana();
    renderizarSemanal();
}

function atualizarTituloSemana() {
    const inicio = obterInicioSemana(app.semanaAtual, app.anoAtual);
    const fim = new Date(inicio);
    fim.setDate(inicio.getDate() + 6);
    const mesmoMes = inicio.getMonth() === fim.getMonth() && inicio.getFullYear() === fim.getFullYear();
    const inicioTexto = mesmoMes
        ? String(inicio.getDate())
        : `${inicio.getDate()} ${inicio.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}`;
    document.getElementById('periodo-semanal').textContent =
        `${inicioTexto}–${fim.getDate()} de ${fim.toLocaleDateString('pt-BR', { month: 'long' })} de ${fim.getFullYear()}`;
    const inputData = document.getElementById('data-semanal');
    if (inputData) inputData.value = formatarDataChave(inicio);
}

/* ==================== VISAO MENSAL ====================
   Renderiza itens associados a semanas do mes */

function obterSemanasMesPlanejamento() {
    const primeiroDiaMes = new Date(app.anoAtual, app.mesAtual, 1);
    const ultimoDiaMes = new Date(app.anoAtual, app.mesAtual + 1, 0);
    const cursor = new Date(primeiroDiaMes);
    cursor.setDate(primeiroDiaMes.getDate() - obterIndiceSemanaSegunda(primeiroDiaMes));

    const semanas = [];
    while (cursor <= ultimoDiaMes) {
        const inicio = new Date(cursor);
        const fim = new Date(cursor);
        fim.setDate(cursor.getDate() + 6);
        semanas.push({
            indice: semanas.length + 1,
            numero: obterNumeroSemana(inicio),
            inicio,
            fim,
        });
        cursor.setDate(cursor.getDate() + 7);
    }

    return semanas;
}

function formatarIntervaloSemanaCurto(semana) {
    const mesmoMes = semana.inicio.getMonth() === semana.fim.getMonth();
    const inicio = mesmoMes
        ? String(semana.inicio.getDate())
        : `${semana.inicio.getDate()}/${semana.inicio.getMonth() + 1}`;
    const fim = `${semana.fim.getDate()}/${semana.fim.getMonth() + 1}`;
    return `${inicio} a ${fim}`;
}

function renderizarMensal() {
    const container = document.getElementById('container-semanas-mensais');
    container.innerHTML = '';
    atualizarTituloMes();

    const semanas = obterSemanasMesPlanejamento();
    const hoje = formatarDataChave(new Date());
    const semanaAtual = semanas.find(semana =>
        formatarDataChave(semana.inicio) <= hoje && hoje <= formatarDataChave(semana.fim)
    );
    const wrapper = document.createElement('div');
    wrapper.className = 'semana-mensal planejamento-mensal-semanas';

    const table = document.createElement('table');
    table.className = 'tabela-semanal tabela-mensal-semanas';
    table.innerHTML = `
        <thead>
            <tr>
                <th>Semana</th>
                ${semanas.map(semana => `
                    <th class="${semana === semanaAtual ? 'coluna-hoje ' : ''}cabecalho-navegavel-semana" onclick="abrirSemanaNaVisaoSemanal('${formatarDataChave(semana.inicio)}')" title="Abrir visão semanal">
                        ${semana.indice}
                        <br>
                        <span class="data-cabecalho">(${formatarIntervaloSemanaCurto(semana)})</span>
                    </th>
                `).join('')}
            </tr>
        </thead>
        <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody');
    app.tiposUso.forEach(tipo => {
        const tr = document.createElement('tr');
        const corTipo = gerarCorTipo(tipo, 'tiposUso');
        let html = `<td class="refeicao-nome refeicao-nome-colorida" style="--tipo-cor:${corTipo};--tipo-texto:${corTextoParaFundo(corTipo)};">${escaparHtml(tipo)}</td>`;

        semanas.forEach(semana => {
            let planos = buscarPlanejamentosPorSemana(semana.numero, tipo);
            if (String(tipo).trim().toLowerCase() === String(obterTipoUsoGeral()).trim().toLowerCase()) {
                planos = buscarPlanejamentosGeraisCalendarioSemana(semana.numero, tipo);
            }
            const tipoParam = encodeURIComponent(tipo);
            const classeSemanaAtual = semana === semanaAtual ? 'coluna-hoje' : '';

            if (planos.length > 0) {
                html += `
                    <td class="${classeSemanaAtual}">
                        ${renderizarListaPlanejamentos(planos, true)}
                        <button class="btn-adicionar-mini" aria-label="Adicionar item" title="Adicionar item" onclick="abrirModalPlanejarSemana('${semana.numero}', decodeURIComponent('${tipoParam}'))">
                            +
                        </button>
                    </td>
                `;
            } else {
                html += `
                    <td class="celula-vazia ${classeSemanaAtual}" onclick="abrirModalPlanejarSemana('${semana.numero}', decodeURIComponent('${tipoParam}'))">
                        <span class="btn-add-celula">+</span>
                    </td>
                `;
            }
        });

        tr.innerHTML = html;
        tbody.appendChild(tr);
    });

    const trNotasSemanas = document.createElement('tr');
    trNotasSemanas.className = 'linha-notas-semanas-mensal';
    trNotasSemanas.innerHTML = `<td class="refeicao-nome">Notas da semana</td>` + semanas.map(semana => {
        const inicioStr = formatarDataChave(semana.inicio);
        const nota = buscarNotaSemanaCalendario(inicioStr);
        const classeSemanaAtual = semana === semanaAtual ? 'coluna-hoje' : '';
        return `<td class="${classeSemanaAtual}">
            <textarea class="textarea-nota-semana" aria-label="Nota da semana ${semana.numero}" placeholder="Nota da semana" onblur="salvarNotaSemanaCalendario('${inicioStr}', this.value)">${escaparHtml(nota?.nota || '')}</textarea>
        </td>`;
    }).join('');
    tbody.appendChild(trNotasSemanas);

    wrapper.appendChild(table);
    container.appendChild(wrapper);
    renderizarPainelReceitasMes();
    renderizarPainelRegistrosMes();
}

function renderizarPainelRegistrosMes() {
    const painel = document.getElementById('painel-registros-mes');
    if (!painel) return;

    const titulo = document.getElementById('painel-registros-mes-titulo');
    const contagem = document.getElementById('painel-registros-mes-contagem');
    const lista = document.getElementById('painel-registros-mes-lista');
    const ano = app.anoAtual;
    const mes = app.mesAtual;
    const periodo = new Date(ano, mes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const periodoTexto = `${periodo.charAt(0).toUpperCase()}${periodo.slice(1)}`;

    if (titulo) titulo.textContent = `Registros de ${periodoTexto}`;

    const registros = obterRegistrosDoMes(ano, mes).sort((a, b) =>
        String(a.data || '').localeCompare(String(b.data || '')) ||
        String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''))
    );

    if (contagem) {
        contagem.textContent = `${registros.length} ${registros.length === 1 ? 'registro' : 'registros'}`;
    }
    if (!lista) return;

    if (!registros.length) {
        lista.innerHTML = '<p class="painel-receitas-mes-vazio">Nenhum registro feito neste mês.</p>';
        return;
    }

    lista.innerHTML = `<ul class="painel-registros-mes-lista">${registros.map(registro => `
        <li class="painel-registro-mes">
            <span class="painel-registro-mes-data" title="${escaparHtml(formatarDataRegistro(registro.data))}">${escaparHtml(formatarDataRegistro(registro.data, { day: '2-digit', month: '2-digit' }))}</span>
            <span class="badge-tipo-registro ${classeTipoRegistro(registro.tipo)}">${escaparHtml(rotuloTipoRegistro(registro.tipo))}</span>
            <span class="painel-registro-mes-conteudo">
                <strong>${escaparHtml(registro.nome)}</strong>
                ${registro.observacao ? `<small>${escaparHtml(registro.observacao)}</small>` : ''}
            </span>
        </li>`).join('')}</ul>`;
}

function renderizarPainelReceitasMes() {
    const painel = document.getElementById('painel-receitas-mes');
    if (!painel) return;

    const titulo = document.getElementById('painel-receitas-mes-titulo');
    const contagem = document.getElementById('painel-receitas-mes-contagem');
    const lista = document.getElementById('painel-receitas-mes-lista');
    const mes = app.mesAtual + 1;
    const ano = app.anoAtual;
    const periodo = new Date(ano, app.mesAtual, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

    if (titulo) {
        titulo.textContent = `Receitas agendadas para ${periodo.charAt(0).toUpperCase()}${periodo.slice(1)}`;
    }
    if (!lista) return;

    const agenda = window.NucleoCardapio.listarAgendaPorMes(app.agendaReceitas, app.receitas, ano);
    const doMes = agenda.meses[mes] || [];
    const todos = agenda.todos || [];
    const porId = new Map();
    doMes.concat(todos).forEach(receita => {
        if (!porId.has(String(receita.id))) porId.set(String(receita.id), receita);
    });
    const receitas = Array.from(porId.values()).sort((a, b) =>
        String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }) ||
        String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR')
    );
    const idsTodos = new Set(todos.map(receita => String(receita.id)));

    if (contagem) {
        contagem.textContent = `${receitas.length} ${receitas.length === 1 ? 'receita' : 'receitas'}`;
    }

    if (!receitas.length) {
        lista.innerHTML = '<p class="painel-receitas-mes-vazio">Nenhuma receita agendada para este mês.</p>';
        return;
    }

    lista.innerHTML = `<div class="painel-receitas-mes-chips">${receitas.map(receita => {
        const cor = gerarCorCategoria(receita.categoria || 'Receita', 'receita');
        const corTexto = corTextoParaFundo(cor);
        const tambemTodos = idsTodos.has(String(receita.id));
        return `<span class="painel-receitas-mes-item">
            <button type="button" class="painel-receitas-mes-chip" style="--chip-cor:${cor};--chip-texto:${corTexto};" onclick="abrirFichaLivro('${escaparAtributoJs(receita.id)}')" title="Abrir ficha de ${escaparHtml(receita.nome)}">${escaparHtml(receita.nome)}</button>
            ${tambemTodos ? '<span class="painel-receitas-mes-selo">Todos os meses</span>' : ''}
        </span>`;
    }).join('')}</div>`;
}
function atualizarTituloMes() {
    document.getElementById('periodo-mensal').textContent =
        new Date(app.anoAtual, app.mesAtual, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const inputData = document.getElementById('data-mensal');
    if (inputData) inputData.value = formatarDataChave(new Date(app.anoAtual, app.mesAtual, 1));
}

function mesAnterior() {
    if (app.mesAtual === 0) {
        app.mesAtual = 11;
        app.anoAtual--;
    } else {
        app.mesAtual--;
    }
    renderizarMensal();
}

function proxMes() {
    if (app.mesAtual === 11) {
        app.mesAtual = 0;
        app.anoAtual++;
    } else {
        app.mesAtual++;
    }
    renderizarMensal();
}

function mudarDataMensal(data) {
    if (!data) return;

    const dataSelecionada = criarDataLocal(data);
    app.mesAtual = dataSelecionada.getMonth();
    app.anoAtual = dataSelecionada.getFullYear();
    renderizarMensal();
}

function abrirSemanaNaVisaoSemanal(data) {
    if (!data) return;
    const dataSelecionada = criarDataLocal(data);
    app.anoAtual = dataSelecionada.getFullYear();
    app.semanaAtual = obterNumeroSemana(dataSelecionada);
    mostrarVisao('semanal');
}

function irParaMesAtual() {
    const hoje = new Date();
    app.mesAtual = hoje.getMonth();
    app.anoAtual = hoje.getFullYear();
    renderizarMensal();
}

/* ==================== VISAO DIARIA ====================
   Refeições de um dia especifico */

let dataDiaria = new Date();

function renderizarItemPlanejamentoDiario(plano) {
    const { tipo: tipoItem, item } = buscarItemPlanejamento(plano);

    if (!item) {
        return `
            <div class="item-planejamento-diario">
                <div class="conteudo-planejamento">
                    <p><strong>Item removido</strong></p>
                </div>
                <button type="button" class="btn-menu-planejamento" aria-label="Acoes do item" title="Acoes do item" aria-expanded="false" onclick="event.stopPropagation(); alternarMenuPlanejamento(this)">&#8942;</button>
                <div class="acoes-planejamento">
                    <button onclick="abrirEdicaoPlanejamento('${plano.id}')">Editar</button>
                    <button onclick="removerPlanejamento('${plano.id}')" class="btn-acao-remover">Remover</button>
                </div>
            </div>
        `;
    }

    return `
        <div class="item-planejamento-diario" style="--categoria-cor:${gerarCorCategoria(item.categoria || tipoItem, tipoItem)};">
            <div class="conteudo-planejamento">
                <p><strong>${escaparHtml(item.nome)}</strong></p>
            </div>
            <button type="button" class="btn-menu-planejamento" aria-label="Acoes de ${escaparHtml(item.nome)}" title="Acoes do item" aria-expanded="false" onclick="event.stopPropagation(); alternarMenuPlanejamento(this)">&#8942;</button>
            <div class="acoes-planejamento">
                <button onclick="abrirEdicaoPlanejamento('${plano.id}')">Editar</button>
                <button onclick="removerPlanejamento('${plano.id}')" class="btn-acao-remover">Remover</button>
            </div>
        </div>
    `;
}

function renderizarGrupoDiario(grupo, dataString, tipo) {
    const planos = buscarPlanejamentosPorDataGrupo(dataString, tipo, grupo.id);
    const tipoParam = encodeURIComponent(tipo);
    const itensHtml = planos.length > 0
        ? planos.map(renderizarItemPlanejamentoDiario).join('')
        : '<p class="sem-planejamento-diario">Sem refeicao planejada</p>';

    return `
        <section class="grupo-diaria grupo-diaria-${grupo.id}">
            <h4>${escaparHtml(grupo.nome)}</h4>
            ${itensHtml}
            <button onclick="abrirModalPlanejarData('${dataString}', decodeURIComponent('${tipoParam}'), '${grupo.id}')">
                Adicionar
            </button>
        </section>
    `;
}

function renderizarResumoSemanaDiaria(data) {
    const semana = obterNumeroSemana(data);
    const inicio = obterInicioSemana(semana, data.getFullYear());
    const fim = new Date(inicio);
    fim.setDate(inicio.getDate() + 6);
    const intervalo = `${inicio.getDate()}/${inicio.getMonth() + 1} a ${fim.getDate()}/${fim.getMonth() + 1}`;
    const colunas = app.tiposUso.map(tipo => {
        const corTipo = gerarCorTipo(tipo, 'tiposUso');
        const planos = String(tipo).trim().toLowerCase() === String(obterTipoUsoGeral()).trim().toLowerCase()
            ? buscarPlanejamentosGeraisCalendarioSemana(semana, tipo)
            : buscarPlanejamentosPorSemana(semana, tipo);
        const tipoParam = encodeURIComponent(tipo);
        const itensHtml = planos.length > 0
            ? renderizarListaPlanejamentos(planos, true)
            : '<p class="sem-planejamento-diario">Sem planejamento</p>';

        return `
            <div class="coluna-semana-diaria">
                <div class="tipo-uso-semana-diaria" style="--tipo-cor:${corTipo};--tipo-texto:${corTextoParaFundo(corTipo)};">${escaparHtml(tipo)}</div>
                <div class="planejamentos-semana-diaria">${itensHtml}</div>
                <button onclick="abrirModalPlanejarSemana('${semana}', decodeURIComponent('${tipoParam}'))">
                    Adicionar
                </button>
            </div>
        `;
    }).join('');

    return `
        <section class="card-diario card-semana-diaria">
            <h3>Semana ${semana} <span>${intervalo}</span></h3>
            <div class="grade-semana-diaria">
                ${colunas}
            </div>
        </section>
    `;
}

function renderizarDiaria() {
    const container = document.getElementById('container-diaria');
    container.innerHTML = '';

    // Formatar data
    const opcoes = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const dataFormatada = dataDiaria.toLocaleDateString('pt-BR', opcoes);
    document.getElementById('periodo-diario').textContent =
        dataFormatada.charAt(0).toUpperCase() + dataFormatada.slice(1);

    // Buscar refeicoes planejadas para essa data
    const dataString = formatarDataChave(dataDiaria);
    const inputData = document.getElementById('data-diaria');
    if (inputData) inputData.value = dataString;

    const blocoNotas = document.createElement('div');
    blocoNotas.className = 'card-diario card-notas-planejamento';
    blocoNotas.innerHTML = renderizarCampoNotaPlanejamento(dataString);
    container.appendChild(blocoNotas);

    app.tiposRefeicao.forEach(tipo => {
        const card = document.createElement('div');
        const corTipo = gerarCorTipo(tipo, 'tiposRefeicao');
        card.className = 'card-diario';
        card.style.setProperty('--tipo-cor', corTipo);
        card.style.setProperty('--tipo-texto', corTextoParaFundo(corTipo));
        card.innerHTML = `
            <h3>${escaparHtml(tipo)}</h3>
            <div class="grupos-diaria">
                ${app.planejamentosGrupos.map(grupo => renderizarGrupoDiario(grupo, dataString, tipo)).join('')}
            </div>
        `;

        container.appendChild(card);
    });

    container.insertAdjacentHTML('beforeend', renderizarResumoSemanaDiaria(dataDiaria));
}

function diaAnterior() {
    dataDiaria.setDate(dataDiaria.getDate() - 1);
    renderizarDiaria();
}

function proximoDia() {
    dataDiaria.setDate(dataDiaria.getDate() + 1);
    renderizarDiaria();
}

function mudarDataDiaria(data) {
    if (!data) return;
    dataDiaria = new Date(data + 'T00:00:00');
    renderizarDiaria();
}

function irParaDiaAtual() {
    dataDiaria = new Date();
    renderizarDiaria();
}

function abrirDiaNaVisaoDiaria(data) {
    if (!data) return;
    dataDiaria = criarDataLocal(data);
    mostrarVisao('diaria');
}

function abrirModalPlanejarData(data, tipo, grupo = '') {
    const semanaDia = obterSemanaDiaPorData(criarDataLocal(data));
    window.contextoPlanejar = {
        modo: 'calendario',
        grupo: grupo ? normalizarGrupoPlanejamento(grupo) : 'simplificado',
        data,
        semana: semanaDia.semana,
        dia: semanaDia.dia,
        refeicao: tipo,
        planejamentoId: null,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function selecionarReceitaParaPlanoDia(receitaId) {
    selecionarReceitaParaPlano(receitaId);
}

/* ==================== VISAO CALENDARIO ====================
   Calendario interativo com datas */

let mesCalendario = new Date().getMonth();
let anoCalendario = new Date().getFullYear();
let dataSelecionada = null;
let modoCalendario = 'semana';

function alterarModoCalendario(modo) {
    modoCalendario = modo === 'dia' ? 'dia' : 'semana';
    if (modoCalendario === 'dia' && !dataSelecionada) {
        const hoje = new Date();
        dataSelecionada = hoje.getMonth() === mesCalendario && hoje.getFullYear() === anoCalendario
            ? hoje
            : new Date(anoCalendario, mesCalendario, 1);
    }
    renderizarCalendario();
}

function renderizarCalendario() {
    const container = document.getElementById('calendario');
    container.innerHTML = '';
    container.classList.toggle('calendario-modo-dia', modoCalendario === 'dia');
    container.classList.toggle('calendario-modo-semana', modoCalendario === 'semana');

    document.querySelectorAll('[data-modo-calendario]').forEach(botao => {
        botao.classList.toggle('ativo', botao.dataset.modoCalendario === modoCalendario);
    });
    const detalhes = document.getElementById('detalhes-data');
    if (detalhes) detalhes.style.display = '';

    document.getElementById('periodo-calendario').textContent =
        new Date(anoCalendario, mesCalendario, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    document.getElementById('data-calendario').value =
        formatarDataChave(new Date(anoCalendario, mesCalendario, 1));

    const cabecalho = document.createElement('div');
    cabecalho.className = 'cabecalho-calendario';
    cabecalho.innerHTML = DIAS_SEMANA.map(dia => `<span>${dia.nome}</span>`).join('');
    container.appendChild(cabecalho);

    // A grade usa semanas completas, de segunda a domingo.
    const primeiro = new Date(anoCalendario, mesCalendario, 1);
    const inicioGrade = new Date(primeiro);
    inicioGrade.setDate(primeiro.getDate() - obterIndiceSemanaSegunda(primeiro));

    for (let indiceSemana = 0; indiceSemana < 6; indiceSemana++) {
        const inicioSemana = new Date(inicioGrade);
        inicioSemana.setDate(inicioGrade.getDate() + indiceSemana * 7);
        container.appendChild(criarLinhaSemanaCalendario(inicioSemana));
    }

    // Atualizar detalhes se tem data selecionada
    if (dataSelecionada) {
        atualizarDetalhesData(dataSelecionada);
    }
}

function criarLinhaSemanaCalendario(inicioSemana) {
    const secao = document.createElement('section');
    secao.className = 'semana-calendario';

    const dias = document.createElement('div');
    dias.className = 'dias-semana-calendario';
    for (let indice = 0; indice < 7; indice++) {
        const data = new Date(inicioSemana);
        data.setDate(inicioSemana.getDate() + indice);
        dias.appendChild(criarDiaCalendario(data, modoCalendario === 'dia'));
    }

    secao.appendChild(dias);
    if (modoCalendario === 'semana') {
        secao.insertAdjacentHTML('beforeend', renderizarFaixaSemanaCalendario(inicioSemana));
    }
    return secao;
}

function criarDiaCalendario(data, exibirItensGerais = false) {
    const div = document.createElement('div');
    div.className = 'dia-calendario';
    const outroMes = data.getMonth() !== mesCalendario;

    if (outroMes) {
        div.classList.add('outro-mes');
    }

    const hoje = new Date();
    if (hoje.toDateString() === data.toDateString()) div.classList.add('hoje');
    if (dataSelecionada && dataSelecionada.toDateString() === data.toDateString()) div.classList.add('selecionado');

    if (exibirItensGerais) {
        div.classList.add('dia-calendario-geral');
        const dataStr = formatarDataChave(data);
        const planosGerais = buscarPlanejamentosGeraisCalendarioData(dataStr);
        div.innerHTML = `
            <span class="numero-dia-calendario">${data.getDate()}</span>
            <div class="itens-dia-calendario">
                ${planosGerais.length > 0 ? renderizarListaPlanejamentos(planosGerais, true) : ''}
            </div>
            <button type="button" onclick="event.stopPropagation(); adicionarItemDiaCalendario('${dataStr}')" aria-label="Adicionar item em ${data.getDate()}">+</button>
        `;
        div.onclick = () => selecionarDataCalendario(data);
    } else {
        div.textContent = data.getDate();
        div.onclick = () => selecionarDataCalendario(data);
    }

    const dataStr = formatarDataChave(data);
    if (app.tiposRefeicao.some(tipo => buscarPlanejamentosPorDataGrupo(dataStr, tipo, 'simplificado').length > 0)) {
        div.classList.add('com-refeicao');
    }
    if (buscarNotaPlanejamentoPorData(dataStr)) div.classList.add('com-nota');

    return div;
}

function obterTipoUsoGeral() {
    return app.tiposUso.find(tipo => tipo.trim().toLowerCase() === 'geral') || '';
}

function buscarPlanejamentosGeraisCalendarioData(dataStr) {
    const tipoGeral = obterTipoUsoGeral();
    if (!tipoGeral) return [];

    const data = criarDataLocal(dataStr);
    const semanaDia = obterSemanaDiaPorData(data);
    const tipoNormalizado = tipoGeral.trim().toLowerCase();

    return app.planejamentos.filter(plano => {
        if (
            normalizarGrupoPlanejamento(plano?.grupo) !== 'simplificado' ||
            String(plano.refeicao || '').trim().toLowerCase() !== tipoNormalizado
        ) {
            return false;
        }

        const diaPlano = String(plano.dia || '').trim();
        const geralDoDiaNaSemana =
            plano.tipo === 'mensal' &&
            Boolean(diaPlano) &&
            Number(plano.semana) === Number(semanaDia.semana) &&
            normalizarDiaSemana(diaPlano) === semanaDia.dia;
        const geralDoCalendarioNaData =
            plano.tipo === 'calendario' &&
            Boolean(diaPlano) &&
            plano.data === dataStr;

        return geralDoDiaNaSemana || geralDoCalendarioNaData;
    });
}

function buscarPlanejamentosGeraisCalendarioSemana(semana, tipoGeral) {
    const tipoNormalizado = String(tipoGeral || '').trim().toLowerCase();
    return app.planejamentos.filter(plano =>
        normalizarGrupoPlanejamento(plano?.grupo) === 'simplificado' &&
        ['mensal', 'calendario'].includes(plano.tipo) &&
        Number(plano.semana) === Number(semana) &&
        String(plano.refeicao || '').trim().toLowerCase() === tipoNormalizado &&
        !String(plano.dia || '').trim()
    );
}

function adicionarItemDiaCalendario(dataStr) {
    const tipoGeral = obterTipoUsoGeral();
    if (!tipoGeral) {
        alert('Cadastre o tipo de uso Geral antes de adicionar um item no calendario.');
        return;
    }

    const data = criarDataLocal(dataStr);
    const semanaDia = obterSemanaDiaPorData(data);
    window.contextoPlanejar = {
        modo: 'mensal',
        grupo: 'simplificado',
        semana: semanaDia.semana,
        dia: semanaDia.dia,
        data: '',
        refeicao: tipoGeral,
        planejamentoId: null,
    };
    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function buscarNotaSemanaCalendario(inicioStr) {
    return app.planejamentos.find(plano => planejamentoEhNotaSemana(plano) && plano.data === inicioStr) || null;
}

function salvarNotaSemanaCalendario(inicioStr, texto) {
    const nota = buscarNotaSemanaCalendario(inicioStr);
    const conteudo = String(texto || '');

    if (!conteudo.trim()) {
        if (nota) {
            registrarExclusao('planejamentos', chavePlanejamento(nota));
            app.planejamentos = app.planejamentos.filter(plano => plano !== nota);
            salvarDados();
        }
        return;
    }

    const data = criarDataLocal(inicioStr);
    const agora = new Date().toISOString();
    if (nota) {
        nota.nota = conteudo;
        nota.dataAtualizacao = agora;
    } else {
        const novoPlano = {
            id: `nota_semana_${inicioStr}`,
            grupo: '',
            itemTipo: TIPO_PLANEJAMENTO_NOTA_SEMANA,
            itemId: '',
            receitaId: '',
            refeicao: REFEICAO_NOTA_SEMANA,
            tipo: 'nota-semana',
            data: inicioStr,
            semana: obterNumeroSemana(data),
            dia: '',
            nota: conteudo,
            dataCriacao: agora,
            dataAtualizacao: agora,
        };
        app.planejamentos.push(novoPlano);
        removerExclusao('planejamentos', chavePlanejamento(novoPlano));
    }
    salvarDados();
}

function adicionarItemSemanaCalendario(semana) {
    const tipo = obterTipoUsoGeral();
    if (!tipo) {
        alert('Cadastre o tipo de uso Geral antes de adicionar um item no calendario.');
        return;
    }
    window.contextoPlanejar = {
        modo: 'mensal',
        grupo: 'simplificado',
        semana,
        dia: '',
        data: '',
        refeicao: tipo,
        planejamentoId: null,
    };

    renderizarReceitasModalSelecao();
    abrirModal('modal-selecionar-receita');
}

function renderizarFaixaSemanaCalendario(inicioSemana) {
    const inicioStr = formatarDataChave(inicioSemana);
    const fim = new Date(inicioSemana);
    fim.setDate(inicioSemana.getDate() + 6);
    const semana = obterNumeroSemana(inicioSemana);
    const nota = buscarNotaSemanaCalendario(inicioStr);
    const tipoGeral = obterTipoUsoGeral();
    const planos = tipoGeral ? buscarPlanejamentosGeraisCalendarioSemana(semana, tipoGeral) : [];
    const itens = planos.length > 0
        ? renderizarListaPlanejamentos(planos, true)
        : '<span class="sem-itens-semana">Sem itens</span>';

    return `
        <div class="faixa-semana-calendario">
            <div class="identificacao-semana-calendario cabecalho-semana-clicavel"
                 role="button" tabindex="0"
                 onclick="abrirSemanaNaVisaoSemanal('${inicioStr}')"
                 onkeydown="if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); abrirSemanaNaVisaoSemanal('${inicioStr}'); }"
                 title="Abrir esta semana na visão semanal">
                <strong>Semana ${semana}</strong>
                <span>${inicioSemana.getDate()}/${inicioSemana.getMonth() + 1} a ${fim.getDate()}/${fim.getMonth() + 1}</span>
            </div>
            <button type="button" onclick="adicionarItemSemanaCalendario('${semana}')" aria-label="Adicionar item na semana ${semana}" title="Adicionar item"><span aria-hidden="true">+</span></button>
            <div class="itens-semana-calendario" aria-label="Itens planejados">${itens}</div>
            <div class="nota-semana-calendario">
                <textarea aria-label="Nota para toda a semana ${semana}" placeholder="Nota para toda a semana" onblur="salvarNotaSemanaCalendario('${inicioStr}', this.value)">${escaparHtml(nota?.nota || '')}</textarea>
            </div>
        </div>
    `;
}

function selecionarDataCalendario(data) {
    dataSelecionada = data;
    renderizarCalendario();
}

function atualizarDetalhesData(data) {
    const dataStr = formatarDataChave(data);
    const opcoes = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('data-selecionada').textContent = 
        data.toLocaleDateString('pt-BR', opcoes).charAt(0).toUpperCase() +
        data.toLocaleDateString('pt-BR', opcoes).slice(1);

    const refeicoes = document.getElementById('refeicoes-data');
    refeicoes.innerHTML = '';

    const blocoNotas = document.createElement('div');
    blocoNotas.className = 'detalhes-notas-planejamento';
    blocoNotas.innerHTML = renderizarCampoNotaPlanejamento(dataStr);
    refeicoes.appendChild(blocoNotas);

    app.tiposRefeicao.forEach(tipo => {
        const planos = buscarPlanejamentosPorDataGrupo(dataStr, tipo, 'simplificado');

        const div = document.createElement('div');
        div.className = 'item-refeicao-data';

        if (planos.length > 0) {
            div.innerHTML = `
                <strong>${tipo}:</strong>
                <div class="lista-planejamentos-data">
                    ${planos.map(plano => {
                        const { item } = buscarItemPlanejamento(plano);
                        return `
                            <div class="linha-planejamento-data">
                                <span>${item ? escaparHtml(item.nome) : 'Item removido'}</span>
                                <button type="button" class="btn-menu-planejamento" aria-label="Acoes do item" title="Acoes do item" aria-expanded="false" onclick="event.stopPropagation(); alternarMenuPlanejamento(this)">&#8942;</button>
                                <div class="acoes-planejamento">
                                    <button onclick="abrirEdicaoPlanejamento('${plano.id}')">Editar</button>
                                    <button onclick="removerPlanejamento('${plano.id}')" class="btn-acao-remover">Remover</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
                <button class="btn-adicionar-canto" type="button" onclick="abrirModalPlanejarData('${dataStr}', '${tipo}')" aria-label="Adicionar ${escaparAtributoJs(tipo)}" title="Adicionar">+</button>
            `;
        } else {
            div.innerHTML = `
                <strong>${tipo}:</strong> (vazio)
                <button class="btn-adicionar-canto" type="button" onclick="abrirModalPlanejarData('${dataStr}', '${tipo}')" aria-label="Adicionar ${escaparAtributoJs(tipo)}" title="Adicionar">+</button>
            `;
        }

        refeicoes.appendChild(div);
    });
}

function irParaDiaSelecionadoCalendario() {
    if (!dataSelecionada) {
        alert('Selecione uma data primeiro!');
        return;
    }

    abrirDiaNaVisaoDiaria(formatarDataChave(dataSelecionada));
}

function adicionarRefeicaoData() {
    if (!dataSelecionada) {
        alert('Selecione uma data primeiro!');
        return;
    }

    const tipos = app.tiposRefeicao.join(', ');
    const tipoEscolhido = prompt(`Qual tipo de refeicao deseja adicionar?\nOpcoes: ${tipos}`, app.tiposRefeicao[0]);

    if (!tipoEscolhido) return;

    const tipo = app.tiposRefeicao.find(t => t.toLowerCase() === tipoEscolhido.trim().toLowerCase());
    if (!tipo) {
        alert('Tipo de refeicao nao encontrado.');
        return;
    }

    const dataStr = formatarDataChave(dataSelecionada);
    abrirModalPlanejarData(dataStr, tipo);
}

function mesCalendarioAnterior() {
    if (mesCalendario === 0) {
        mesCalendario = 11;
        anoCalendario--;
    } else {
        mesCalendario--;
    }
    renderizarCalendario();
}

function proxMesCalendario() {
    if (mesCalendario === 11) {
        mesCalendario = 0;
        anoCalendario++;
    } else {
        mesCalendario++;
    }
    renderizarCalendario();
}

function mudarDataCalendario(data) {
    if (!data) return;
    const escolhida = criarDataLocal(data);
    mesCalendario = escolhida.getMonth();
    anoCalendario = escolhida.getFullYear();
    renderizarCalendario();
}

function irParaMesCalendarioAtual() {
    const hoje = new Date();
    mesCalendario = hoje.getMonth();
    anoCalendario = hoje.getFullYear();
    renderizarCalendario();
}

/* ==================== RECEITAS ====================
   Gerenciar receitas */

function abrirModalReceita(dePlanejamento = false) {
    // Fora do fluxo do planejamento, nao deve reabrir a selecao de item depois de salvar.
    if (!dePlanejamento) window.reabrirSelecaoAposCadastro = false;
    // Limpar formulario
    document.getElementById('form-receita').reset();
    document.getElementById('form-receita').dataset.receitaId = '';
    document.querySelector('#modal-receita h2').textContent = 'Nova Receita';
    atualizarSelectTipos();
    atualizarSelectCategorias();
    atualizarSelectTags();
    renderizarIngredientesReceita();
    abrirModal('modal-receita');
}

function obterTiposReceita(receita) {
    if (!receita) return [];

    if (Array.isArray(receita.tipos)) {
        return receita.tipos.filter(tipo => tipo && tipo.trim());
    }

    if (receita.tipo && receita.tipo.trim()) {
        return [receita.tipo.trim()];
    }

    return [];
}

function obterTiposSelecionadosReceita() {
    return Array.from(document.querySelectorAll('input[name="tipos-receita"]:checked'))
        .map(input => input.value);
}

function obterTagsReceita(receita) {
    if (!receita || !Array.isArray(receita.tags)) return [];
    return receita.tags.filter(tag => tag && tag.trim());
}

function obterTagsSelecionadasReceita() {
    return Array.from(document.querySelectorAll('input[name="tags-receita"]:checked'))
        .map(input => input.value);
}

function renderizarOpcaoTag(tag, selecionada, name) {
    const cor = gerarCorTag(tag);
    const texto = corTextoParaFundo(cor);
    return `
        <label class="opcao-checkbox opcao-checkbox-tag" style="--tag-cor:${cor};--tag-texto:${texto};">
            <input type="checkbox" name="${name}" value="${escaparHtml(tag)}" ${selecionada ? 'checked' : ''}>
            <span>${escaparHtml(tag)}</span>
        </label>
    `;
}

function renderizarCheckboxesTags(containerId, name, tagsSelecionadas = []) {
    const container = document.getElementById(containerId);
    if (!container) return;

    normalizarTags();
    container.innerHTML = app.tags
        .map(tag => renderizarOpcaoTag(tag, tagsSelecionadas.includes(tag), name))
        .join('');
}

function renderizarBadgesTipos(receita) {
    const tipos = obterTiposReceita(receita);

    if (tipos.length === 0) {
        return '<div class="badge-tipo">Sem tipo</div>';
    }

    return `
        <div class="badges-tipos">
            ${tipos.map(tipo => {
                const cor = gerarCorTipo(tipo, 'tiposRefeicao');
                const texto = corTextoParaFundo(cor);
                return `<span class="badge-tipo badge-tipo-colorido" style="--tipo-cor:${cor};--tipo-texto:${texto};">${escaparHtml(tipo)}</span>`;
            }).join('')}
        </div>
    `;
}

function renderizarBadgesTags(receita) {
    const tags = obterTagsReceita(receita);

    if (tags.length === 0) return '';

    return `
        <div class="badges-tags">
            ${tags.map(tag => renderizarBadgeTag(tag)).join('')}
        </div>
    `;
}

function gerarCorTag(tag) {
    const corCustomizada = obterCorCustomizada('tags', tag);
    if (corCustomizada) return corCustomizada;
    return gerarCorTagAutomatica(tag);
}

function gerarCorTagAutomatica(tag) {
    const cores = [
        '#8B4513',
        '#2f6f5e',
        '#7c4f94',
        '#b25d1c',
        '#4f6f9f',
        '#9f5f6f',
        '#6d7d2d',
        '#5f4b32',
    ];
    return cores[chaveCategoria(tag).split('').reduce((total, char) => total + char.charCodeAt(0), 0) % cores.length];
}

function renderizarBadgeTag(tag) {
    const cor = gerarCorTag(tag);
    const texto = corTextoParaFundo(cor);
    return `<span class="badge-tag badge-tag-colorida" style="--tag-cor:${cor};--tag-texto:${texto};">${escaparHtml(tag)}</span>`;
}

function formatarIngredienteReceita(ingrediente) {
    if (typeof ingrediente === 'string') return ingrediente;
    const alimento = buscarAlimento(ingrediente.alimentoId);
    const nome = alimento ? alimento.nome : ingrediente.nome;
    const quantidade = ingrediente.quantidade ? `${ingrediente.quantidade} ` : '';
    const unidade = ingrediente.unidade ? `${ingrediente.unidade} ` : '';
    return nome ? `${quantidade}${unidade}${nome}`.trim() : '';
}

function obterIngredientesReceita(receita) {
    if (!receita) return [];

    const selecionados = Array.isArray(receita.ingredientes)
        ? receita.ingredientes.map(formatarIngredienteReceita).filter(Boolean)
        : [];
    const texto = typeof receita.ingredientesTexto === 'string'
        ? receita.ingredientesTexto.split(/\r?\n/).map(linha => linha.trim()).filter(Boolean)
        : [];
    return [...selecionados, ...texto];
}

function criarOpcaoAlimento(alimentoIdSelecionado = '') {
    return app.alimentos
        .slice()
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        .map(alimento => `
            <option value="${alimento.id}" ${alimento.id === alimentoIdSelecionado ? 'selected' : ''}>
                ${escaparHtml(alimento.nome)}${alimento.categoria ? ` (${escaparHtml(alimento.categoria)})` : ''}
            </option>
        `)
        .join('');
}

function renderizarIngredientesReceita(ingredientes = []) {
    const container = document.getElementById('lista-ingredientes-receita');
    if (!container) return;

    container.innerHTML = '';
    ingredientes.forEach(ingrediente => adicionarLinhaIngredienteReceita(ingrediente));
}

function adicionarLinhaIngredienteReceita(ingrediente = {}) {
    const container = document.getElementById('lista-ingredientes-receita');
    if (!container) return;

    if (app.alimentos.length === 0) {
        container.innerHTML = '<div class="sem-resultados ingredientes-vazio">Cadastre alimentos antes de adicionar ingredientes.</div>';
        return;
    }

    container.querySelector('.ingredientes-vazio')?.remove();

    const ingredienteNormalizado = normalizarIngredienteReceita(ingrediente);
    const alimentoId = ingredienteNormalizado?.alimentoId || app.alimentos[0]?.id || '';
    const linha = document.createElement('div');
    linha.className = 'linha-ingrediente-receita';
    linha.innerHTML = `
        <select class="ingrediente-alimento">
            <option value="">Selecione um alimento</option>
            ${criarOpcaoAlimento(alimentoId)}
        </select>
        <input class="ingrediente-quantidade" type="text" inputmode="decimal" placeholder="Qtd" value="${escaparHtml(ingredienteNormalizado?.quantidade || '')}">
        <input class="ingrediente-unidade" type="text" placeholder="Unidade" value="${escaparHtml(ingredienteNormalizado?.unidade || '')}">
        <button type="button" class="btn-remover-ingrediente" onclick="removerLinhaIngredienteReceita(this)">Remover</button>
    `;
    container.appendChild(linha);
}

function removerLinhaIngredienteReceita(botao) {
    botao.closest('.linha-ingrediente-receita')?.remove();
}

function atualizarSelectsIngredientesReceita() {
    document.querySelectorAll('.linha-ingrediente-receita .ingrediente-alimento').forEach(select => {
        const valorAtual = select.value;
        select.innerHTML = '<option value="">Selecione um alimento</option>' + criarOpcaoAlimento(valorAtual);
        select.value = app.alimentos.some(alimento => alimento.id === valorAtual) ? valorAtual : '';
    });
}

function obterIngredientesSelecionadosReceita() {
    return Array.from(document.querySelectorAll('.linha-ingrediente-receita'))
        .map(linha => {
            const alimentoId = linha.querySelector('.ingrediente-alimento')?.value || '';
            const alimento = buscarAlimento(alimentoId);
            if (!alimento) return null;

            return {
                alimentoId,
                nome: alimento.nome,
                quantidade: linha.querySelector('.ingrediente-quantidade')?.value.trim() || '',
                unidade: linha.querySelector('.ingrediente-unidade')?.value.trim() || '',
            };
        })
        .filter(Boolean);
}

function salvarReceita(e) {
    // Tambem chamada pelo clique do botao: nao depender do evento "submit" do navegador.
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    try {
        const form = document.getElementById('form-receita');
        if (form && typeof form.reportValidity === 'function' && !form.reportValidity()) return;

        const tiposSelecionados = obterTiposSelecionadosReceita();
        const id = document.getElementById('form-receita').dataset.receitaId || 'receita_' + Date.now();
        if (!Array.isArray(app.receitas)) app.receitas = [];
        const existente = app.receitas.find(item => item.id === id);
        const agora = new Date().toISOString();
        const nome = document.getElementById('nome-receita').value.trim();
        if (!nome) {
            alert('Dê um nome à receita antes de salvar.');
            document.getElementById('nome-receita').focus();
            return;
        }
        const receita = {
            id: id,
            nome,
            tipo: tiposSelecionados[0] || '',
            tipos: tiposSelecionados,
            categoria: document.getElementById('categoria-receita').value,
            tempoPreparo: document.getElementById('tempo-preparo-receita').value.trim(),
            porcoes: document.getElementById('porcoes-receita').value,
            tags: obterTagsSelecionadasReceita(),
            ingredientes: obterIngredientesSelecionadosReceita(),
            ingredientesTexto: document.getElementById('ingredientes-texto-receita').value.trim(),
            modoPreparo: document.getElementById('preparo-receita').value,
            dataCriacao: existente?.dataCriacao || agora,
            dataAtualizacao: agora,
        };

        // Verificar se e edicao ou novo
        const indice = app.receitas.findIndex(r => r.id === id);
        if (indice >= 0) {
            app.receitas[indice] = receita;
        } else {
            app.receitas.push(receita);
            removerExclusao('receitas', chaveReceita(receita));
        }
        if (receita.categoria) removerExclusao('categorias', normalizarNomeAlimento(receita.categoria));
        receita.tags.forEach(tag => removerExclusao('tags', normalizarNomeAlimento(tag)));
        receita.tipos.forEach(tipo => removerExclusao('tiposRefeicao', normalizarNomeAlimento(tipo)));

        salvarDados();
        fecharModal('modal-receita');
        normalizarCategorias();
        atualizarSelectCategorias();
        atualizarFiltroCategoria();
        normalizarTags();
        atualizarSelectTags();
        atualizarSelectsItensRefeicao();
        renderizarTudoAposSync();

        console.log('Receita salva:', receita);
        mostrarAvisoTemporario(existente ? 'Receita atualizada.' : 'Receita cadastrada com sucesso.');
        reabrirSelecaoPlanejamentoAposCadastro();
    } catch (error) {
        // Sem isto, uma falha deixava o modal aberto sem nenhum aviso.
        console.error('Erro ao salvar receita:', error);
        alert(`Não foi possível salvar a receita. ${error?.message || error}`);
    }
}

function renderizarReceitas() {
    const container = document.getElementById('lista-receitas');
    if (!container) return;
    atualizarSelectFiltroTags('filtro-tag-receita');
    container.innerHTML = '';

    if (app.receitas.length === 0) {
        container.innerHTML = '<div class="sem-resultados">Nenhuma receita. <strong>Adicione uma!</strong></div>';
        return;
    }

    ordenarListaPorNomeOuCategoria(app.receitas, document.getElementById('ordenar-receitas')?.value, app.categorias).forEach(receita => {
        const linha = document.createElement('div');
        linha.className = 'cadastro-linha cadastro-linha-receita';
        linha.dataset.categoria = receita.categoria || '';
        linha.dataset.tags = JSON.stringify(obterTagsReceita(receita));
        linha.innerHTML = `
            <div class="cadastro-linha-titulo"><h3>${escaparHtml(receita.nome)}</h3>${renderizarBadgeCategoria(receita.categoria, 'receita') || '<span class="cadastro-propriedade-vazia">Sem categoria</span>'}</div>
            <div class="cadastro-linha-tipos">${renderizarBadgesTipos(receita)}</div>
            <div class="cadastro-linha-tags">${renderizarBadgesTags(receita)}</div>
            <details class="cadastro-menu-acoes"><summary aria-label="Ações para ${escaparHtml(receita.nome)}">•••</summary><div><button type="button" onclick="editarReceita('${escaparAtributoJs(receita.id)}')">Editar</button><button type="button" class="acao-excluir" onclick="deletarReceita('${escaparAtributoJs(receita.id)}')">Excluir</button></div></details>
        `;
        container.appendChild(linha);
    });

    filtrarReceitas();
}

function editarReceita(id) {
    const receita = buscarReceita(id);
    if (!receita) return;

    // Edicao pelo cadastro nao deve manter a reabertura do planejamento.
    window.reabrirSelecaoAposCadastro = false;
    document.getElementById('form-receita').dataset.receitaId = id;
    document.getElementById('nome-receita').value = receita.nome;
    atualizarSelectTipos(obterTiposReceita(receita));
    atualizarSelectCategorias(receita.categoria);
    atualizarSelectTags(obterTagsReceita(receita));
    document.getElementById('categoria-receita').value = receita.categoria;
    document.getElementById('tempo-preparo-receita').value = receita.tempoPreparo || '';
    document.getElementById('porcoes-receita').value = receita.porcoes || '';
    renderizarIngredientesReceita(receita.ingredientes || []);
    document.getElementById('ingredientes-texto-receita').value = receita.ingredientesTexto || '';
    document.getElementById('preparo-receita').value = receita.modoPreparo;
    document.querySelector('#modal-receita h2').textContent = 'Editar Receita';

    abrirModal('modal-receita');
}

function deletarReceita(id) {
    if (confirm('Deletar esta receita?')) {
        const receita = app.receitas.find(r => r.id === id);
        if (receita) registrarExclusao('receitas', chaveReceita(receita));
        app.planejamentos
            .filter(p => obterTipoItemPlano(p) === 'receita' && obterItemIdPlano(p) === id)
            .forEach(p => registrarExclusao('planejamentos', chavePlanejamento(p)));
        app.agendaReceitas
            .filter(item => String(item.receitaId) === String(id))
            .forEach(item => registrarExclusao('agendaReceitas', chaveAgendaReceita(item)));
        app.agendaReceitas = app.agendaReceitas.filter(item => String(item.receitaId) !== String(id));
        app.receitas = app.receitas.filter(r => r.id !== id);
        app.refeicoes.forEach(refeicao => {
            if (Array.isArray(refeicao.itens)) {
                refeicao.itens = refeicao.itens.filter(item =>
                    !(item.itemTipo === 'receita' && item.itemId === id)
                );
                refeicao.dataAtualizacao = new Date().toISOString();
            }
        });
        app.planejamentos = app.planejamentos.filter(p => !(obterTipoItemPlano(p) === 'receita' && obterItemIdPlano(p) === id));
        salvarDadosComAviso('Não foi possível salvar a exclusão.');
        renderizarTudoAposSync();
    }
}

function lerTagsDataset(card) {
    try {
        const tags = JSON.parse(card?.dataset?.tags || '[]');
        return Array.isArray(tags) ? tags : [];
    } catch (error) {
        return [];
    }
}

function atualizarSelectFiltroTags(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;

    const valorAtual = select.value;
    normalizarTags();
    select.innerHTML = '<option value="">Todas as tags</option><option value="__vazio__">Sem tags</option>' +
        app.tags.map(tag => `<option value="${escaparHtml(tag)}">${escaparHtml(tag)}</option>`).join('');
    select.value = valorAtual === '__vazio__' || app.tags.includes(valorAtual) ? valorAtual : '';
}

function ordenarListaPorNomeOuCategoria(itens, opcaoOrdenacao, categoriasConfiguradas) {
    const lista = (Array.isArray(itens) ? itens : []).slice();
    const compararNome = (a, b) =>
        String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { numeric: true, sensitivity: 'base' }) ||
        String(a.id || '').localeCompare(String(b.id || ''), 'pt-BR');

    if (opcaoOrdenacao !== 'categoria') return lista.sort(compararNome);

    // Ordenacao por categoria segue a ordem configurada nas configuracoes.
    const ordemCategorias = new Map();
    (Array.isArray(categoriasConfiguradas) ? categoriasConfiguradas : [])
        .map(categoria => String(categoria || '').trim())
        .filter(Boolean)
        .forEach((categoria, indice) => {
            if (!ordemCategorias.has(categoria)) ordemCategorias.set(categoria, indice);
        });
    const desconhecidas = [...new Set(lista
        .map(item => String(item.categoria || '').trim())
        .filter(categoria => categoria && !ordemCategorias.has(categoria)))]
        .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' }));
    const baseDesconhecidas = ordemCategorias.size;
    desconhecidas.forEach((categoria, indice) => ordemCategorias.set(categoria, baseDesconhecidas + indice));

    return lista.sort((a, b) => {
        const categoriaA = String(a.categoria || '').trim();
        const categoriaB = String(b.categoria || '').trim();
        if (!categoriaA !== !categoriaB) return categoriaA ? -1 : 1;
        if (categoriaA && categoriaB) {
            const ordemA = ordemCategorias.get(categoriaA) ?? Number.MAX_SAFE_INTEGER;
            const ordemB = ordemCategorias.get(categoriaB) ?? Number.MAX_SAFE_INTEGER;
            if (ordemA !== ordemB) return ordemA - ordemB;
        }
        return compararNome(a, b);
    });
}

function filtrarReceitas() {
    const busca = document.getElementById('busca-receitas');
    if (!busca) return;

    const termo = busca.value.toLowerCase();
    const categoria = document.getElementById('filtro-categoria')?.value || '';
    const tag = document.getElementById('filtro-tag-receita')?.value || '';
    document.querySelectorAll('#lista-receitas .cadastro-linha-receita').forEach(card => {
        const passaBusca = card.textContent.toLowerCase().includes(termo);
        const passaCategoria = !categoria || card.dataset.categoria === categoria;
        const tagsItem = lerTagsDataset(card);
        const passaTag = !tag || (tag === '__vazio__' ? tagsItem.length === 0 : tagsItem.includes(tag));
        card.style.display = passaBusca && passaCategoria && passaTag ? '' : 'none';
    });
}

function atualizarFiltroCategoria() {
    const select = document.getElementById('filtro-categoria');
    normalizarCategorias();

    if (!select) return;

    const valorAtual = select.value;
    select.innerHTML = '<option value="">Todas as categorias</option>';

    app.categorias.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        select.appendChild(option);
    });

    select.value = app.categorias.includes(valorAtual) ? valorAtual : '';
}

function atualizarFiltroCategoriaRefeicao() {
    const filtro = document.getElementById('filtro-categoria-refeicao');
    if (!filtro) return;

    normalizarCategoriasRefeicoes();
    const valorAtual = filtro.value;
    filtro.innerHTML = '<option value="">Todas as categorias</option>';

    app.categoriasRefeicoes.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        filtro.appendChild(option);
    });

    filtro.value = app.categoriasRefeicoes.includes(valorAtual) ? valorAtual : '';
}

function buscarReceitasModal() {
    const termo = document.getElementById('busca-selecionar')?.value.toLowerCase() || '';
    const itemTipo = document.getElementById('filtro-selecao-item')?.value || '';
    const tipoRefeicao = document.getElementById('filtro-selecao-tipo')?.value || '';
    const categoria = document.getElementById('filtro-selecao-categoria')?.value || '';
    const tag = document.getElementById('filtro-selecao-tag')?.value || '';
    const cards = document.querySelectorAll('.lista-receitas-modal .item-selecao');
    let visiveis = 0;

    cards.forEach(card => {
        const texto = card.textContent.toLowerCase();
        const tipos = (card.dataset.tipos || '').split('|').filter(Boolean);
        const tags = (card.dataset.tags || '').split('|').filter(Boolean);

        const passaBusca = !termo || texto.includes(termo);
        const passaItem = !itemTipo || card.dataset.itemTipo === itemTipo;
        const passaTipo = !tipoRefeicao || tipos.includes(tipoRefeicao);
        const passaCategoria = !categoria || card.dataset.categoria === categoria;
        const passaTag = !tag || tags.includes(tag);

        const visivel = passaBusca && passaItem && passaTipo && passaCategoria && passaTag;
        card.style.display = visivel ? 'grid' : 'none';
        if (visivel) visiveis++;
    });

    const contador = document.getElementById('resultado-selecao-contador');
    if (contador) {
        contador.textContent = `${visiveis} ${visiveis === 1 ? 'item encontrado' : 'itens encontrados'}`;
    }
}

/* ==================== REFEICOES ====================
   Gerenciar refeicoes compostas por receitas e/ou alimentos */

function abrirModalRefeicao(id = '', dePlanejamento = false) {
    const form = document.getElementById('form-refeicao');
    if (!form) return;

    // Fora do fluxo do planejamento, nao deve reabrir a selecao de item depois de salvar.
    if (!dePlanejamento) window.reabrirSelecaoAposCadastro = false;
    form.reset();
    form.dataset.refeicaoId = id;
    document.querySelector('#modal-refeicao h2').textContent = id ? 'Editar Refeicao' : 'Nova Refeicao';
    atualizarSelectTiposRefeicaoComposta();
    atualizarSelectCategoriasRefeicao();
    atualizarSelectTagsRefeicao();
    renderizarItensRefeicao();

    if (id) {
        const refeicao = buscarRefeicao(id);
        if (!refeicao) return;
        document.getElementById('nome-refeicao-composta').value = refeicao.nome;
        atualizarSelectTiposRefeicaoComposta(obterTiposReceita(refeicao));
        atualizarSelectCategoriasRefeicao(refeicao.categoria);
        atualizarSelectTagsRefeicao(obterTagsReceita(refeicao));
        document.getElementById('categoria-refeicao-composta').value = refeicao.categoria || '';
        document.getElementById('observacoes-refeicao').value = refeicao.observacoes || '';
        renderizarItensRefeicao(refeicao.itens || []);
    }

    abrirModal('modal-refeicao');
}

function atualizarSelectTiposRefeicaoComposta(tiposSelecionados = []) {
    const container = document.getElementById('tipo-refeicao-composta');
    if (!container) return;

    container.innerHTML = '';
    app.tiposRefeicao.forEach(tipo => {
        const label = document.createElement('label');
        label.className = 'opcao-checkbox';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'tipos-refeicao-composta';
        checkbox.value = tipo;
        checkbox.checked = tiposSelecionados.includes(tipo);

        const span = document.createElement('span');
        span.textContent = tipo;

        label.appendChild(checkbox);
        label.appendChild(span);
        container.appendChild(label);
    });
}

function atualizarSelectCategoriasRefeicao(categoriaAtual = '') {
    const select = document.getElementById('categoria-refeicao-composta');
    if (!select) return;

    normalizarCategoriasRefeicoes();
    select.innerHTML = '<option value="">Sem categoria</option>';

    if (categoriaAtual && !app.categoriasRefeicoes.includes(categoriaAtual)) {
        app.categoriasRefeicoes.push(categoriaAtual);
        normalizarCategoriasRefeicoes();
    }

    app.categoriasRefeicoes.forEach(categoria => {
        const option = document.createElement('option');
        option.value = categoria;
        option.textContent = categoria;
        select.appendChild(option);
    });
}

function atualizarSelectTagsRefeicao(tagsSelecionadas = []) {
    renderizarCheckboxesTags('tags-refeicao-composta', 'tags-refeicao-composta', tagsSelecionadas);
}

function obterTiposSelecionadosRefeicao() {
    return Array.from(document.querySelectorAll('input[name="tipos-refeicao-composta"]:checked'))
        .map(input => input.value);
}

function obterTagsSelecionadasRefeicao() {
    return Array.from(document.querySelectorAll('input[name="tags-refeicao-composta"]:checked'))
        .map(input => input.value);
}

function obterItensDisponiveisRefeicao(tipo) {
    return tipo === 'alimento' ? app.alimentos : app.receitas;
}

function criarOpcaoItemRefeicao(tipo, itemIdSelecionado = '') {
    return obterItensDisponiveisRefeicao(tipo)
        .slice()
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        .map(item => `
            <option value="${item.id}" ${item.id === itemIdSelecionado ? 'selected' : ''}>
                ${escaparHtml(item.nome)}${item.categoria ? ` (${escaparHtml(item.categoria)})` : ''}
            </option>
        `)
        .join('');
}

function renderizarItensRefeicao(itens = []) {
    const container = document.getElementById('lista-itens-refeicao');
    if (!container) return;

    container.innerHTML = '';
    itens.forEach(item => adicionarLinhaItemRefeicao(item));
}

function adicionarLinhaItemRefeicao(item = {}) {
    const container = document.getElementById('lista-itens-refeicao');
    if (!container) return;

    if (app.receitas.length === 0 && app.alimentos.length === 0) {
        container.innerHTML = '<div class="sem-resultados itens-refeicao-vazio">Cadastre receitas ou alimentos antes de montar uma refeicao.</div>';
        return;
    }

    container.querySelector('.itens-refeicao-vazio')?.remove();

    const itemNormalizado = normalizarItemRefeicao(item);
    const tipo = itemNormalizado?.itemTipo || (app.receitas.length > 0 ? 'receita' : 'alimento');
    const itemId = itemNormalizado?.itemId || obterItensDisponiveisRefeicao(tipo)[0]?.id || '';
    const linha = document.createElement('div');
    linha.className = 'linha-item-refeicao';
    linha.innerHTML = `
        <select class="item-refeicao-tipo" onchange="atualizarSelectItemRefeicao(this)">
            <option value="receita" ${tipo === 'receita' ? 'selected' : ''}>Receita</option>
            <option value="alimento" ${tipo === 'alimento' ? 'selected' : ''}>Alimento</option>
        </select>
        <select class="item-refeicao-id">
            <option value="">Selecione</option>
            ${criarOpcaoItemRefeicao(tipo, itemId)}
        </select>
        <input class="item-refeicao-quantidade" type="text" inputmode="decimal" placeholder="Qtd" value="${escaparHtml(itemNormalizado?.quantidade || '')}">
        <input class="item-refeicao-unidade" type="text" placeholder="Unidade" value="${escaparHtml(itemNormalizado?.unidade || '')}">
        <button type="button" class="btn-remover-ingrediente" onclick="removerLinhaItemRefeicao(this)">Remover</button>
    `;
    container.appendChild(linha);
}

function atualizarSelectItemRefeicao(selectTipo) {
    const linha = selectTipo.closest('.linha-item-refeicao');
    const selectItem = linha?.querySelector('.item-refeicao-id');
    if (!selectItem) return;

    selectItem.innerHTML = '<option value="">Selecione</option>' + criarOpcaoItemRefeicao(selectTipo.value);
}

function removerLinhaItemRefeicao(botao) {
    botao.closest('.linha-item-refeicao')?.remove();
}

function atualizarSelectsItensRefeicao() {
    document.querySelectorAll('.linha-item-refeicao').forEach(linha => {
        const tipo = linha.querySelector('.item-refeicao-tipo')?.value || 'receita';
        const select = linha.querySelector('.item-refeicao-id');
        const valorAtual = select?.value || '';
        if (!select) return;

        select.innerHTML = '<option value="">Selecione</option>' + criarOpcaoItemRefeicao(tipo, valorAtual);
        select.value = obterItensDisponiveisRefeicao(tipo).some(item => item.id === valorAtual) ? valorAtual : '';
    });
}

function obterItensSelecionadosRefeicao() {
    return Array.from(document.querySelectorAll('.linha-item-refeicao'))
        .map(linha => {
            const itemTipo = linha.querySelector('.item-refeicao-tipo')?.value || 'receita';
            const itemId = linha.querySelector('.item-refeicao-id')?.value || '';
            const entidade = itemTipo === 'alimento' ? buscarAlimento(itemId) : buscarReceita(itemId);
            if (!entidade) return null;

            return {
                itemTipo,
                itemId,
                nome: entidade.nome,
                quantidade: linha.querySelector('.item-refeicao-quantidade')?.value.trim() || '',
                unidade: linha.querySelector('.item-refeicao-unidade')?.value.trim() || '',
            };
        })
        .filter(Boolean);
}

function formatarItemRefeicao(item) {
    const normalizado = normalizarItemRefeicao(item);
    if (!normalizado) return '';

    const quantidade = normalizado.quantidade ? `${normalizado.quantidade} ` : '';
    const unidade = normalizado.unidade ? `${normalizado.unidade} ` : '';
    const tipo = normalizado.itemTipo === 'alimento' ? 'Alimento' : 'Receita';
    return `${quantidade}${unidade}${normalizado.nome} (${tipo})`.trim();
}

function salvarRefeicao(evento) {
    // Tambem chamada pelo clique do botao: nao depender do evento "submit" do navegador.
    if (evento && typeof evento.preventDefault === 'function') evento.preventDefault();

    try {
        const form = document.getElementById('form-refeicao');
        if (form && typeof form.reportValidity === 'function' && !form.reportValidity()) return;

        const tiposSelecionados = obterTiposSelecionadosRefeicao();
        const itens = obterItensSelecionadosRefeicao();
        if (!Array.isArray(app.refeicoes)) app.refeicoes = [];
        const id = form.dataset.refeicaoId || `refeicao_${Date.now()}`;
        const existente = app.refeicoes.find(item => item.id === id);
        const agora = new Date().toISOString();
        const refeicao = {
            id,
            nome: document.getElementById('nome-refeicao-composta').value.trim(),
            tipo: tiposSelecionados[0] || '',
            tipos: tiposSelecionados,
            categoria: document.getElementById('categoria-refeicao-composta').value,
            tags: obterTagsSelecionadasRefeicao(),
            itens,
            observacoes: document.getElementById('observacoes-refeicao').value.trim(),
            dataCriacao: existente?.dataCriacao || agora,
            dataAtualizacao: agora,
        };

        if (!refeicao.nome) {
            alert('Digite o nome da refeição.');
            document.getElementById('nome-refeicao-composta').focus();
            return;
        }

        const indice = app.refeicoes.findIndex(item => item.id === id);
        if (indice >= 0) {
            app.refeicoes[indice] = refeicao;
        } else {
            app.refeicoes.push(refeicao);
            removerExclusao('refeicoes', chaveRefeicao(refeicao));
        }
        if (refeicao.categoria) removerExclusao('categoriasRefeicoes', normalizarNomeAlimento(refeicao.categoria));
        refeicao.tags.forEach(tag => removerExclusao('tags', normalizarNomeAlimento(tag)));
        refeicao.tipos.forEach(tipo => removerExclusao('tiposRefeicao', normalizarNomeAlimento(tipo)));

        salvarDados();
        fecharModal('modal-refeicao');
        normalizarCategoriasRefeicoes();
        normalizarTags();
        renderizarTudoAposSync();
        mostrarAvisoTemporario(existente ? 'Refeição atualizada.' : 'Refeição cadastrada com sucesso.');
        reabrirSelecaoPlanejamentoAposCadastro();
    } catch (error) {
        // Sem isto, uma falha deixava o modal aberto sem nenhum aviso.
        console.error('Erro ao salvar refeição:', error);
        alert(`Não foi possível salvar a refeição. ${error?.message || error}`);
    }
}

function renderizarRefeicoes() {
    const container = document.getElementById('lista-refeicoes');
    if (!container) return;

    atualizarSelectFiltroTags('filtro-tag-refeicao');
    container.innerHTML = '';

    if (app.refeicoes.length === 0) {
        container.innerHTML = '<div class="sem-resultados">Nenhuma refeicao cadastrada.</div>';
        return;
    }

    ordenarListaPorNomeOuCategoria(app.refeicoes, document.getElementById('ordenar-refeicoes')?.value, app.categoriasRefeicoes).forEach(refeicao => {
        const itens = Array.isArray(refeicao.itens) ? refeicao.itens.map(formatarItemRefeicao).filter(Boolean) : [];
        const linha = document.createElement('div');
        linha.className = 'cadastro-linha cadastro-linha-refeicao card-refeicao';
        linha.dataset.categoria = refeicao.categoria || '';
        linha.dataset.tags = JSON.stringify(obterTagsReceita(refeicao));
        linha.innerHTML = `
            <div class="cadastro-linha-titulo"><h3>${escaparHtml(refeicao.nome)}</h3>${renderizarBadgeCategoria(refeicao.categoria, 'refeicao') || '<span class="cadastro-propriedade-vazia">Sem categoria</span>'}</div>
            <div class="cadastro-linha-tipos">${renderizarBadgesTipos(refeicao)}</div>
            <div class="cadastro-linha-tags">${itens.length ? `<small class="cadastro-contagem-itens">${itens.length} ${itens.length === 1 ? 'item' : 'itens'}</small>` : ''}${renderizarBadgesTags(refeicao)}</div>
            <details class="cadastro-menu-acoes"><summary aria-label="Ações para ${escaparHtml(refeicao.nome)}">•••</summary><div><button type="button" onclick="abrirModalRefeicao('${escaparAtributoJs(refeicao.id)}')">Editar</button><button type="button" class="acao-excluir" onclick="deletarRefeicao('${escaparAtributoJs(refeicao.id)}')">Excluir</button></div></details>
        `;
        container.appendChild(linha);
    });

    filtrarRefeicoes();
}

function filtrarRefeicoes() {
    const busca = document.getElementById('busca-refeicoes');
    if (!busca) return;

    const termo = busca.value.toLowerCase();
    const categoria = document.getElementById('filtro-categoria-refeicao')?.value || '';
    const tag = document.getElementById('filtro-tag-refeicao')?.value || '';
    document.querySelectorAll('#lista-refeicoes .card-refeicao').forEach(card => {
        const passaBusca = card.textContent.toLowerCase().includes(termo);
        const passaCategoria = !categoria || card.dataset.categoria === categoria;
        const tagsItem = lerTagsDataset(card);
        const passaTag = !tag || (tag === '__vazio__' ? tagsItem.length === 0 : tagsItem.includes(tag));
        card.style.display = passaBusca && passaCategoria && passaTag ? '' : 'none';
    });
}

function deletarRefeicao(id) {
    const refeicao = buscarRefeicao(id);
    if (!refeicao) return;

    const usadoEmPlanejamento = app.planejamentos.some(plano =>
        obterTipoItemPlano(plano) === 'refeicao' &&
        obterItemIdPlano(plano) === id
    );

    const mensagem = usadoEmPlanejamento
        ? `Deletar "${refeicao.nome}"? Ela sera removida dos planejamentos onde aparece.`
        : `Deletar "${refeicao.nome}"?`;

    if (!confirm(mensagem)) return;

    registrarExclusao('refeicoes', chaveRefeicao(refeicao));
    app.planejamentos
        .filter(plano => obterTipoItemPlano(plano) === 'refeicao' && obterItemIdPlano(plano) === id)
        .forEach(plano => registrarExclusao('planejamentos', chavePlanejamento(plano)));
    app.refeicoes = app.refeicoes.filter(item => item.id !== id);
    app.planejamentos = app.planejamentos.filter(plano =>
        !(obterTipoItemPlano(plano) === 'refeicao' && obterItemIdPlano(plano) === id)
    );

    salvarDadosComAviso('Não foi possível salvar a exclusão.');
    renderizarTudoAposSync();
}

/* ==================== ALIMENTOS ====================
   Gerenciar alimentos avulsos e ingredientes */

function normalizarCategoriasAlimentos() {
    app.categoriasAlimentos = normalizarListaTextoConfiguravel(
        app.categoriasAlimentos,
        app.alimentos.map(alimento => alimento.categoria)
    );
}

function atualizarSelectCategoriasAlimentos(categoriaAtual = '') {
    normalizarCategoriasAlimentos();

    if (categoriaAtual && !app.categoriasAlimentos.includes(categoriaAtual)) {
        app.categoriasAlimentos.push(categoriaAtual);
        normalizarCategoriasAlimentos();
    }

    const select = document.getElementById('categoria-alimento');
    if (select) {
        const valorAtual = select.value;
        select.innerHTML = '<option value="">Sem categoria</option>' +
            app.categoriasAlimentos.map(categoria => `<option value="${escaparHtml(categoria)}">${escaparHtml(categoria)}</option>`).join('');
        select.value = app.categoriasAlimentos.includes(valorAtual) ? valorAtual : '';
    }

    const filtro = document.getElementById('filtro-categoria-alimento');
    if (filtro) {
        const valorAtual = filtro.value;
        filtro.innerHTML = '<option value="">Todas as categorias</option>' +
            app.categoriasAlimentos.map(categoria => `<option value="${escaparHtml(categoria)}">${escaparHtml(categoria)}</option>`).join('');
        filtro.value = app.categoriasAlimentos.includes(valorAtual) ? valorAtual : '';
    }
}

function abrirCategoriasAlimentos() {
    abrirModal('modal-categorias-alimentos');
    renderizarCategoriasAlimentos();
}

const gerenciadorCategoriasAlimentos = window.GerenciadorListas.criar({
    colecao: 'categoriasAlimentos',
    inputId: 'nova-categoria-alimento',
    containerId: 'lista-categorias-alimentos',
    permiteEdicao: true,
    colecaoCor: 'categoriasAlimentos',
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: normalizarCategoriasAlimentos,
    mensagens: {
        vazio: 'Digite uma categoria!',
        duplicado: 'Esta categoria ja existe!',
        vazioLista: 'Nenhuma categoria cadastrada.',
        promptEdicao: 'Novo nome da categoria:',
    },
    renderNome: categoria => `${renderizarBadgeCategoria(categoria, 'alimento')} ${escaparHtml(categoria)}`,
    renderControles: (categoria, indice, total) => `
        ${renderizarControleCorConfiguravel('categoriasAlimentos', categoria, 'alimento', renderizarCategoriasAlimentos)}
        ${renderizarAcoesOrdemConfiguravel('categoriasAlimentos', indice, total, renderizarAposAlterarCategoriasAlimentos)}
    `,
    estaEmUso: categoria => app.alimentos.some(alimento => alimento.categoria === categoria),
    mensagemUsado: categoria => `Remover "${categoria}"? Os alimentos desta categoria ficarao sem categoria.`,
    aoEditar: (categoriaAtual, categoriaLimpa) => {
        app.alimentos.forEach(alimento => {
            if (alimento.categoria === categoriaAtual) {
                alimento.categoria = categoriaLimpa;
                alimento.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aoRemover: categoria => {
        app.alimentos.forEach(alimento => {
            if (alimento.categoria === categoria) {
                alimento.categoria = '';
                alimento.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aposAdicionar: () => {
        atualizarSelectCategoriasAlimentos();
        atualizarFiltrosModalSelecao();
    },
    aposEditar: renderizarAposAlterarCategoriasAlimentos,
    aposRemover: renderizarAposAlterarCategoriasAlimentos,
});

function adicionarCategoriaAlimento() {
    gerenciadorCategoriasAlimentos.adicionar();
}

function editarCategoriaAlimento(categoriaAtual) {
    gerenciadorCategoriasAlimentos.editar(categoriaAtual);
}

function removerCategoriaAlimento(categoria) {
    gerenciadorCategoriasAlimentos.remover(categoria);
}

function renderizarCategoriasAlimentos() {
    gerenciadorCategoriasAlimentos.render();
}

function renderizarAposAlterarCategoriasAlimentos() {
    atualizarSelectCategoriasAlimentos();
    atualizarFiltrosModalSelecao();
    renderizarCategoriasAlimentos();
    renderizarAlimentos();
    renderizarReceitasModalSelecao();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
    renderizarContagemAlimentos();
}

function abrirModalAlimento(id = '', dePlanejamento = false) {
    const form = document.getElementById('form-alimento');
    if (!form) return;

    // Fora do fluxo do planejamento, nao deve reabrir a selecao de item depois de salvar.
    if (!dePlanejamento) window.reabrirSelecaoAposCadastro = false;
    form.reset();
    form.dataset.alimentoId = id;
    document.querySelector('#modal-alimento h2').textContent = id ? 'Editar Alimento' : 'Novo Alimento';
    atualizarSelectCategoriasAlimentos();
    atualizarSelectTagsAlimento();

    if (id) {
        const alimento = buscarAlimento(id);
        if (!alimento) return;
        document.getElementById('nome-alimento').value = alimento.nome;
        document.getElementById('categoria-alimento').value = alimento.categoria || '';
        document.getElementById('unidade-alimento').value = alimento.unidadePadrao || '';
        atualizarSelectTagsAlimento(obterTagsReceita(alimento));
    }

    abrirModal('modal-alimento');
}

function salvarAlimento(evento) {
    // Tambem chamada pelo clique do botao: nao depender do evento "submit" do navegador.
    if (evento && typeof evento.preventDefault === 'function') evento.preventDefault();

    try {
        const form = document.getElementById('form-alimento');
        if (form && typeof form.reportValidity === 'function' && !form.reportValidity()) return;

        const id = form.dataset.alimentoId || criarIdAlimento();
        const nome = document.getElementById('nome-alimento').value.trim();
        const categoria = document.getElementById('categoria-alimento').value.trim();
        const unidadePadrao = document.getElementById('unidade-alimento').value.trim();
        const tags = obterTagsSelecionadasAlimento();

        if (!nome) {
            alert('Digite o nome do alimento.');
            document.getElementById('nome-alimento').focus();
            return;
        }

        if (!Array.isArray(app.alimentos)) app.alimentos = [];

        const duplicado = app.alimentos.some(alimento =>
            alimento.id !== id &&
            normalizarNomeAlimento(alimento.nome) === normalizarNomeAlimento(nome)
        );

        if (duplicado) {
            alert('Este alimento já existe.');
            document.getElementById('nome-alimento').focus();
            return;
        }

        const existente = app.alimentos.find(item => item.id === id);
        const agora = new Date().toISOString();
        const alimento = {
            id,
            nome,
            categoria,
            unidadePadrao,
            tags,
            dataCriacao: existente?.dataCriacao || agora,
            dataAtualizacao: agora,
        };

        const indice = app.alimentos.findIndex(item => item.id === id);
        if (indice >= 0) {
            app.alimentos[indice] = { ...app.alimentos[indice], ...alimento };
        } else {
            app.alimentos.push(alimento);
            removerExclusao('alimentos', chaveAlimento(alimento));
        }
        if (alimento.categoria) removerExclusao('categoriasAlimentos', normalizarNomeAlimento(alimento.categoria));
        alimento.tags.forEach(tag => removerExclusao('tags', normalizarNomeAlimento(tag)));

        normalizarCategoriasAlimentos();
        normalizarTags();
        salvarDados();
        fecharModal('modal-alimento');
        atualizarSelectCategoriasAlimentos();
        atualizarSelectTagsAlimento();
        atualizarSelectsIngredientesReceita();
        atualizarSelectsItensRefeicao();
        renderizarTudoAposSync();
        mostrarAvisoTemporario(existente ? 'Alimento atualizado.' : 'Alimento cadastrado com sucesso.');
        reabrirSelecaoPlanejamentoAposCadastro();
    } catch (error) {
        // Sem isto, uma falha deixava o modal aberto sem nenhum aviso.
        console.error('Erro ao salvar alimento:', error);
        alert(`Não foi possível salvar o alimento. ${error?.message || error}`);
    }
}

function atualizarFiltroTagAlimento() {
    atualizarSelectFiltroTags('filtro-tag-alimento');
}

function ordenarListaAlimentos(alimentos) {
    const porCategoria = document.getElementById('ordenar-alimentos')?.value === 'categoria';
    return ordenarListaPorNomeOuCategoria(alimentos, porCategoria ? 'categoria' : 'nome', app.categoriasAlimentos);
}

function renderizarAlimentos() {
    const container = document.getElementById('lista-alimentos');
    if (!container) return;

    atualizarFiltroTagAlimento();
    container.innerHTML = '';

    if (app.alimentos.length === 0) {
        container.innerHTML = '<div class="sem-resultados">Nenhum alimento cadastrado.</div>';
        return;
    }

    ordenarListaAlimentos(app.alimentos).forEach(alimento => {
        const linha = document.createElement('div');
        linha.className = 'cadastro-linha cadastro-linha-alimento card-alimento';
        linha.dataset.categoria = alimento.categoria || '';
        linha.dataset.tags = JSON.stringify(obterTagsReceita(alimento));
        linha.innerHTML = `
            <div class="cadastro-linha-titulo"><h3>${escaparHtml(alimento.nome)}</h3></div>
            <div class="cadastro-linha-categoria">${renderizarBadgeCategoria(alimento.categoria, 'alimento') || '<span class="cadastro-propriedade-vazia">Sem categoria</span>'}</div>
            <div class="cadastro-linha-tipos"><small>${alimento.unidadePadrao ? `Unidade padrão: ${escaparHtml(alimento.unidadePadrao)}` : 'Sem unidade padrão'}</small></div>
            <div class="cadastro-linha-tags">${renderizarBadgesTags(alimento)}</div>
            <details class="cadastro-menu-acoes"><summary aria-label="Ações para ${escaparHtml(alimento.nome)}">•••</summary><div><button type="button" onclick="abrirModalAlimento('${escaparAtributoJs(alimento.id)}')">Editar</button><button type="button" class="acao-excluir" onclick="deletarAlimento('${escaparAtributoJs(alimento.id)}')">Excluir</button></div></details>
        `;
        container.appendChild(linha);
    });

    filtrarAlimentos();
}

function filtrarAlimentos() {
    const busca = document.getElementById('busca-alimentos');
    if (!busca) return;

    const termo = busca.value.toLowerCase();
    const categoria = document.getElementById('filtro-categoria-alimento')?.value || '';
    const tag = document.getElementById('filtro-tag-alimento')?.value || '';
    document.querySelectorAll('#lista-alimentos .card-alimento').forEach(card => {
        const passaBusca = card.textContent.toLowerCase().includes(termo);
        const passaCategoria = !categoria || card.dataset.categoria === categoria;
        const tagsAlimento = lerTagsDataset(card);
        const passaTag = !tag || (tag === '__vazio__' ? tagsAlimento.length === 0 : tagsAlimento.includes(tag));
        card.style.display = passaBusca && passaCategoria && passaTag ? '' : 'none';
    });
}

function deletarAlimento(id) {
    const alimento = buscarAlimento(id);
    if (!alimento) return;

    const usadoEmReceita = app.receitas.some(receita =>
        Array.isArray(receita.ingredientes) &&
        receita.ingredientes.some(ingrediente => ingrediente.alimentoId === id)
    );
    const usadoEmPlanejamento = app.planejamentos.some(plano =>
        obterTipoItemPlano(plano) === 'alimento' &&
        obterItemIdPlano(plano) === id
    );

    const mensagem = usadoEmReceita || usadoEmPlanejamento
        ? `Deletar "${alimento.nome}"? Ele sera removido das receitas e planejamentos onde aparece.`
        : `Deletar "${alimento.nome}"?`;

    if (!confirm(mensagem)) return;

    registrarExclusao('alimentos', chaveAlimento(alimento));
    app.planejamentos
        .filter(plano => obterTipoItemPlano(plano) === 'alimento' && obterItemIdPlano(plano) === id)
        .forEach(plano => registrarExclusao('planejamentos', chavePlanejamento(plano)));
    app.alimentos = app.alimentos.filter(item => item.id !== id);
    app.receitas.forEach(receita => {
        if (Array.isArray(receita.ingredientes)) {
            receita.ingredientes = receita.ingredientes.filter(ingrediente => ingrediente.alimentoId !== id);
            receita.dataAtualizacao = new Date().toISOString();
        }
    });
    app.refeicoes.forEach(refeicao => {
        if (Array.isArray(refeicao.itens)) {
            refeicao.itens = refeicao.itens.filter(item =>
                !(item.itemTipo === 'alimento' && item.itemId === id)
            );
            refeicao.dataAtualizacao = new Date().toISOString();
        }
    });
    app.planejamentos = app.planejamentos.filter(plano =>
        !(obterTipoItemPlano(plano) === 'alimento' && obterItemIdPlano(plano) === id)
    );

    salvarDadosComAviso('Não foi possível salvar a exclusão.');
    renderizarTudoAposSync();
}

/* ==================== CONTAGEM DE ALIMENTOS ====================
   Conta alimentos diretos e ingredientes das receitas planejadas */

function configurarPeriodoContagemPadrao() {
    const inicioInput = document.getElementById('contagem-inicio');
    const fimInput = document.getElementById('contagem-fim');
    if (!inicioInput || !fimInput || (inicioInput.value && fimInput.value)) return;

    const inicio = obterInicioSemana(obterNumeroSemana(new Date()), new Date().getFullYear());
    const fim = new Date(inicio);
    fim.setDate(inicio.getDate() + 6);
    inicioInput.value = formatarDataChave(inicio);
    fimInput.value = formatarDataChave(fim);
}

const MESES_CONTAGEM = [
    { curto: 'Jan', nome: 'Janeiro' },
    { curto: 'Fev', nome: 'Fevereiro' },
    { curto: 'Mar', nome: 'Março' },
    { curto: 'Abr', nome: 'Abril' },
    { curto: 'Mai', nome: 'Maio' },
    { curto: 'Jun', nome: 'Junho' },
    { curto: 'Jul', nome: 'Julho' },
    { curto: 'Ago', nome: 'Agosto' },
    { curto: 'Set', nome: 'Setembro' },
    { curto: 'Out', nome: 'Outubro' },
    { curto: 'Nov', nome: 'Novembro' },
    { curto: 'Dez', nome: 'Dezembro' },
];

function formatarDataCurtaPeriodoContagem(dataStr) {
    if (!dataStr) return '';
    const partes = String(dataStr).split('-');
    if (partes.length !== 3) return dataStr;
    const [ano, mes, dia] = partes;
    return `${dia}/${mes}/${ano.slice(-2)}`;
}

function formatarDataCompletaPeriodoContagem(dataStr) {
    if (!dataStr) return '';
    const partes = String(dataStr).split('-');
    if (partes.length !== 3) return dataStr;
    const [ano, mes, dia] = partes;
    return `${dia}/${mes}/${ano}`;
}

function sincronizarPopoverPeriodoContagem() {
    const aberto = Boolean(app.contagemUi.periodoAberto);
    const botao = document.getElementById('btn-periodo-contagem');
    if (botao) {
        botao.setAttribute('aria-expanded', String(aberto));
        botao.classList.toggle('aberto', aberto);
    }
    const popover = document.getElementById('popover-periodo-contagem');
    if (popover) popover.hidden = !aberto;
}

function configurarEventosPeriodoContagem() {
    if (app.contagemUi.eventosPeriodoConfigurados) return;
    app.contagemUi.eventosPeriodoConfigurados = true;

    document.addEventListener('click', evento => {
        if (!app.contagemUi.periodoAberto) return;
        const seletor = document.getElementById('seletor-periodo-contagem');
        if (seletor && !seletor.contains(evento.target)) {
            fecharPopoverPeriodoContagem();
        }
    });

    document.addEventListener('keydown', evento => {
        if (evento.key !== 'Escape' || !app.contagemUi.periodoAberto) return;
        fecharPopoverPeriodoContagem();
        document.getElementById('btn-periodo-contagem')?.focus();
    });
}

function fecharPopoverPeriodoContagem() {
    if (!app.contagemUi.periodoAberto) return;
    app.contagemUi.periodoAberto = false;
    sincronizarPopoverPeriodoContagem();
}

function atualizarBotaoPeriodoContagem(periodo) {
    const botao = document.getElementById('btn-periodo-contagem');
    const rotulo = document.getElementById('contagem-periodo-rotulo');
    const valido = Boolean(periodo?.valido);

    if (rotulo) {
        rotulo.textContent = valido
            ? `${formatarDataCurtaPeriodoContagem(periodo.inicio)} → ${formatarDataCurtaPeriodoContagem(periodo.fim)}`
            : 'Selecionar período';
    }

    if (botao) {
        if (valido) {
            const intervalo = `${formatarDataCompletaPeriodoContagem(periodo.inicio)} a ${formatarDataCompletaPeriodoContagem(periodo.fim)}`;
            botao.removeAttribute('aria-invalid');
            botao.setAttribute('title', intervalo);
            botao.setAttribute('aria-label', `Período selecionado: ${intervalo}. Alterar período.`);
        } else {
            botao.setAttribute('aria-invalid', 'true');
            botao.setAttribute('title', 'Período inválido');
            botao.setAttribute('aria-label', 'Período inválido. Alterar período.');
        }
    }

    const erro = document.getElementById('periodo-erro-contagem');
    if (erro) {
        let mensagem = '';
        if (periodo?.erro === 'invertido') mensagem = 'A data inicial deve ser anterior ou igual à data final.';
        else if (periodo?.erro) mensagem = 'Informe datas válidas para início e fim.';
        erro.textContent = mensagem;
        erro.hidden = !mensagem;
    }
}

function renderizarMesesPeriodoContagem(periodo) {
    const container = document.getElementById('periodo-meses-contagem');
    if (!container) return;

    const baseInformada = Number(app.contagemUi.periodoAnoBase);
    const base = Math.min(2100, Math.max(1901, Number.isInteger(baseInformada) ? baseInformada : new Date().getFullYear()));
    app.contagemUi.periodoAnoBase = base;
    const valido = Boolean(periodo?.valido);

    container.innerHTML = [base, base - 1].map(ano => {
        const meses = MESES_CONTAGEM.map((mes, indice) => {
            const mm = String(indice + 1).padStart(2, '0');
            const inicioMes = `${ano}-${mm}-01`;
            const ultimoDia = formatarDataChave(new Date(ano, indice + 1, 0));
            const inicioNoMes = valido && periodo.inicio >= inicioMes && periodo.inicio <= ultimoDia;
            const fimNoMes = valido && periodo.fim >= inicioMes && periodo.fim <= ultimoDia;
            const ativo = inicioNoMes || fimNoMes;
            const incluido = valido && !ativo && periodo.inicio <= inicioMes && periodo.fim >= ultimoDia;
            const classe = ativo ? ' ativo' : incluido ? ' incluido' : '';
            return `<button type="button" class="periodo-mes-btn${classe}" onclick="selecionarMesPeriodoContagem(${ano}, ${indice})" aria-label="${mes.nome} de ${ano}" title="${mes.nome} de ${ano}">${mes.curto}</button>`;
        }).join('');
        return `
            <div class="periodo-meses-bloco">
                <div class="periodo-meses-ano">${ano}</div>
                <div class="periodo-meses-grade" role="group" aria-label="Meses de ${ano}">${meses}</div>
            </div>
        `;
    }).join('');

    const btnAnterior = document.getElementById('btn-periodo-ano-anterior');
    const btnProximo = document.getElementById('btn-periodo-ano-proximo');
    if (btnAnterior) btnAnterior.disabled = base - 2 < 1900;
    if (btnProximo) btnProximo.disabled = base + 2 > 2100;
}

function alternarPopoverPeriodoContagem() {
    const abrir = !app.contagemUi.periodoAberto;
    app.contagemUi.periodoAberto = abrir;

    if (abrir) {
        const inicio = document.getElementById('contagem-inicio')?.value;
        const fim = document.getElementById('contagem-fim')?.value;
        const periodo = normalizarPeriodoContagem(inicio, fim);
        const anoFim = Number(String(periodo.valido ? periodo.fim : fim || '').slice(0, 4));
        app.contagemUi.periodoAnoBase = Number.isInteger(anoFim) && anoFim > 0
            ? anoFim
            : new Date().getFullYear();
        renderizarMesesPeriodoContagem(periodo);
    }

    sincronizarPopoverPeriodoContagem();
    if (!abrir) document.getElementById('btn-periodo-contagem')?.focus();
}

function mudarAnoBasePeriodoContagem(delta) {
    const base = Number.isInteger(Number(app.contagemUi.periodoAnoBase))
        ? Number(app.contagemUi.periodoAnoBase)
        : new Date().getFullYear();
    app.contagemUi.periodoAnoBase = Math.min(2100, Math.max(1901, base + (Number(delta) || 0)));
    const inicio = document.getElementById('contagem-inicio')?.value;
    const fim = document.getElementById('contagem-fim')?.value;
    renderizarMesesPeriodoContagem(normalizarPeriodoContagem(inicio, fim));
}

function aplicarPeriodoContagemDatas(dataInicio, dataFim) {
    const inicioInput = document.getElementById('contagem-inicio');
    const fimInput = document.getElementById('contagem-fim');
    if (!inicioInput || !fimInput) return;
    inicioInput.value = dataInicio;
    fimInput.value = dataFim;
    renderizarContagemAlimentos();
}

function selecionarMesPeriodoContagem(ano, mesIndice) {
    const inicio = new Date(ano, mesIndice, 1);
    const fim = new Date(ano, mesIndice + 1, 0);
    fecharPopoverPeriodoContagem();
    aplicarPeriodoContagemDatas(formatarDataChave(inicio), formatarDataChave(fim));
}

function subtrairMesesDataContagem(data, meses) {
    const ano = data.getFullYear();
    const mes = data.getMonth() - meses;
    const ultimoDia = new Date(ano, mes + 1, 0).getDate();
    return new Date(ano, mes, Math.min(data.getDate(), ultimoDia));
}

function obterIntervaloTodoPeriodoContagem() {
    const datas = [];
    let temMensalSemData = false;

    (Array.isArray(app.planejamentos) ? app.planejamentos : []).forEach(plano => {
        if (!plano || planejamentoEhNotaDia(plano) || planejamentoEhNotaSemana(plano)) return;
        if (plano.data && /^\d{4}-\d{2}-\d{2}$/.test(plano.data)) {
            datas.push(plano.data);
            return;
        }
        if (plano.tipo === 'mensal') {
            temMensalSemData = true;
            return;
        }
        if (plano.semana && plano.dia) {
            datas.push(formatarDataChave(obterDataSemanaDia(plano.semana, plano.dia, app.anoAtual)));
        }
    });

    const anoAtual = new Date().getFullYear();
    if (temMensalSemData) {
        datas.push(`${anoAtual}-01-01`, `${anoAtual}-12-31`);
    }
    if (!datas.length) {
        return { inicio: `${anoAtual}-01-01`, fim: `${anoAtual}-12-31` };
    }

    datas.sort();
    return { inicio: datas[0], fim: datas[datas.length - 1] };
}

function aplicarPresetPeriodoContagem(preset) {
    const hoje = new Date();
    let inicio = '';
    let fim = '';

    if (preset === 'semana') {
        const inicioSemana = obterInicioSemana(obterNumeroSemana(hoje), hoje.getFullYear());
        const fimSemana = new Date(inicioSemana);
        fimSemana.setDate(inicioSemana.getDate() + 6);
        inicio = formatarDataChave(inicioSemana);
        fim = formatarDataChave(fimSemana);
    } else if (preset === 'mes') {
        inicio = formatarDataChave(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
        fim = formatarDataChave(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    } else if (['3m', '6m', '9m', '12m'].includes(preset)) {
        const meses = Number(preset.replace('m', ''));
        inicio = formatarDataChave(subtrairMesesDataContagem(hoje, meses));
        fim = formatarDataChave(hoje);
    } else if (preset === 'tudo') {
        const intervalo = obterIntervaloTodoPeriodoContagem();
        inicio = intervalo.inicio;
        fim = intervalo.fim;
    } else {
        return;
    }

    fecharPopoverPeriodoContagem();
    aplicarPeriodoContagemDatas(inicio, fim);
}

function usarSemanaAtualContagem() {
    aplicarPresetPeriodoContagem('semana');
}

function usarMesAtualContagem() {
    aplicarPresetPeriodoContagem('mes');
}

function obterItensBaseContagem() {
    return obterItensBaseContagemNucleo({
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
    });
}

function criarValorFiltroCategoriaContagem(tipo, categoria) {
    return `${tipo}|${categoria === '__sem_categoria' ? '__sem_categoria' : encodeURIComponent(categoria)}`;
}

function decodificarFiltroCategoriaContagem(valor) {
    const texto = String(valor || '');
    const separador = texto.indexOf('|');
    if (separador <= 0) return { tipo: '', categoria: texto };

    const tipo = texto.slice(0, separador);
    if (!PAINEIS_CONTAGEM.some(config => config.tipo === tipo)) {
        return { tipo: '', categoria: texto };
    }

    const bruto = texto.slice(separador + 1);
    if (bruto === '__sem_categoria') return { tipo, categoria: '__sem_categoria' };
    try {
        return { tipo, categoria: decodeURIComponent(bruto) };
    } catch {
        return { tipo: '', categoria: texto };
    }
}

function atualizarFiltrosTiposContagem() {
    const obterUsados = mensal => (Array.isArray(app.planejamentos) ? app.planejamentos : [])
        .filter(plano => plano &&
            !planejamentoEhNotaDia(plano) &&
            !planejamentoEhNotaSemana(plano) &&
            (plano.tipo === 'mensal') === mensal)
        .map(plano => String(plano.refeicao || '').trim())
        .filter(Boolean);

    const configs = [
        {
            id: 'contagem-filtro-tipo-refeicao',
            placeholder: 'Todos os tipos de refeição',
            valores: [...(app.tiposRefeicao || []), ...obterUsados(false)],
        },
        {
            id: 'contagem-filtro-tipo-uso',
            placeholder: 'Todos os tipos de uso',
            valores: [...(app.tiposUso || []), ...obterUsados(true)],
        },
    ];

    configs.forEach(({ id, placeholder, valores }) => {
        const select = document.getElementById(id);
        if (!select) return;

        const valorAtual = select.value;
        const opcoes = normalizarListaTextoConfiguravel(valores);
        const html = `<option value="">${escaparHtml(placeholder)}</option>` +
            opcoes.map(opcao => `<option value="${escaparHtml(opcao)}">${escaparHtml(opcao)}</option>`).join('');

        if (select._htmlOpcoes !== html) {
            select.innerHTML = html;
            select._htmlOpcoes = html;
        }

        select.value = opcoes.includes(valorAtual) ? valorAtual : '';
    });
}

function atualizarFiltrosContagem(itensBase = obterItensBaseContagem()) {
    atualizarFiltrosTiposContagem();
    const filtroCategoria = document.getElementById('contagem-filtro-categoria');
    if (!filtroCategoria) return;

    const valorAtual = filtroCategoria.value;
    const grupos = PAINEIS_CONTAGEM.map(config => {
        const itensTipo = itensBase.filter(item => item.itemTipo === config.tipo);
        const categorias = Array.from(new Set(
            itensTipo
                .map(item => String(item.categoria || '').trim())
                .filter(Boolean)
        )).sort((a, b) => a.localeCompare(b, 'pt-BR'));
        const temSemCategoria = itensTipo.some(item => !String(item.categoria || '').trim());
        if (!categorias.length && !temSemCategoria) return '';

        const opcoes = categorias.map(categoria =>
            `<option value="${escaparHtml(criarValorFiltroCategoriaContagem(config.tipo, categoria))}">${escaparHtml(categoria)}</option>`
        );
        if (temSemCategoria) {
            opcoes.push(`<option value="${escaparHtml(criarValorFiltroCategoriaContagem(config.tipo, '__sem_categoria'))}">Sem categoria</option>`);
        }

        return `<optgroup label="${escaparHtml(config.titulo)}">${opcoes.join('')}</optgroup>`;
    }).join('');

    const html = '<option value="">Todas as categorias</option>' + grupos;
    if (filtroCategoria._htmlOpcoes !== html) {
        filtroCategoria.innerHTML = html;
        filtroCategoria._htmlOpcoes = html;
    }

    const existeAtual = Array.from(filtroCategoria.options).some(option => option.value === valorAtual);
    filtroCategoria.value = existeAtual ? valorAtual : '';
}

function contarItensNoPeriodo(dataInicio, dataFim, modo = 'direta', filtros = {}) {
    return contarItensNoPeriodoNucleo({
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        planejamentosGrupos: app.planejamentosGrupos,
    }, {
        dataInicio,
        dataFim,
        modo,
        filtros,
        anoReferencia: app.anoAtual,
    });
}

const CONTAGEM_PREFERENCIAS_CHAVE = 'cardapio_contagem_prefs';
const PAINEIS_CONTAGEM = [
    {
        tipo: 'alimento',
        titulo: 'Alimentos',
        letra: 'A',
        colecaoCategorias: 'categoriasAlimentos',
        vazioPeriodo: 'Nenhum alimento planejado no período selecionado.',
        vazioFiltros: 'Nenhum alimento encontrado com os filtros atuais.',
    },
    {
        tipo: 'receita',
        titulo: 'Receitas',
        letra: 'R',
        colecaoCategorias: 'categorias',
        vazioPeriodo: 'Nenhuma receita planejada no período selecionado.',
        vazioFiltros: 'Nenhuma receita encontrada com os filtros atuais.',
    },
    {
        tipo: 'refeicao',
        titulo: 'Refeições',
        letra: 'M',
        colecaoCategorias: 'categoriasRefeicoes',
        vazioPeriodo: 'Nenhuma refeição planejada no período selecionado.',
        vazioFiltros: 'Nenhuma refeição encontrada com os filtros atuais.',
    },
];
let contagemRenderTimer = null;

function obterGrupoSelecionadoContagem() {
    const ids = app.planejamentosGrupos.map(grupo => String(grupo.id));
    const atual = String(app.contagemUi.grupo || '');
    if (ids.includes(atual)) return atual;

    const ativo = normalizarGrupoPlanejamento(app.planejamentoAtivo);
    app.contagemUi.grupo = ids.includes(ativo) ? ativo : (ids[0] || 'adulto');
    return app.contagemUi.grupo;
}

function selecionarGrupoContagem(grupo) {
    const valor = String(grupo || '');
    if (!app.planejamentosGrupos.some(item => String(item.id) === valor)) return;
    if (obterGrupoSelecionadoContagem() === valor) return;

    app.contagemUi.grupo = valor;
    salvarPreferenciasContagem();
    renderizarContagemAlimentos();
}

function atualizarBotoesGrupoContagem() {
    const container = document.getElementById('contagem-filtro-grupo');
    if (!container) return;

    const grupos = app.planejamentosGrupos;
    const assinatura = grupos.map(grupo => `${grupo.id}:${grupo.nome}`).join('|');
    if (container.dataset.grupos !== assinatura) {
        container.innerHTML = grupos.map(grupo =>
            `<button type="button" class="segmento" data-grupo-contagem="${escaparHtml(String(grupo.id))}" aria-pressed="false" onclick="selecionarGrupoContagem(this.dataset.grupoContagem)">${escaparHtml(grupo.nome)}</button>`
        ).join('');
        container.dataset.grupos = assinatura;
    }

    const grupoAtual = obterGrupoSelecionadoContagem();
    Array.from(container.querySelectorAll('[data-grupo-contagem]')).forEach(botao => {
        const ativo = botao.dataset.grupoContagem === grupoAtual;
        botao.classList.toggle('ativo', ativo);
        botao.setAttribute('aria-pressed', String(ativo));
    });
}

function carregarPreferenciasContagem() {
    if (app.contagemUi.preferenciasCarregadas) return;
    app.contagemUi.preferenciasCarregadas = true;

    try {
        const salvas = JSON.parse(localStorage.getItem(CONTAGEM_PREFERENCIAS_CHAVE) || '{}');
        if (salvas?.agrupamento === 'categoria' || salvas?.agrupamento === 'lista') {
            app.contagemUi.agrupamento = salvas.agrupamento;
        }
        if (['vezes', 'menos', 'nome', 'categoria'].includes(salvas?.ordenacao)) {
            app.contagemUi.ordenacao = salvas.ordenacao;
        }
        const idsGrupos = app.planejamentosGrupos.map(grupo => String(grupo.id));
        if (typeof salvas?.grupo === 'string' && idsGrupos.includes(salvas.grupo)) {
            app.contagemUi.grupo = salvas.grupo;
        }
        if (Array.isArray(salvas?.gruposRecolhidos)) {
            app.contagemUi.categoriasRecolhidas = new Set(
                salvas.gruposRecolhidos.filter(chave => typeof chave === 'string')
            );
        }
    } catch (error) {
        console.error('Preferencias da contagem invalidas. Usando os valores padrao.', error);
    }
}

function salvarPreferenciasContagem() {
    try {
        localStorage.setItem(CONTAGEM_PREFERENCIAS_CHAVE, JSON.stringify({
            agrupamento: app.contagemUi.agrupamento,
            ordenacao: app.contagemUi.ordenacao,
            grupo: obterGrupoSelecionadoContagem(),
            gruposRecolhidos: Array.from(app.contagemUi.categoriasRecolhidas),
        }));
    } catch (error) {
        console.error('Nao foi possivel salvar as preferencias da contagem.', error);
    }
}

function sincronizarToggleFiltrosContagem() {
    const aberto = Boolean(app.contagemUi.filtrosAbertosMobile);
    const botao = document.getElementById('btn-filtros-contagem');
    if (botao) {
        botao.setAttribute('aria-expanded', String(aberto));
        botao.classList.toggle('aberto', aberto);
    }
    const controles = document.getElementById('filtros-contagem');
    if (controles) controles.classList.toggle('filtros-abertos', aberto);
}

function alternarFiltrosContagemMobile() {
    app.contagemUi.filtrosAbertosMobile = !app.contagemUi.filtrosAbertosMobile;
    sincronizarToggleFiltrosContagem();
}

function sincronizarControlesContagem() {
    atualizarBotoesGrupoContagem();
    document.querySelectorAll('[data-agrupamento-contagem]').forEach(botao => {
        const ativo = botao.dataset.agrupamentoContagem === app.contagemUi.agrupamento;
        botao.classList.toggle('ativo', ativo);
        botao.setAttribute('aria-pressed', String(ativo));
    });

    const ordenacao = document.getElementById('contagem-ordenacao');
    if (ordenacao && ordenacao.value !== app.contagemUi.ordenacao) {
        ordenacao.value = app.contagemUi.ordenacao;
    }

    sincronizarToggleFiltrosContagem();
}

function selecionarAgrupamentoContagem(agrupamento) {
    const valor = agrupamento === 'lista' ? 'lista' : 'categoria';
    if (app.contagemUi.agrupamento === valor) return;

    app.contagemUi.agrupamento = valor;
    salvarPreferenciasContagem();
    renderizarContagemAlimentos();
}

function alterarOrdenacaoContagem(valor) {
    const permitidas = ['vezes', 'menos', 'nome', 'categoria'];
    const ordenacao = permitidas.includes(valor) ? valor : 'vezes';
    if (app.contagemUi.ordenacao === ordenacao) return;

    app.contagemUi.ordenacao = ordenacao;
    salvarPreferenciasContagem();
    renderizarContagemAlimentos();
}

function temFiltrosAtivosContagem(filtros = {}) {
    return Boolean(
        filtros.origem ||
        filtros.tipoRefeicao ||
        filtros.tipoUso ||
        filtros.categoria ||
        String(filtros.busca || '').trim()
    );
}

function normalizarParaDestaqueContagem(valor) {
    return String(valor ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
}

function destacarTermoBuscaContagem(texto, termo) {
    const original = String(texto ?? '');
    const termoNormalizado = normalizarParaDestaqueContagem(termo).replace(/\s+/g, ' ').trim();
    if (!termoNormalizado) return escaparHtml(original);

    let normalizado = '';
    const mapa = [];
    for (let i = 0; i < original.length; i += 1) {
        const parte = normalizarParaDestaqueContagem(original[i]);
        for (let j = 0; j < parte.length; j += 1) {
            normalizado += parte[j];
            mapa.push(i);
        }
    }

    let posicao = normalizado.indexOf(termoNormalizado);
    if (posicao === -1) return escaparHtml(original);

    const partes = [];
    let cursor = 0;
    while (posicao !== -1) {
        const inicio = mapa[posicao];
        const fim = mapa[posicao + termoNormalizado.length - 1] + 1;
        if (inicio > cursor) partes.push(escaparHtml(original.slice(cursor, inicio)));
        partes.push(`<mark class="marca-busca-contagem">${escaparHtml(original.slice(inicio, fim))}</mark>`);
        cursor = fim;
        posicao = normalizado.indexOf(termoNormalizado, posicao + termoNormalizado.length);
    }
    if (cursor < original.length) partes.push(escaparHtml(original.slice(cursor)));
    return partes.join('');
}

function renderizarBadgeCategoriaContagem(categoria, tipo, busca = '') {
    if (!categoria) return '';
    const cor = gerarCorCategoria(categoria, tipo);
    const texto = corTextoParaFundo(cor);
    return `<span class="badge-categoria badge-categoria-colorida" style="--categoria-cor:${cor};--categoria-texto:${texto};">${destacarTermoBuscaContagem(categoria, busca)}</span>`;
}

function renderizarBadgeTagContagem(tag, busca = '') {
    const cor = gerarCorTag(tag);
    const texto = corTextoParaFundo(cor);
    return `<span class="badge-tag badge-tag-colorida" style="--tag-cor:${cor};--tag-texto:${texto};">${destacarTermoBuscaContagem(tag, busca)}</span>`;
}

function renderizarLinhaContagem(item, opcoes = {}) {
    const buscar = opcoes.busca || '';
    const mostrarCategoria = Boolean(opcoes.mostrarCategoria);
    const categoriaHtml = mostrarCategoria
        ? (item.categoria
            ? renderizarBadgeCategoriaContagem(item.categoria, item.itemTipo, buscar)
            : '<span class="badge-neutra">Sem categoria</span>')
        : '';
    const tagsHtml = Array.isArray(item.tags) && item.tags.length
        ? item.tags.map(tag => renderizarBadgeTagContagem(tag, buscar)).join('')
        : '';
    const metadadosHtml = categoriaHtml || tagsHtml
        ? `<span class="linha-contagem-metadados">${categoriaHtml}${tagsHtml}</span>`
        : '';
    const vezes = Number(item.vezes) || 0;
    const idDetalhe = `detalhe-contagem-${item.itemTipo}-${String(item.itemId || '').replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    const descricao = `${item.nome} — ${vezes} ${vezes === 1 ? 'vez' : 'vezes'}. Ver onde apareceu.`;

    return `
        <div class="item-contagem">
            <button type="button" class="linha-contagem linha-contagem-${item.itemTipo}" data-item-tipo="${escaparHtml(item.itemTipo)}" data-item-id="${escaparHtml(item.itemId)}" aria-expanded="false" aria-controls="${escaparHtml(idDetalhe)}" aria-label="${escaparHtml(descricao)}" title="Ver onde apareceu" onclick="alternarDetalhesItemContagem(this)">
                <span class="linha-contagem-texto">
                    <strong>${destacarTermoBuscaContagem(item.nome, buscar)}</strong>
                    ${metadadosHtml}
                </span>
                <span class="numero-contagem" aria-hidden="true">${vezes}x</span>
                <span class="linha-contagem-seta" aria-hidden="true">▸</span>
            </button>
            <div class="detalhes-contagem-item" id="${escaparHtml(idDetalhe)}" hidden></div>
        </div>
    `;
}

function renderizarGrupoCategoriaContagem(grupo, config, indice, opcoes = {}) {
    const chave = `${config.tipo}:${grupo.categoria || '__sem_categoria'}`;
    const recolhido = app.contagemUi.categoriasRecolhidas.has(chave);
    const idItens = `grupo-contagem-${config.tipo}-${indice}`;
    const nome = grupo.categoria || 'Sem categoria';
    const cor = grupo.categoria ? gerarCorCategoria(grupo.categoria, config.tipo) : '';
    const meta = `${grupo.totalItens} ${grupo.totalItens === 1 ? 'item' : 'itens'} · ${grupo.totalOcorrencias}x`;
    const busca = opcoes.busca || '';

    return `
        <section class="grupo-contagem${grupo.categoria ? '' : ' grupo-contagem-sem-categoria'}${recolhido ? ' recolhido' : ''}"${cor ? ` style="--categoria-cor:${cor};"` : ''}>
            <button type="button" class="grupo-contagem-cabecalho" data-grupo-contagem="${escaparHtml(chave)}" aria-expanded="${String(!recolhido)}" aria-controls="${idItens}" onclick="alternarGrupoCategoriaContagem(this)">
                <span class="grupo-contagem-marca" aria-hidden="true"></span>
                <span class="grupo-contagem-nome">${destacarTermoBuscaContagem(nome, busca)}</span>
                <span class="grupo-contagem-meta">${meta}</span>
                <span class="grupo-contagem-seta" aria-hidden="true">${recolhido ? '▸' : '▾'}</span>
            </button>
            <div class="grupo-contagem-itens" id="${idItens}"${recolhido ? ' hidden' : ''}>
                ${grupo.itens.map(item => renderizarLinhaContagem(item, { busca })).join('')}
            </div>
        </section>
    `;
}

function alternarGrupoCategoriaContagem(botao) {
    const chave = botao?.dataset?.grupoContagem;
    if (!chave) return;

    const recolher = !app.contagemUi.categoriasRecolhidas.has(chave);
    if (recolher) app.contagemUi.categoriasRecolhidas.add(chave);
    else app.contagemUi.categoriasRecolhidas.delete(chave);
    salvarPreferenciasContagem();

    botao.setAttribute('aria-expanded', String(!recolher));
    const seta = botao.querySelector('.grupo-contagem-seta');
    if (seta) seta.textContent = recolher ? '▸' : '▾';

    const secao = botao.closest('.grupo-contagem');
    if (secao) secao.classList.toggle('recolhido', recolher);
    const itens = secao?.querySelector('.grupo-contagem-itens');
    if (itens) itens.hidden = recolher;
    atualizarAcoesGruposContagem();
}

function recolherTodasCategoriasContagem(recolher) {
    if (recolher) {
        document.querySelectorAll('#lista-contagem-alimentos .grupo-contagem-cabecalho').forEach(botao => {
            const chave = botao.dataset.grupoContagem;
            if (chave) app.contagemUi.categoriasRecolhidas.add(chave);
        });
    } else {
        app.contagemUi.categoriasRecolhidas.clear();
    }
    salvarPreferenciasContagem();
    renderizarContagemAlimentos();
}

function renderizarDetalhesOcorrenciasContagem(ocorrencias) {
    if (!Array.isArray(ocorrencias) || ocorrencias.length === 0) {
        return '<p class="detalhes-contagem-vazio">Nenhuma ocorrência localizada para este item no período selecionado.</p>';
    }

    const total = ocorrencias.reduce((soma, ocorrencia) => soma + (Number(ocorrencia.repeticoes) || 0), 0);
    const itens = ocorrencias.map(ocorrencia => {
        let quando = 'Data não informada';
        if (ocorrencia.data) {
            quando = formatarDataRegistro(ocorrencia.data);
        } else if (ocorrencia.dataInicioSemana && ocorrencia.dataFimSemana) {
            const inicio = formatarDataRegistro(ocorrencia.dataInicioSemana, { day: '2-digit', month: '2-digit' });
            const fim = formatarDataRegistro(ocorrencia.dataFimSemana);
            quando = `${inicio} a ${fim}`;
        }
        const semana = ocorrencia.semana ? `Semana ${ocorrencia.semana}` : '';
        const chips = [];
        if (ocorrencia.grupoNome) chips.push(`<span class="ocorrencia-chip">${escaparHtml(ocorrencia.grupoNome)}</span>`);
        if (ocorrencia.refeicao) chips.push(`<span class="ocorrencia-chip">${escaparHtml(ocorrencia.refeicao)}</span>`);
        if (ocorrencia.repeticoes > 1) chips.push(`<span class="ocorrencia-repeticoes">${ocorrencia.repeticoes}x</span>`);
        const via = Array.isArray(ocorrencia.via) && ocorrencia.via.length
            ? `via ${ocorrencia.via.map(item => `${item.tipo === 'refeicao' ? 'Refeição' : 'Receita'} <strong>${escaparHtml(item.nome)}</strong>`).join(' › ')}`
            : 'planejado diretamente';

        return `
            <li class="ocorrencia-contagem">
                <div class="ocorrencia-quando">
                    <span class="ocorrencia-data">${escaparHtml(quando)}</span>
                    ${semana ? `<span class="ocorrencia-semana">· ${escaparHtml(semana)}</span>` : ''}
                </div>
                <div class="ocorrencia-onde">
                    ${chips.join('')}
                    <span class="ocorrencia-via">${via}</span>
                </div>
            </li>
        `;
    }).join('');

    return `
        <div class="detalhes-contagem-cabecalho">
            <strong>Onde apareceu</strong>
            <span>${total} ${total === 1 ? 'ocorrência' : 'ocorrências'} no período</span>
        </div>
        <ul class="lista-ocorrencias-contagem">${itens}</ul>
    `;
}

function alternarDetalhesItemContagem(botao) {
    const idDetalhe = botao?.getAttribute('aria-controls');
    const detalhe = idDetalhe ? document.getElementById(idDetalhe) : null;
    if (!detalhe) return;

    const abrir = detalhe.hidden;
    if (!abrir) {
        detalhe.hidden = true;
        botao.setAttribute('aria-expanded', 'false');
        return;
    }

    const consulta = app.contagemUi.consultaAtual;
    if (!consulta) return;

    const ocorrencias = listarOcorrenciasItemContagemNucleo({
        alimentos: app.alimentos,
        receitas: app.receitas,
        refeicoes: app.refeicoes,
        planejamentos: app.planejamentos,
        planejamentosGrupos: app.planejamentosGrupos,
    }, botao.dataset.itemTipo || '', botao.dataset.itemId || '', {
        dataInicio: consulta.dataInicio,
        dataFim: consulta.dataFim,
        modo: consulta.modo,
        filtros: {
            grupo: consulta.grupo,
            origem: consulta.origem,
            tipoRefeicao: consulta.tipoRefeicao,
            tipoUso: consulta.tipoUso,
        },
        anoReferencia: app.anoAtual,
    });

    detalhe.innerHTML = renderizarDetalhesOcorrenciasContagem(ocorrencias);
    detalhe.hidden = false;
    botao.setAttribute('aria-expanded', 'true');
}

function renderizarPainelContagem(config, itens, opcoes = {}) {
    const agrupamento = opcoes.agrupamento || 'categoria';
    const busca = opcoes.busca || '';
    const resumo = resumirPainelContagemNucleo(itens);
    const idTitulo = `titulo-painel-contagem-${config.tipo}`;
    const idPainel = `painel-contagem-${config.tipo}`;
    let corpo;

    if (itens.length === 0) {
        const temBaseTipo = Boolean(opcoes.temItensBasePorTipo?.[config.tipo]);
        const mensagem = temBaseTipo ? config.vazioFiltros : config.vazioPeriodo;
        const mostrarLimpar = temBaseTipo && opcoes.temFiltrosAtivos;
        corpo = `
            <div class="painel-contagem-vazio">
                <p>${escaparHtml(mensagem)}</p>
                ${mostrarLimpar ? '<button type="button" class="btn-secundario btn-limpar-vazio-contagem" onclick="limparFiltrosContagem()">Limpar filtros</button>' : ''}
            </div>
        `;
    } else if (agrupamento === 'categoria') {
        const ordemCategorias = Array.isArray(app[config.colecaoCategorias]) ? app[config.colecaoCategorias] : [];
        const grupos = agruparItensContagemPorCategoriaNucleo(itens, ordemCategorias);
        corpo = `<div class="grupos-contagem">${grupos.map((grupo, indice) => renderizarGrupoCategoriaContagem(grupo, config, indice, { busca })).join('')}</div>`;
    } else {
        corpo = `<div class="lista-contagem-plana">${itens.map(item => renderizarLinhaContagem(item, { mostrarCategoria: true, busca })).join('')}</div>`;
    }

    const textoItens = `${resumo.totalItens} ${resumo.totalItens === 1 ? 'item distinto' : 'itens distintos'}`;
    const textoOcorrencias = `${resumo.totalOcorrencias} ${resumo.totalOcorrencias === 1 ? 'ocorrência' : 'ocorrências'}`;

    return `
        <section class="painel-contagem painel-contagem-${config.tipo}" id="${idPainel}" aria-labelledby="${idTitulo}">
            <div class="painel-contagem-cabecalho">
                <span class="painel-contagem-icone" aria-hidden="true">${config.letra}</span>
                <div class="painel-contagem-titulo">
                    <h3 id="${idTitulo}">${escaparHtml(config.titulo)}</h3>
                    <p>${textoItens} · ${textoOcorrencias}</p>
                </div>
            </div>
            <div class="painel-contagem-corpo">${corpo}</div>
        </section>
    `;
}

function obterFiltrosContagem() {
    const categoriaInfo = decodificarFiltroCategoriaContagem(
        document.getElementById('contagem-filtro-categoria')?.value || ''
    );

    return {
        grupo: obterGrupoSelecionadoContagem(),
        origem: document.getElementById('contagem-filtro-origem')?.value || '',
        tipoRefeicao: document.getElementById('contagem-filtro-tipo-refeicao')?.value || '',
        tipoUso: document.getElementById('contagem-filtro-tipo-uso')?.value || '',
        categoria: categoriaInfo.categoria,
        categoriaTipo: categoriaInfo.tipo,
        busca: document.getElementById('contagem-busca')?.value || '',
        ordenacao: document.getElementById('contagem-ordenacao')?.value || app.contagemUi.ordenacao || 'vezes',
        agrupamento: app.contagemUi.agrupamento,
    };
}

function definirEstadoPeriodoContagem(erro) {
    const invalido = Boolean(erro);
    ['contagem-inicio', 'contagem-fim'].forEach(id => {
        const input = document.getElementById(id);
        if (!input) return;
        if (invalido) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
    });
}

function atualizarBotaoLimparFiltrosContagem(temFiltrosAtivos) {
    const botao = document.getElementById('btn-limpar-filtros-contagem');
    if (!botao) return;
    botao.disabled = !temFiltrosAtivos;
}

function renderizarChipsFiltrosContagem(filtros) {
    const container = document.getElementById('chips-filtros-contagem');
    if (!container) return;

    const chips = [];
    if (filtros.origem) {
        const nomeOrigem = filtros.origem === 'semana' ? 'Por semana' : 'Por dia';
        chips.push({ campo: 'origem', rotulo: `Origem: ${nomeOrigem}` });
    }
    if (filtros.tipoRefeicao) {
        chips.push({ campo: 'tipoRefeicao', rotulo: `Tipo de refeição: ${filtros.tipoRefeicao}` });
    }
    if (filtros.tipoUso) {
        chips.push({ campo: 'tipoUso', rotulo: `Tipo de uso: ${filtros.tipoUso}` });
    }
    if (filtros.categoria) {
        const painelTipo = PAINEIS_CONTAGEM.find(config => config.tipo === filtros.categoriaTipo);
        const nomeCategoria = filtros.categoria === '__sem_categoria' ? 'Sem categoria' : filtros.categoria;
        chips.push({
            campo: 'categoria',
            rotulo: `Categoria: ${nomeCategoria}${painelTipo ? ` (${painelTipo.titulo})` : ''}`,
        });
    }
    if (filtros.busca.trim()) {
        chips.push({ campo: 'busca', rotulo: `Busca: "${filtros.busca.trim()}"` });
    }

    if (!chips.length) {
        container.hidden = true;
        container.innerHTML = '';
        return;
    }

    container.hidden = false;
    container.innerHTML = `
        <span class="chips-filtros-rotulo">Filtros ativos</span>
        ${chips.map(chip => `
            <button type="button" class="chip-filtro-contagem" onclick="removerFiltroContagem('${chip.campo}')" aria-label="Remover filtro: ${escaparHtml(chip.rotulo)}">
                ${escaparHtml(chip.rotulo)} <span aria-hidden="true">×</span>
            </button>
        `).join('')}
    `;
}

function removerFiltroContagem(campo) {
    const ids = {
        origem: 'contagem-filtro-origem',
        tipoRefeicao: 'contagem-filtro-tipo-refeicao',
        tipoUso: 'contagem-filtro-tipo-uso',
        categoria: 'contagem-filtro-categoria',
        busca: 'contagem-busca',
    };
    const id = ids[campo];
    if (!id) return;
    const elemento = document.getElementById(id);
    if (elemento) elemento.value = '';
    renderizarContagemAlimentos();
}

function limparFiltrosContagem() {
    [
        'contagem-filtro-origem',
        'contagem-filtro-tipo-refeicao',
        'contagem-filtro-tipo-uso',
        'contagem-filtro-categoria',
        'contagem-busca',
    ].forEach(id => {
        const campo = document.getElementById(id);
        if (campo) campo.value = '';
    });
    renderizarContagemAlimentos();
}

function atualizarResumoFiltrosContagem(periodo, filtros) {
    const alvo = document.getElementById('contagem-resumo-filtros');
    if (!alvo) return;

    if (!periodo.valido) {
        alvo.textContent = 'Período inválido';
        return;
    }

    const formatarData = dataStr => dataStr ? dataStr.split('-').reverse().join('/') : '';
    const grupo = app.planejamentosGrupos.find(item => String(item.id) === obterGrupoSelecionadoContagem());
    const partes = [`${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)}`];
    if (grupo?.nome) partes.push(grupo.nome);
    const ativos = [
        filtros.origem,
        filtros.tipoRefeicao,
        filtros.tipoUso,
        filtros.categoria,
        filtros.busca.trim(),
    ].filter(Boolean).length;
    if (ativos) partes.push(`${ativos} ${ativos === 1 ? 'filtro ativo' : 'filtros ativos'}`);
    alvo.textContent = partes.join(' · ');
}

function atualizarAtalhosPaineisContagem(filtradosPorTipo = {}) {
    PAINEIS_CONTAGEM.forEach(config => {
        const alvo = document.getElementById(`contagem-atalho-${config.tipo}`);
        if (!alvo) return;
        const resumo = resumirPainelContagemNucleo(filtradosPorTipo[config.tipo] || []);
        alvo.textContent = String(resumo.totalItens);
    });
}

function irParaPainelContagem(tipo) {
    const painel = document.getElementById(`painel-contagem-${tipo}`);
    if (!painel) return;
    painel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function atualizarAcoesGruposContagem() {
    const acoes = document.getElementById('acoes-grupos-contagem');
    if (!acoes) return;

    const container = document.getElementById('lista-contagem-alimentos');
    const emModoLista = container?.classList.contains('modo-lista-contagem');
    const cabecalhos = emModoLista
        ? []
        : Array.from(document.querySelectorAll('#lista-contagem-alimentos .grupo-contagem-cabecalho'));
    const mostrar = cabecalhos.length > 0;
    acoes.hidden = !mostrar;
    if (!mostrar) return;

    const chaves = cabecalhos.map(botao => botao.dataset.grupoContagem).filter(Boolean);
    const recolhidas = chaves.filter(chave => app.contagemUi.categoriasRecolhidas.has(chave)).length;
    const btnRecolher = acoes.querySelector('.btn-recolher-categorias');
    const btnExpandir = acoes.querySelector('.btn-expandir-categorias');
    if (btnRecolher) btnRecolher.disabled = recolhidas === chaves.length;
    if (btnExpandir) btnExpandir.disabled = recolhidas === 0;
}

function agendarRenderizacaoContagem() {
    const visao = document.getElementById('visao-contagem');
    if (!visao || visao.style.display === 'none') return;
    if (contagemRenderTimer) clearTimeout(contagemRenderTimer);
    contagemRenderTimer = setTimeout(() => {
        contagemRenderTimer = null;
        renderizarContagemAlimentos();
    }, 160);
}

function renderizarContagemAlimentos() {
    const container = document.getElementById('lista-contagem-alimentos');
    const visao = document.getElementById('visao-contagem');
    if (!container || !visao || visao.style.display === 'none') return;
    if (contagemRenderTimer) {
        clearTimeout(contagemRenderTimer);
        contagemRenderTimer = null;
    }

    carregarPreferenciasContagem();
    configurarEventosPeriodoContagem();
    configurarPeriodoContagemPadrao();
    const inicio = document.getElementById('contagem-inicio')?.value;
    const fim = document.getElementById('contagem-fim')?.value;
    const modo = document.getElementById('contagem-modo')?.value || 'direta';
    atualizarFiltrosContagem();
    sincronizarControlesContagem();
    const filtros = obterFiltrosContagem();
    const periodo = normalizarPeriodoContagem(inicio, fim);
    definirEstadoPeriodoContagem(periodo.erro);
    atualizarBotaoPeriodoContagem(periodo);
    if (app.contagemUi.periodoAberto && periodo.valido) {
        const base = Number(app.contagemUi.periodoAnoBase);
        const anoFim = Number(periodo.fim.slice(0, 4));
        if (!Number.isInteger(base) || anoFim > base || anoFim < base - 1) {
            app.contagemUi.periodoAnoBase = anoFim;
        }
    }
    renderizarMesesPeriodoContagem(periodo);
    const temFiltrosAtivos = temFiltrosAtivosContagem(filtros);

    atualizarBotaoLimparFiltrosContagem(temFiltrosAtivos);
    renderizarChipsFiltrosContagem(filtros);
    atualizarResumoFiltrosContagem(periodo, filtros);

    if (!periodo.valido) {
        app.contagemUi.consultaAtual = null;
        const mensagem = periodo.erro === 'invertido'
            ? 'A data de início deve ser anterior ou igual à data de fim.'
            : 'Informe uma data de início e uma data de fim válidas.';
        container.innerHTML = `<div class="sem-resultados" role="status">${mensagem}</div>`;
        const acoes = document.getElementById('acoes-grupos-contagem');
        if (acoes) acoes.hidden = true;
        const atalhos = document.getElementById('atalhos-paineis-contagem');
        if (atalhos) atalhos.hidden = true;
        return;
    }

    app.contagemUi.consultaAtual = {
        dataInicio: periodo.inicio,
        dataFim: periodo.fim,
        modo,
        grupo: filtros.grupo,
        origem: filtros.origem,
        tipoRefeicao: filtros.tipoRefeicao,
        tipoUso: filtros.tipoUso,
    };

    const resultado = contarItensNoPeriodo(periodo.inicio, periodo.fim, modo, {
        grupo: filtros.grupo,
        origem: filtros.origem,
        tipoRefeicao: filtros.tipoRefeicao,
        tipoUso: filtros.tipoUso,
    });
    const resultadoBase = contarItensNoPeriodo(periodo.inicio, periodo.fim, modo, {
        grupo: filtros.grupo,
    });
    const itensPorTipo = separarItensContagemPorTipoNucleo(resultado.total);
    const basePorTipo = separarItensContagemPorTipoNucleo(resultadoBase.total);
    const temItensBasePorTipo = {};
    const filtradosPorTipo = {};

    PAINEIS_CONTAGEM.forEach(config => {
        temItensBasePorTipo[config.tipo] = (basePorTipo[config.tipo] || []).some(item => item.vezes > 0);
        const ordemCategorias = Array.isArray(app[config.colecaoCategorias]) ? app[config.colecaoCategorias] : [];
        filtradosPorTipo[config.tipo] = ordenarItensContagemNucleo(
            filtrarItensContagemNucleo(itensPorTipo[config.tipo] || [], {
                categoria: filtros.categoria,
                categoriaTipo: filtros.categoriaTipo,
                busca: filtros.busca,
            }),
            filtros.ordenacao,
            ordemCategorias
        );
    });

    container.classList.toggle('modo-lista-contagem', filtros.agrupamento === 'lista');
    container.innerHTML = PAINEIS_CONTAGEM
        .map(config => renderizarPainelContagem(config, filtradosPorTipo[config.tipo], {
            agrupamento: filtros.agrupamento,
            busca: filtros.busca,
            temFiltrosAtivos,
            temItensBasePorTipo,
        }))
        .join('');

    const atalhos = document.getElementById('atalhos-paineis-contagem');
    if (atalhos) atalhos.hidden = false;
    atualizarAtalhosPaineisContagem(filtradosPorTipo);
    atualizarAcoesGruposContagem();
}

/* ==================== TAGS ====================
   Gerenciar tags de receitas */

function normalizarTags() {
    app.tags = normalizarListaTextoConfiguravel(
        app.tags,
        [
            ...app.receitas.flatMap(receita => obterTagsReceita(receita)),
            ...app.alimentos.flatMap(alimento => obterTagsReceita(alimento)),
            ...app.refeicoes.flatMap(refeicao => obterTagsReceita(refeicao)),
        ]
    );
}

function atualizarSelectTags(tagsSelecionadas = []) {
    renderizarCheckboxesTags('tags-receita', 'tags-receita', tagsSelecionadas);
}

function atualizarSelectTagsAlimento(tagsSelecionadas = []) {
    renderizarCheckboxesTags('tags-alimento', 'tags-alimento', tagsSelecionadas);
}

function obterTagsSelecionadasAlimento() {
    return Array.from(document.querySelectorAll('input[name="tags-alimento"]:checked'))
        .map(input => input.value);
}

function abrirTags() {
    abrirModal('modal-tags');
    renderizarTags();
}

const gerenciadorTags = window.GerenciadorListas.criar({
    colecao: 'tags',
    inputId: 'nova-tag',
    containerId: 'lista-tags',
    permiteEdicao: true,
    colecaoCor: 'tags',
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: normalizarTags,
    mensagens: {
        vazio: 'Digite uma tag!',
        duplicado: 'Esta tag já existe!',
        vazioLista: 'Nenhuma tag cadastrada.',
        promptEdicao: 'Novo nome da tag:',
    },
    renderNome: tag => renderizarBadgeTag(tag),
    renderControles: (tag, indice, total) => `
        ${renderizarControleCorConfiguravel('tags', tag, 'tag', renderizarTags)}
        ${renderizarAcoesOrdemConfiguravel('tags', indice, total, renderizarAposAlterarTags)}
    `,
    estaEmUso: tag => app.receitas.some(receita => obterTagsReceita(receita).includes(tag)) ||
        app.alimentos.some(alimento => obterTagsReceita(alimento).includes(tag)) ||
        app.refeicoes.some(refeicao => obterTagsReceita(refeicao).includes(tag)),
    mensagemUsado: tag => `Remover "${tag}"? Ela tambem sera removida das receitas, alimentos e refeicoes.`,
    mensagemRemover: tag => `Remover "${tag}"?`,
    aoEditar: (tagAtual, tagLimpa) => {
        app.receitas.forEach(receita => {
            if (!Array.isArray(receita.tags)) return;
            receita.tags = receita.tags.map(tag => tag === tagAtual ? tagLimpa : tag);
            receita.dataAtualizacao = new Date().toISOString();
        });
        app.alimentos.forEach(alimento => {
            if (!Array.isArray(alimento.tags)) return;
            alimento.tags = alimento.tags.map(tag => tag === tagAtual ? tagLimpa : tag);
            alimento.dataAtualizacao = new Date().toISOString();
        });
        app.refeicoes.forEach(refeicao => {
            if (!Array.isArray(refeicao.tags)) return;
            refeicao.tags = refeicao.tags.map(tag => tag === tagAtual ? tagLimpa : tag);
            refeicao.dataAtualizacao = new Date().toISOString();
        });
    },
    aoRemover: tag => {
        app.receitas.forEach(receita => {
            if (Array.isArray(receita.tags)) {
                receita.tags = receita.tags.filter(item => item !== tag);
                receita.dataAtualizacao = new Date().toISOString();
            }
        });
        app.alimentos.forEach(alimento => {
            if (Array.isArray(alimento.tags)) {
                alimento.tags = alimento.tags.filter(item => item !== tag);
                alimento.dataAtualizacao = new Date().toISOString();
            }
        });
        app.refeicoes.forEach(refeicao => {
            if (Array.isArray(refeicao.tags)) {
                refeicao.tags = refeicao.tags.filter(item => item !== tag);
                refeicao.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aposAdicionar: () => {
        atualizarSelectTags();
        atualizarSelectTagsAlimento();
        atualizarSelectTagsRefeicao();
    },
    aposEditar: renderizarAposAlterarTags,
    aposRemover: renderizarAposAlterarTags,
});

function adicionarTag() {
    gerenciadorTags.adicionar();
}

function editarTag(tagAtual) {
    gerenciadorTags.editar(tagAtual);
}

function removerTag(tag) {
    gerenciadorTags.remover(tag);
}

function renderizarTags() {
    gerenciadorTags.render();
}

function renderizarAposAlterarTags() {
    atualizarSelectTags();
    atualizarSelectTagsAlimento();
    atualizarSelectTagsRefeicao();
    renderizarTags();
    renderizarReceitas();
    renderizarAlimentos();
    renderizarRefeicoes();
    renderizarReceitasModalSelecao();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
    if (typeof renderizarLivro === 'function') renderizarLivro();
}

/* ==================== CATEGORIAS ====================
   Gerenciar categorias de receitas */

function normalizarCategorias() {
    app.categorias = normalizarListaTextoConfiguravel(
        app.categorias,
        app.receitas.map(receita => receita.categoria)
    );
}

function atualizarSelectCategorias(categoriaAtual = '') {
    const select = document.getElementById('categoria-receita');
    if (!select) return;

    normalizarCategorias();
    select.innerHTML = '<option value="">Sem categoria</option>';

    if (categoriaAtual && !app.categorias.includes(categoriaAtual)) {
        app.categorias.push(categoriaAtual);
        normalizarCategorias();
    }

    app.categorias.forEach(categoria => {
        const option = document.createElement('option');
        option.value = categoria;
        option.textContent = categoria;
        select.appendChild(option);
    });
}

function abrirCategorias() {
    abrirModal('modal-categorias');
    renderizarCategorias();
}

const gerenciadorCategorias = window.GerenciadorListas.criar({
    colecao: 'categorias',
    inputId: 'nova-categoria',
    containerId: 'lista-categorias',
    permiteEdicao: true,
    colecaoCor: 'categorias',
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: normalizarCategorias,
    mensagens: {
        vazio: 'Digite uma categoria!',
        duplicado: 'Esta categoria já existe!',
        vazioLista: 'Nenhuma categoria cadastrada.',
        promptEdicao: 'Novo nome da categoria:',
    },
    renderNome: categoria => `${renderizarBadgeCategoria(categoria, 'receita')} ${escaparHtml(categoria)}`,
    renderControles: (categoria, indice, total) => `
        ${renderizarControleCorConfiguravel('categorias', categoria, 'receita', renderizarCategorias)}
        ${renderizarAcoesOrdemConfiguravel('categorias', indice, total, renderizarAposAlterarCategorias)}
    `,
    estaEmUso: categoria => app.receitas.some(receita => receita.categoria === categoria),
    mensagemUsado: categoria => `Remover "${categoria}"? As receitas desta categoria ficarão sem categoria.`,
    aoEditar: (categoriaAtual, categoriaLimpa) => {
        app.receitas.forEach(receita => {
            if (receita.categoria === categoriaAtual) {
                receita.categoria = categoriaLimpa;
                receita.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aoRemover: categoria => {
        app.receitas.forEach(receita => {
            if (receita.categoria === categoria) {
                receita.categoria = '';
                receita.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aposAdicionar: () => {
        atualizarSelectCategorias();
        atualizarFiltroCategoria();
    },
    aposEditar: renderizarAposAlterarCategorias,
    aposRemover: renderizarAposAlterarCategorias,
});

function adicionarCategoria() {
    gerenciadorCategorias.adicionar();
}

function editarCategoria(categoriaAtual) {
    gerenciadorCategorias.editar(categoriaAtual);
}

function removerCategoria(categoria) {
    gerenciadorCategorias.remover(categoria);
}

function renderizarCategorias() {
    gerenciadorCategorias.render();
}

function renderizarAposAlterarCategorias() {
    atualizarSelectCategorias();
    atualizarFiltroCategoria();
    renderizarCategorias();
    renderizarReceitas();
    renderizarReceitasModalSelecao();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
}

/* ==================== CATEGORIAS DE REFEICOES ====================
   Gerenciar categorias exclusivas das refeicoes compostas */

function normalizarCategoriasRefeicoes() {
    app.categoriasRefeicoes = normalizarListaTextoConfiguravel(
        app.categoriasRefeicoes,
        app.refeicoes.map(refeicao => refeicao.categoria)
    );
}

function abrirCategoriasRefeicoes() {
    abrirModal('modal-categorias-refeicoes');
    renderizarCategoriasRefeicoes();
}

const gerenciadorCategoriasRefeicoes = window.GerenciadorListas.criar({
    colecao: 'categoriasRefeicoes',
    inputId: 'nova-categoria-refeicao',
    containerId: 'lista-categorias-refeicoes',
    permiteEdicao: true,
    colecaoCor: 'categoriasRefeicoes',
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: normalizarCategoriasRefeicoes,
    mensagens: {
        vazio: 'Digite uma categoria!',
        duplicado: 'Esta categoria já existe!',
        vazioLista: 'Nenhuma categoria cadastrada.',
        promptEdicao: 'Novo nome da categoria:',
    },
    renderNome: categoria => `${renderizarBadgeCategoria(categoria, 'refeicao')} ${escaparHtml(categoria)}`,
    renderControles: (categoria, indice, total) => `
        ${renderizarControleCorConfiguravel('categoriasRefeicoes', categoria, 'refeicao', renderizarCategoriasRefeicoes)}
        ${renderizarAcoesOrdemConfiguravel('categoriasRefeicoes', indice, total, renderizarAposAlterarCategoriasRefeicoes)}
    `,
    estaEmUso: categoria => app.refeicoes.some(refeicao => refeicao.categoria === categoria),
    mensagemUsado: categoria => `Remover "${categoria}"? As refeicoes desta categoria ficarão sem categoria.`,
    aoEditar: (categoriaAtual, categoriaLimpa) => {
        app.refeicoes.forEach(refeicao => {
            if (refeicao.categoria === categoriaAtual) {
                refeicao.categoria = categoriaLimpa;
                refeicao.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aoRemover: categoria => {
        app.refeicoes.forEach(refeicao => {
            if (refeicao.categoria === categoria) {
                refeicao.categoria = '';
                refeicao.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aposAdicionar: () => {
        atualizarSelectCategoriasRefeicao();
        atualizarFiltroCategoriaRefeicao();
    },
    aposEditar: renderizarAposAlterarCategoriasRefeicoes,
    aposRemover: renderizarAposAlterarCategoriasRefeicoes,
});

function adicionarCategoriaRefeicao() {
    gerenciadorCategoriasRefeicoes.adicionar();
}

function editarCategoriaRefeicao(categoriaAtual) {
    gerenciadorCategoriasRefeicoes.editar(categoriaAtual);
}

function removerCategoriaRefeicao(categoria) {
    gerenciadorCategoriasRefeicoes.remover(categoria);
}

function renderizarCategoriasRefeicoes() {
    gerenciadorCategoriasRefeicoes.render();
}

function renderizarAposAlterarCategoriasRefeicoes() {
    atualizarSelectCategoriasRefeicao();
    atualizarFiltroCategoriaRefeicao();
    renderizarCategoriasRefeicoes();
    renderizarRefeicoes();
    renderizarReceitasModalSelecao();
    renderizarSemanal();
    renderizarMensal();
    renderizarDiaria();
    renderizarCalendario();
}

/* ==================== TIPOS DE REFEICAO ====================
   Gerenciar tipos customizados */

function abrirTiposRefeicao() {
    abrirModal('modal-tipos-refeicao');
    renderizarTiposRefeicao();
}

const gerenciadorTiposRefeicao = window.GerenciadorListas.criar({
    colecao: 'tiposRefeicao',
    inputId: 'novo-tipo-refeicao',
    containerId: 'lista-tipos-refeicao',
    permiteEdicao: true,
    colecaoCor: 'tiposRefeicao',
    duplicadoCaseSensitive: true,
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: () => {
        app.tiposRefeicao = normalizarListaTextoConfiguravel(app.tiposRefeicao);
    },
    mensagens: {
        vazio: 'Digite um tipo de refeicao!',
        duplicado: 'Este tipo já existe!',
        vazioLista: 'Nenhum tipo cadastrado.',
        promptEdicao: 'Novo nome do tipo de refeição:',
    },
    renderNome: tipo => {
        const cor = gerarCorTipo(tipo, 'tiposRefeicao');
        const texto = corTextoParaFundo(cor);
        return `<span class="badge-tipo badge-tipo-colorido" style="--tipo-cor:${cor};--tipo-texto:${texto};">${escaparHtml(tipo)}</span> ${escaparHtml(tipo)}`;
    },
    renderControles: (tipo, indice, total) => `
        ${renderizarControleCorConfiguravel('tiposRefeicao', tipo, 'receita', renderizarTiposRefeicao)}
        ${renderizarAcoesOrdemConfiguravel('tiposRefeicao', indice, total, renderizarAposAlterarTiposRefeicao)}
    `,
    estaEmUso: tipo =>
        app.receitas.some(receita => obterTiposReceita(receita).includes(tipo)) ||
        app.refeicoes.some(refeicao => obterTiposReceita(refeicao).includes(tipo)) ||
        app.planejamentos.some(plano => plano.tipo !== 'mensal' && plano.refeicao === tipo),
    mensagemUsado: tipo => `Remover "${tipo}"? As receitas e refeições perderão este tipo e os itens planejados nele também serão removidos.`,
    mensagemRemover: tipo => `Remover "${tipo}"?`,
    aoEditar: (tipoAtual, tipoNovo) => {
        const agora = new Date().toISOString();

        const renomearNosItens = item => {
            let alterou = false;
            if (Array.isArray(item.tipos) && item.tipos.includes(tipoAtual)) {
                item.tipos = item.tipos.map(tipo => tipo === tipoAtual ? tipoNovo : tipo);
                alterou = true;
            }
            if (item.tipo === tipoAtual) {
                item.tipo = tipoNovo;
                alterou = true;
            }
            if (alterou) item.dataAtualizacao = agora;
        };

        app.receitas.forEach(renomearNosItens);
        app.refeicoes.forEach(renomearNosItens);

        app.planejamentos.forEach(plano => {
            if (plano.tipo !== 'mensal' && plano.refeicao === tipoAtual) {
                plano.refeicao = tipoNovo;
                plano.dataAtualizacao = agora;
            }
        });
    },
    aoRemover: tipo => {
        const agora = new Date().toISOString();

        const removerDosItens = item => {
            let alterou = false;
            if (Array.isArray(item.tipos) && item.tipos.includes(tipo)) {
                item.tipos = item.tipos.filter(outroTipo => outroTipo !== tipo);
                alterou = true;
            }
            if (item.tipo === tipo) {
                item.tipo = Array.isArray(item.tipos) && item.tipos.length ? item.tipos[0] : '';
                alterou = true;
            }
            if (alterou) item.dataAtualizacao = agora;
        };

        app.receitas.forEach(removerDosItens);
        app.refeicoes.forEach(removerDosItens);

        const planosRemovidos = app.planejamentos.filter(plano =>
            plano.tipo !== 'mensal' &&
            !planejamentoEhNotaDia(plano) &&
            !planejamentoEhNotaSemana(plano) &&
            plano.refeicao === tipo
        );
        planosRemovidos.forEach(plano => registrarExclusao('planejamentos', chavePlanejamento(plano)));
        if (planosRemovidos.length) {
            app.planejamentos = app.planejamentos.filter(plano => !planosRemovidos.includes(plano));
        }
    },
    aposAdicionar: () => {
        atualizarSelectTipos();
        atualizarSelectTiposRefeicaoComposta();
    },
    aposEditar: renderizarAposAlterarTiposRefeicao,
    aposRemover: renderizarAposAlterarTiposRefeicao,
});

function adicionarTipoRefeicao() {
    gerenciadorTiposRefeicao.adicionar();
}

function editarTipoRefeicao(tipoAtual) {
    gerenciadorTiposRefeicao.editar(tipoAtual);
}

function removerTipoRefeicao(tipo) {
    gerenciadorTiposRefeicao.remover(tipo);
}

function renderizarTiposRefeicao() {
    gerenciadorTiposRefeicao.render();
}

function renderizarAposAlterarTiposRefeicao() {
    atualizarSelectTipos();
    atualizarSelectTiposRefeicaoComposta();
    renderizarTiposRefeicao();
    renderizarSemanal();
    renderizarDiaria();
    renderizarCalendario();
    renderizarReceitas();
    renderizarRefeicoes();
    renderizarReceitasModalSelecao();
    renderizarContagemAlimentos();
}

function atualizarSelectTipos(tiposSelecionados = []) {
    const container = document.getElementById('tipo-refeicao');
    if (!container) return;

    container.innerHTML = '';

    app.tiposRefeicao.forEach(tipo => {
        const label = document.createElement('label');
        label.className = 'opcao-checkbox';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'tipos-receita';
        checkbox.value = tipo;
        checkbox.checked = tiposSelecionados.includes(tipo);

        const span = document.createElement('span');
        span.textContent = tipo;

        label.appendChild(checkbox);
        label.appendChild(span);
        container.appendChild(label);
    });
}

/* ==================== TIPOS DE USO ====================
   Gerenciar linhas exclusivas da visao mensal */

function normalizarTiposUso() {
    app.tiposUso = normalizarListaTextoConfiguravel(
        app.tiposUso,
        app.planejamentos
            .filter(plano => plano.tipo === 'mensal')
            .map(plano => plano.refeicao)
    );
}

function abrirTiposUso() {
    abrirModal('modal-tipos-uso');
    renderizarTiposUso();
}

const gerenciadorTiposUso = window.GerenciadorListas.criar({
    colecao: 'tiposUso',
    inputId: 'novo-tipo-uso',
    containerId: 'lista-tipos-uso',
    permiteEdicao: true,
    colecaoCor: 'tiposUso',
    marcarConfiguracoes: marcarConfiguracoesAlteradas,
    normalizar: normalizarTiposUso,
    mensagens: {
        vazio: 'Digite um tipo de uso!',
        duplicado: 'Este tipo já existe!',
        vazioLista: 'Nenhum tipo de uso cadastrado.',
        promptEdicao: 'Novo nome do tipo de uso:',
    },
    renderNome: tipo => {
        const cor = gerarCorTipo(tipo, 'tiposUso');
        const texto = corTextoParaFundo(cor);
        return `<span class="badge-tipo badge-tipo-colorido" style="--tipo-cor:${cor};--tipo-texto:${texto};">${escaparHtml(tipo)}</span> ${escaparHtml(tipo)}`;
    },
    renderControles: (tipo, indice, total) => `
        ${renderizarControleCorConfiguravel('tiposUso', tipo, 'receita', renderizarTiposUso)}
        ${renderizarAcoesOrdemConfiguravel('tiposUso', indice, total, renderizarAposAlterarTiposUso)}
    `,
    estaEmUso: tipo => app.planejamentos.some(plano => plano.tipo === 'mensal' && plano.refeicao === tipo),
    mensagemUsado: tipo => `Remover "${tipo}"? Os itens mensais deste tipo tambem serao removidos.`,
    aoEditar: (tipoAtual, tipoLimpo) => {
        app.planejamentos.forEach(plano => {
            if (plano.tipo === 'mensal' && plano.refeicao === tipoAtual) {
                plano.refeicao = tipoLimpo;
                plano.dataAtualizacao = new Date().toISOString();
            }
        });
    },
    aoRemover: tipo => {
        app.planejamentos
            .filter(plano => plano.tipo === 'mensal' && plano.refeicao === tipo)
            .forEach(plano => registrarExclusao('planejamentos', chavePlanejamento(plano)));
        app.planejamentos = app.planejamentos.filter(plano => !(plano.tipo === 'mensal' && plano.refeicao === tipo));
    },
    aposAdicionar: renderizarMensal,
    aposEditar: renderizarMensal,
    aposRemover: () => {
        renderizarMensal();
        renderizarContagemAlimentos();
    },
});

function adicionarTipoUso() {
    gerenciadorTiposUso.adicionar();
}

function editarTipoUso(tipoAtual) {
    gerenciadorTiposUso.editar(tipoAtual);
}

function removerTipoUso(tipo) {
    gerenciadorTiposUso.remover(tipo);
}

function renderizarTiposUso() {
    gerenciadorTiposUso.render();
}

function renderizarAposAlterarTiposUso() {
    renderizarTiposUso();
    renderizarMensal();
    renderizarDiaria();
    renderizarContagemAlimentos();
}

/* ==================== MODAIS ====================
   Abrir e fechar popups */

/* ==================== REGISTROS ====================
   Histórico independente do planejamento */

function gerarIdRegistro() {
    return `registro_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function obterRegistros() {
    return (Array.isArray(app.historico) ? app.historico : []).filter(registro =>
        registro && registro.data && registro.tipo && registro.nome
    );
}

function obterRegistrosDoAno(ano) {
    const prefixo = `${ano}-`;
    return obterRegistros().filter(registro => String(registro.data).startsWith(prefixo));
}

function obterRegistrosDoMes(ano, mes) {
    const prefixo = `${ano}-${String(mes + 1).padStart(2, '0')}`;
    return obterRegistros().filter(registro => String(registro.data).startsWith(prefixo));
}

function formatarDataRegistro(dataStr, opcoes = {}) {
    if (!dataStr) return '';
    return criarDataLocal(dataStr).toLocaleDateString('pt-BR', opcoes);
}

function rotuloTipoRegistro(tipo) {
    return tipo === 'refeicao' ? 'Refeição' : tipo === 'receita' ? 'Receita' : 'Especial';
}

function classeTipoRegistro(tipo) {
    return tipo === 'refeicao' ? 'registro-tipo-refeicao' : tipo === 'receita' ? 'registro-tipo-receita' : 'registro-tipo-especial';
}

function atualizarSelectsRegistro() {
    const refeicao = document.getElementById('registro-refeicao');
    const receita = document.getElementById('registro-receita');
    const refeicaoSelecionada = refeicao?.value || '';
    const receitaSelecionada = receita?.value || '';
    if (refeicao) {
        refeicao.innerHTML = app.refeicoes.length
            ? app.refeicoes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(item => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.nome)}</option>`).join('')
            : '<option value="">Nenhuma refeição cadastrada</option>';
        if (refeicaoSelecionada) refeicao.value = refeicaoSelecionada;
    }
    if (receita) {
        receita.innerHTML = app.receitas.length
            ? app.receitas.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(item => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.nome)}</option>`).join('')
            : '<option value="">Nenhuma receita cadastrada</option>';
        if (receitaSelecionada) receita.value = receitaSelecionada;
    }
}

function atualizarCamposRegistro() {
    const tipo = document.getElementById('registro-tipo')?.value || 'refeicao';
    document.getElementById('campo-registro-refeicao')?.style.setProperty('display', tipo === 'refeicao' ? '' : 'none');
    document.getElementById('campo-registro-receita')?.style.setProperty('display', tipo === 'receita' ? '' : 'none');
    document.getElementById('campo-registro-especial')?.style.setProperty('display', tipo === 'especial' ? '' : 'none');
}

function abrirModalRegistro(id = '') {
    const form = document.getElementById('form-registro');
    if (!form) return;
    atualizarSelectsRegistro();
    form.reset();
    document.getElementById('registro-id').value = id;
    document.getElementById('registro-data').value = id
        ? (app.historico.find(item => item.id === id)?.data || formatarDataChave(new Date()))
        : formatarDataChave(new Date());
    const registro = id ? app.historico.find(item => item.id === id) : null;
    if (registro) {
        document.getElementById('registro-tipo').value = registro.tipo;
        if (registro.tipo === 'refeicao') document.getElementById('registro-refeicao').value = registro.itemId || '';
        if (registro.tipo === 'receita') document.getElementById('registro-receita').value = registro.itemId || '';
        document.getElementById('registro-especial').value = registro.tipo === 'especial' ? registro.nome : '';
        document.getElementById('registro-observacao').value = registro.observacao || '';
    }
    document.getElementById('titulo-modal-registro').textContent = id ? 'Editar registro' : 'Adicionar registro';
    atualizarCamposRegistro();
    abrirModal('modal-registro');
}

function abrirModalRegistroComData(data) {
    if (!data) return;
    abrirModalRegistro();
    const campoData = document.getElementById('registro-data');
    if (campoData) campoData.value = data;
}

function obterNomeItemRegistro(tipo, itemId) {
    const colecao = tipo === 'receita' ? app.receitas : app.refeicoes;
    const item = (Array.isArray(colecao) ? colecao : [])
        .find(candidato => String(candidato?.id) === String(itemId));
    if (item?.nome) return String(item.nome).trim();

    // O cadastro pode ter mudado com o modal aberto (sincronizacao na nuvem).
    // Nesse caso o texto da opcao selecionada ainda representa o que o usuario viu.
    const select = document.getElementById(tipo === 'receita' ? 'registro-receita' : 'registro-refeicao');
    const opcao = select?.selectedOptions?.[0];
    return select?.value ? String(opcao?.textContent || '').trim() : '';
}

function salvarRegistro(evento) {
    // Tambem chamada pelo clique do botao: impedir o envio nativo do formulario
    // garante que o salvamento nao dependa do evento "submit" do navegador.
    if (evento && typeof evento.preventDefault === 'function') evento.preventDefault();

    try {
        const tipo = document.getElementById('registro-tipo').value;
        const data = document.getElementById('registro-data').value;
        if (!Array.isArray(app.historico)) app.historico = [];
        let itemId = '';
        let nome = '';
        if (tipo === 'refeicao') {
            itemId = document.getElementById('registro-refeicao').value;
            nome = obterNomeItemRegistro('refeicao', itemId);
        } else if (tipo === 'receita') {
            itemId = document.getElementById('registro-receita').value;
            nome = obterNomeItemRegistro('receita', itemId);
        } else {
            nome = document.getElementById('registro-especial').value.trim();
        }
        if (!data || !nome) {
            alert(tipo === 'especial' ? 'Descreva o que aconteceu.' : 'Selecione um item para registrar.');
            return;
        }
        const id = document.getElementById('registro-id').value || gerarIdRegistro();
        const indice = app.historico.findIndex(item => item.id === id);
        const registroExistente = indice >= 0 ? app.historico[indice] : null;
        const agora = new Date().toISOString();
        const registro = {
            id,
            data,
            tipo,
            itemId,
            nome,
            observacao: document.getElementById('registro-observacao').value.trim(),
            criadoEm: registroExistente?.criadoEm || agora,
            atualizadoEm: agora,
        };
        if (indice >= 0) app.historico[indice] = { ...app.historico[indice], ...registro };
        else app.historico.push(registro);
        removerExclusao('historico', chaveHistorico(registro));
        salvarDados();
        fecharModal('modal-registro');
        app.registrosAno = criarDataLocal(data).getFullYear();
        app.registrosMes = criarDataLocal(data).getMonth();
        if (app.registroItemAtual) {
            app.registroItemAtual = { tipo, itemId, nome };
        }
        renderizarRegistros();
        mostrarAvisoTemporario(registroExistente ? 'Registro atualizado.' : 'Registro salvo.');
    } catch (error) {
        // Falhas silenciosas deixavam o modal aberto sem nenhum aviso ao usuario.
        console.error('Erro ao salvar registro:', error);
        alert(`Não foi possível salvar o registro. ${error?.message || error}`);
    }
}

function alternarModoRegistros(modo) {
    app.registrosModo = modo;
    app.registroItemAtual = null;
    renderizarRegistros();
}

function mudarPeriodoRegistros(direcao) {
    if (app.registrosModo === 'calendario') {
        const data = new Date(app.registrosAno, app.registrosMes + direcao, 1);
        app.registrosAno = data.getFullYear();
        app.registrosMes = data.getMonth();
    } else {
        app.registrosAno += direcao;
    }
    renderizarRegistros();
}

function irParaPeriodoRegistros() {
    const hoje = new Date();
    app.registrosAno = hoje.getFullYear();
    app.registrosMes = hoje.getMonth();
    renderizarRegistros();
}

function abrirDetalhesRegistroItem(tipo, itemId, nome) {
    app.registroItemAtual = { tipo, itemId, nome };
    renderizarRegistros();
}

function fecharDetalhesRegistroItem() {
    app.registroItemAtual = null;
    renderizarRegistros();
}

function editarRegistro(id) {
    abrirModalRegistro(id);
}

function excluirRegistro(id) {
    const registro = app.historico.find(item => item.id === id);
    if (!registro || !confirm(`Excluir o registro "${registro.nome}"?`)) return;
    registrarExclusao('historico', chaveHistorico(registro));
    app.historico = app.historico.filter(item => item.id !== id);
    salvarDadosComAviso('Não foi possível salvar a exclusão.');
    if (app.registroItemAtual) {
        const atual = app.registroItemAtual;
        const restantes = obterRegistros().filter(item =>
            item.tipo === atual.tipo &&
            (atual.tipo === 'especial' ? item.nome === atual.nome : item.itemId === atual.itemId)
        );
        if (!restantes.length) app.registroItemAtual = null;
    }
    renderizarRegistros();
    mostrarAvisoTemporario('Registro excluído.');
}

function renderizarRegistros() {
    const container = document.getElementById('registros-conteudo');
    if (!container) return;
    fecharMenuAcoesRegistro(false);
    atualizarSelectsRegistro();
    document.querySelectorAll('[data-modo-registros]').forEach(botao => botao.classList.toggle('ativo', botao.dataset.modoRegistros === app.registrosModo));
    const titulo = document.getElementById('titulo-periodo-registros');
    if (titulo) titulo.textContent = app.registroItemAtual
        ? app.registroItemAtual.nome
        : app.registrosModo === 'calendario'
            ? new Date(app.registrosAno, app.registrosMes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
            : String(app.registrosAno);
    const resumo = document.getElementById('registros-resumo');
    if (resumo) {
        let textoResumo = '';
        if (!app.registroItemAtual) {
            const total = app.registrosModo === 'calendario'
                ? obterRegistrosDoMes(app.registrosAno, app.registrosMes).length
                : obterRegistrosDoAno(app.registrosAno).length;
            const periodo = titulo?.textContent || '';
            textoResumo = `${total} ${total === 1 ? 'registro' : 'registros'}${periodo ? ` em ${periodo}` : ''}`;
        }
        resumo.textContent = textoResumo;
        resumo.hidden = !textoResumo;
    }
    if (app.registroItemAtual) {
        renderizarDetalhesRegistroItem(container);
    } else if (app.registrosModo === 'calendario') {
        renderizarCalendarioRegistros(container);
    } else {
        renderizarTabelaRegistros(container);
    }
}

function criarAcoesRegistro(registro) {
    return `<div class="acoes-registro"><button type="button" onclick="editarRegistro('${escaparAtributoJs(registro.id)}')">Editar</button><button type="button" onclick="excluirRegistro('${escaparAtributoJs(registro.id)}')">Excluir</button></div>`;
}

function renderizarTabelaRegistros(container) {
    const ano = app.registrosAno;
    const registros = obterRegistrosDoAno(ano).sort((a, b) => b.data.localeCompare(a.data) || String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
    if (!registros.length) {
        container.innerHTML = `<div class="sem-resultados registros-vazio">Nenhum registro em ${escaparHtml(String(ano))}. Adicione um acontecimento ou navegue para outro ano.</div>`;
        return;
    }
    container.innerHTML = `<div class="registros-tabela-wrapper"><table class="registros-tabela" aria-label="Registros de ${escaparHtml(String(ano))}"><thead><tr><th scope="col">Item</th><th scope="col">Tipo</th><th scope="col">Data</th><th scope="col">Ações</th></tr></thead><tbody>${registros.map(registro => `<tr><td><button type="button" class="registro-item-link" onclick="abrirDetalhesRegistroItem('${escaparAtributoJs(registro.tipo)}','${escaparAtributoJs(registro.itemId || '')}','${escaparAtributoJs(registro.nome)}')">${escaparHtml(registro.nome)}</button>${registro.observacao ? `<small>${escaparHtml(registro.observacao)}</small>` : ''}</td><td><span class="badge-tipo-registro ${classeTipoRegistro(registro.tipo)}">${rotuloTipoRegistro(registro.tipo)}</span></td><td>${formatarDataRegistro(registro.data)}</td><td>${criarAcoesRegistro(registro)}</td></tr>`).join('')}</tbody></table></div>`;
}

const LIMITE_EVENTOS_CALENDARIO = 3;
let menuAcoesRegistroAberto = null;

function renderizarEventoCalendario(item, oculto = false) {
    const nome = escaparHtml(item.nome);
    return `<div class="evento-registro-calendario ${classeTipoRegistro(item.tipo)}${oculto ? ' evento-oculto' : ''}">
        <button type="button" class="evento-registro-conteudo" title="${nome} - ${rotuloTipoRegistro(item.tipo)}" onclick="abrirDetalhesRegistroItem('${escaparAtributoJs(item.tipo)}','${escaparAtributoJs(item.itemId || '')}','${escaparAtributoJs(item.nome)}')">
            <strong>${nome}</strong>
            <small>${rotuloTipoRegistro(item.tipo)}</small>
        </button>
        <button type="button" class="evento-registro-menu-btn" onclick="abrirMenuAcoesRegistro(this, '${escaparAtributoJs(item.id || '')}')" aria-haspopup="menu" aria-controls="menu-acoes-registro" aria-expanded="false" aria-label="Ações de ${nome}" title="Ações">&#8943;</button>
    </div>`;
}

function alternarEventosDiaCalendario(botao) {
    const celula = botao.closest('.registro-dia-calendario');
    if (!celula) return;
    const expandido = celula.classList.toggle('expandido');
    const total = Number(botao.dataset.total) || 0;
    botao.textContent = expandido ? 'Mostrar menos' : `+${total} mais`;
    botao.setAttribute('aria-expanded', String(expandido));
}

function abrirMenuAcoesRegistro(gatilho, id) {
    const menu = document.getElementById('menu-acoes-registro');
    const registro = app.historico.find(item => item.id === id);
    if (!menu || !registro) return;

    if (menuAcoesRegistroAberto?.gatilho === gatilho) {
        fecharMenuAcoesRegistro();
        return;
    }

    fecharMenuAcoesRegistro(false);
    menu.innerHTML = `<button type="button" role="menuitem" onclick="fecharMenuAcoesRegistro(true); editarRegistro('${escaparAtributoJs(id)}')">Editar</button><button type="button" role="menuitem" class="menu-acao-excluir" onclick="fecharMenuAcoesRegistro(true); excluirRegistro('${escaparAtributoJs(id)}')">Excluir</button>`;
    menu.hidden = false;
    menu.style.visibility = 'hidden';
    menu.style.top = '0px';
    menu.style.left = '0px';

    const rect = gatilho.getBoundingClientRect();
    const margem = 8;
    const largura = menu.offsetWidth;
    const altura = menu.offsetHeight;
    let esquerda = rect.right - largura;
    let topo = rect.bottom + 4;
    if (esquerda < margem) esquerda = margem;
    if (esquerda + largura > window.innerWidth - margem) esquerda = window.innerWidth - largura - margem;
    if (topo + altura > window.innerHeight - margem) topo = rect.top - altura - 4;
    menu.style.left = `${Math.max(margem, esquerda)}px`;
    menu.style.top = `${Math.max(margem, topo)}px`;
    menu.style.visibility = '';

    menuAcoesRegistroAberto = { id, gatilho };
    gatilho.setAttribute('aria-expanded', 'true');
    menu.querySelector('button')?.focus({ preventScroll: true });
}

function fecharMenuAcoesRegistro(restaurarFoco = true) {
    const menu = document.getElementById('menu-acoes-registro');
    if (!menu) return;
    const estado = menuAcoesRegistroAberto;
    menu.hidden = true;
    menu.innerHTML = '';
    if (estado?.gatilho) estado.gatilho.setAttribute('aria-expanded', 'false');
    menuAcoesRegistroAberto = null;
    if (!restaurarFoco && menu.contains(document.activeElement)) document.activeElement.blur();
    if (restaurarFoco && estado?.gatilho && document.contains(estado.gatilho) && estado.gatilho.getClientRects().length > 0) {
        estado.gatilho.focus({ preventScroll: true });
    }
}

document.getElementById('menu-acoes-registro')?.addEventListener('keydown', (evento) => {
    const menu = evento.currentTarget;
    const botoes = Array.from(menu.querySelectorAll('button'));
    const indice = botoes.indexOf(document.activeElement);
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
        evento.preventDefault();
        const passo = evento.key === 'ArrowDown' ? 1 : -1;
        botoes[(indice + passo + botoes.length) % botoes.length]?.focus();
        return;
    }
    if (evento.key !== 'Tab') return;
    if (evento.shiftKey && indice <= 0) {
        evento.preventDefault();
        fecharMenuAcoesRegistro();
    } else if (!evento.shiftKey && indice >= botoes.length - 1) {
        evento.preventDefault();
        fecharMenuAcoesRegistro();
    }
});

window.addEventListener('resize', () => fecharMenuAcoesRegistro(false));
document.addEventListener('scroll', () => fecharMenuAcoesRegistro(false), true);

function renderizarCalendarioRegistros(container) {
    const inicio = new Date(app.registrosAno, app.registrosMes, 1);
    const primeiro = new Date(inicio);
    primeiro.setDate(1 - obterIndiceSemanaSegunda(inicio));
    const registros = obterRegistros();
    const hojeStr = formatarDataChave(new Date());
    const nomesDias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
    const legenda = `<div class="registros-legenda" role="group" aria-label="Legenda de tipos de registro">
        <span><i class="legenda-cor registro-tipo-refeicao" aria-hidden="true"></i>Refeição</span>
        <span><i class="legenda-cor registro-tipo-receita" aria-hidden="true"></i>Receita</span>
        <span><i class="legenda-cor registro-tipo-especial" aria-hidden="true"></i>Especial</span>
    </div>`;
    let html = `${legenda}<div class="registros-calendario"><div class="registros-calendario-cabecalho">${nomesDias.map(nome => `<span>${nome}</span>`).join('')}</div><div class="registros-calendario-grade">`;
    for (let indice = 0; indice < 42; indice++) {
        const data = new Date(primeiro);
        data.setDate(primeiro.getDate() + indice);
        const dataStr = formatarDataChave(data);
        const doMes = data.getMonth() === app.registrosMes;
        const ehHoje = dataStr === hojeStr;
        const doDia = registros
            .filter(item => item.data === dataStr)
            .sort((a, b) => String(a.criadoEm || '').localeCompare(String(b.criadoEm || '')));
        const eventos = doDia.map((item, posicao) => renderizarEventoCalendario(item, posicao >= LIMITE_EVENTOS_CALENDARIO)).join('');
        const ocultos = Math.max(0, doDia.length - LIMITE_EVENTOS_CALENDARIO);
        const botaoMais = ocultos
            ? `<button type="button" class="evento-mais" data-total="${ocultos}" aria-expanded="false" onclick="alternarEventosDiaCalendario(this)">+${ocultos} mais</button>`
            : '';
        const rotuloDia = data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const rotuloAcessivel = `${ehHoje ? 'Hoje, ' : ''}${rotuloDia}. Adicionar registro`;
        html += `<div class="registro-dia-calendario ${doMes ? '' : 'fora-mes'} ${ehHoje ? 'dia-hoje' : ''}">
            <button type="button" class="numero-dia" onclick="abrirModalRegistroComData('${dataStr}')" aria-label="${escaparHtml(rotuloAcessivel)}" title="${escaparHtml(rotuloAcessivel)}"${ehHoje ? ' aria-current="date"' : ''}>${data.getDate()}</button>
            ${eventos}${botaoMais}
        </div>`;
    }
    html += '</div></div>';
    container.innerHTML = html;
}

function renderizarDetalhesRegistroItem(container) {
    const atual = app.registroItemAtual;
    const ocorrencias = obterRegistros().filter(item => item.tipo === atual.tipo && (atual.tipo === 'especial' ? item.nome === atual.nome : item.itemId === atual.itemId)).sort((a, b) => b.data.localeCompare(a.data));
    container.innerHTML = `<div class="registro-detalhe-item"><button type="button" class="btn-voltar-registros" onclick="fecharDetalhesRegistroItem()">&lsaquo; Voltar para registros</button><div class="registro-detalhe-cabecalho"><span class="badge-tipo-registro ${classeTipoRegistro(atual.tipo)}">${rotuloTipoRegistro(atual.tipo)}</span><h3>${escaparHtml(atual.nome)}</h3><p>${ocorrencias.length} ocorrência${ocorrencias.length === 1 ? '' : 's'}</p></div><div class="registro-ocorrencias">${ocorrencias.map(item => `<article><div><strong>${formatarDataRegistro(item.data, { day: 'numeric', month: 'long', year: 'numeric' })}</strong><small>${formatarDataRegistro(item.data, { weekday: 'long' })}</small></div><div><span>${rotuloTipoRegistro(item.tipo)} registrado</span>${item.observacao ? `<p>${escaparHtml(item.observacao)}</p>` : ''}</div>${criarAcoesRegistro(item)}</article>`).join('')}</div></div>`;
}

const focoAnteriorModal = new WeakMap();

function obterModalAberto() {
    const modais = Array.from(document.querySelectorAll('.modal'));
    return modais.reverse().find(modal => modal.style.display === 'flex' || modal.style.display === 'block') || null;
}

function obterElementosFocaveisModal(modal) {
    return Array.from(modal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(elemento =>
        elemento.getClientRects().length > 0 &&
        elemento.getAttribute('aria-hidden') !== 'true'
    );
}

function focarPrimeiroElementoModal(modal) {
    const alvo = modal.querySelector('[autofocus]')
        || modal.querySelector('input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])')
        || modal.querySelector('.modal-content button:not([disabled]):not(.btn-fechar)')
        || modal.querySelector('.btn-fechar:not([disabled])')
        || modal.querySelector('.modal-content');
    if (!alvo) return;
    if (!alvo.hasAttribute('tabindex') && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'A'].includes(alvo.tagName)) {
        alvo.setAttribute('tabindex', '-1');
    }
    alvo.focus({ preventScroll: true });
}

function abrirModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    if (modal.style.display !== 'flex') {
        focoAnteriorModal.set(modal, document.activeElement);
    }
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');
    // Reabrir sempre do topo: o modal lembrava a rolagem anterior.
    modal.querySelectorAll('.modal-content, .modal-scroll').forEach(elemento => {
        elemento.scrollTop = 0;
    });
    focarPrimeiroElementoModal(modal);
}

function fecharModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    const focoAnterior = focoAnteriorModal.get(modal);
    if (focoAnterior && document.contains(focoAnterior) && focoAnterior.getClientRects().length > 0) {
        focoAnterior.focus({ preventScroll: true });
    }
}

function mostrarAvisoTemporario(mensagem) {
    let aviso = document.getElementById('aviso-app');
    if (!aviso) {
        aviso = document.createElement('div');
        aviso.id = 'aviso-app';
        aviso.className = 'aviso-app';
        aviso.setAttribute('role', 'status');
        aviso.setAttribute('aria-live', 'polite');
        document.body.appendChild(aviso);
    }

    aviso.textContent = mensagem;
    aviso.classList.add('visivel');
    clearTimeout(mostrarAvisoTemporario.timeoutId);
    mostrarAvisoTemporario.timeoutId = setTimeout(() => aviso.classList.remove('visivel'), 2800);
}

// Fechar modal clicando fora
document.addEventListener('click', (e) => {
    if (!e.target.closest('.celula-refeicao, .item-planejamento-diario, .linha-planejamento-data') ||
        e.target.closest('.acoes-planejamento button, .acoes-planejamento-mini button')) {
        fecharMenusPlanejamento();
    }

    if (e.target.classList.contains('modal')) {
        fecharModal(e.target.id);
    }

    if (menuAcoesRegistroAberto && !e.target.closest('#menu-acoes-registro, .evento-registro-menu-btn')) {
        const alvoInterativo = e.target.closest('button, a, input, select, textarea, [role="button"]');
        fecharMenuAcoesRegistro(!alvoInterativo);
    }
});

document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && menuAcoesRegistroAberto) {
        evento.preventDefault();
        fecharMenuAcoesRegistro();
        return;
    }

    const modal = obterModalAberto();
    if (modal) {
        if (evento.key === 'Escape') {
            if (modal.id !== 'modal-ficha-livro') {
                evento.preventDefault();
                const botaoFechar = modal.querySelector('.btn-fechar');
                if (botaoFechar && !botaoFechar.disabled) botaoFechar.click();
                else fecharModal(modal.id);
            }
            return;
        }
        if (evento.key === 'Tab' && modal.id !== 'modal-ficha-livro') {
            const focaveis = obterElementosFocaveisModal(modal);
            if (!focaveis.length) {
                evento.preventDefault();
                return;
            }
            const primeiro = focaveis[0];
            const ultimo = focaveis[focaveis.length - 1];
            const focoDentroDoModal = modal.contains(document.activeElement);
            if (evento.shiftKey && (!focoDentroDoModal || document.activeElement === primeiro)) {
                evento.preventDefault();
                ultimo.focus();
            } else if (!evento.shiftKey && (!focoDentroDoModal || document.activeElement === ultimo)) {
                evento.preventDefault();
                primeiro.focus();
            }
            return;
        }
        return;
    }
    if (evento.key === 'Escape') fecharMenusPlanejamento();
});

Object.assign(window, {
    abrirCategorias,
    adicionarCategoria,
    editarCategoria,
    removerCategoria,
    renderizarAposAlterarCategorias,
    abrirCategoriasRefeicoes,
    adicionarCategoriaRefeicao,
    editarCategoriaRefeicao,
    removerCategoriaRefeicao,
    renderizarAposAlterarCategoriasRefeicoes,
    abrirTags,
    adicionarTag,
    editarTag,
    removerTag,
    conectarNuvem,
    alternarSidebar,
    selecionarPlanejamentoAtivo,
    alternarMenuPlanejamento,
    fecharMenusPlanejamento,
    abrirCalendarioNavegacao,
    alternarNovoItemPlanejamento,
    criarItemParaPlanejamento,
    alternarOpcoesNovoItemSidebar,
    iniciarNovoItemSidebar,
    ordenarModalSelecao,
    alternarPainelNuvem,
    fecharPainelNuvem,
    entrarNuvem,
    criarContaNuvem,
    sairNuvem,
    sincronizarSupabase,
    baixarDadosSupabase,
    enviarDadosSupabase,
    abrirModalReceita,
    abrirModalRefeicao,
    salvarRefeicao,
    filtrarRefeicoes,
    adicionarLinhaItemRefeicao,
    removerLinhaItemRefeicao,
    atualizarSelectItemRefeicao,
    deletarRefeicao,
    abrirModalAlimento,
    salvarAlimento,
    deletarAlimento,
    filtrarAlimentos,
    adicionarLinhaIngredienteReceita,
    removerLinhaIngredienteReceita,
    selecionarItemParaPlano,
    abrirModalPlanejarSemana,
    mudarDataSemanal,
    mudarDataMensal,
    mudarDataCalendario,
    irParaSemanaAtual,
    irParaMesAtual,
    irParaMesCalendarioAtual,
    irParaDiaAtual,
    salvarNotaPlanejamentoData,
    salvarNotaSemanaCalendario,
    adicionarItemSemanaCalendario,
    abrirModalPlanejarGeralDia,
    alterarModoCalendario,
    adicionarItemDiaCalendario,
    irParaDiaSelecionadoCalendario,
    renderizarContagemAlimentos,
    usarSemanaAtualContagem,
    usarMesAtualContagem,
    limparFiltrosContagem,
    selecionarAgrupamentoContagem,
    alterarOrdenacaoContagem,
    alternarGrupoCategoriaContagem,
    selecionarGrupoContagem,
    alternarPopoverPeriodoContagem,
    aplicarPresetPeriodoContagem,
    selecionarMesPeriodoContagem,
    mudarAnoBasePeriodoContagem,
    recolherTodasCategoriasContagem,
    alternarDetalhesItemContagem,
    removerFiltroContagem,
    alternarFiltrosContagemMobile,
    irParaPainelContagem,
    agendarRenderizacaoContagem,
    selecionarFiltroItemModal,
    limparFiltrosModalSelecao,
    abrirCategoriasAlimentos,
    adicionarCategoriaAlimento,
    editarCategoriaAlimento,
    removerCategoriaAlimento,
    renderizarAposAlterarCategoriasAlimentos,
    abrirTiposRefeicao,
    renderizarAposAlterarTiposRefeicao,
    abrirTiposUso,
    adicionarTipoUso,
    editarTipoUso,
    removerTipoUso,
    renderizarAposAlterarTiposUso,
    moverItemConfiguravel,
    alterarCorConfiguravel,
    abrirModalRegistro,
    abrirModalRegistroComData,
    abrirMenuAcoesRegistro,
    fecharMenuAcoesRegistro,
    alternarEventosDiaCalendario,
    salvarRegistro,
    atualizarCamposRegistro,
    alternarModoRegistros,
    mudarPeriodoRegistros,
    irParaPeriodoRegistros,
    abrirDetalhesRegistroItem,
    fecharDetalhesRegistroItem,
    editarRegistro,
    excluirRegistro,
    renderizarRegistros,
});

/* ==================== INICIAR ====================
   Quando pagina carrega */

let inicializacaoAppPromise = null;

function iniciarAplicativo() {
    if (inicializacaoAppPromise) return inicializacaoAppPromise;

    inicializacaoAppPromise = inicializar().catch(error => {
        console.error('Falha ao inicializar o aplicativo:', error);
        atualizarStatusNuvem('erro', 'Falha ao carregar. Atualize a pagina.');

        // Mantem a navegacao utilizavel e evita uma tela vazia sem explicacao.
        try {
            atualizarControlePlanejamentoAtivo();
            mostrarVisao('diaria');
            mostrarAvisoTemporario('Nao foi possivel carregar todos os dados. Atualize a pagina.');
        } catch (erroInterface) {
            console.error('Falha ao recuperar a interface:', erroInterface);
        }
    });

    return inicializacaoAppPromise;
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', iniciarAplicativo, { once: true });
} else {
    iniciarAplicativo();
}


