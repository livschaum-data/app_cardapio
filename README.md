# 🍽️ Planejador de Cardápio

Aplicativo web para planejar refeições, organizar receitas e acompanhar o que foi
consumido. Funciona **offline por padrão** (localStorage) e permite **sincronização
opcional** entre aparelhos com Supabase.

---

## ⚡ Como rodar

Não há build nem instalação de dependências para usar o app:

```bash
python -m http.server 8000
```

Depois abra `http://localhost:8000`.

Para servir em outra porta, basta trocar `8000`. O app também pode ser instalado
como PWA pelo navegador (manifesto em `manifest.webmanifest`).

---

## ✅ Funcionalidades

### Planejamento
- Visões **diária**, **semanal**, **mensal** e **calendário**
- Planejamentos separados para **Adulto** e **Bebê**
- Itens gerais por dia/semana e notas diárias/semanais
- Navegação por data e atalho para o dia atual

### Cadastros
- Receitas com categoria, tags, tempo de preparo, porções, ingredientes e preparo
- Refeições compostas por receitas e/ou alimentos
- Alimentos com categoria, unidade padrão e tags
- Categorias, tipos de refeição, tipos de uso e tags customizáveis

### Consulta e acompanhamento
- Livro de receitas com busca, filtros por categoria e tag, ordenação por nome ou categoria e ficha de consulta
- Agenda de receitas dentro do livro: marca quais receitas serão feitas em cada mês de um ano, com cartão “Todos os meses”, visão por mês e visão por receita (independente do planejamento de refeições)
- Contagem de itens por período (direta ou com receitas/refeições), em painéis por tipo (alimentos, receitas e refeições), com agrupamento por categoria, filtros por tipo de refeição e tipo de uso, busca, ordenação e resumo de onde cada item apareceu
- Registros independentes do planejamento (refeição, receita ou comida especial)

### Nuvem (opcional)
- Login/criação de conta, recuperação de senha e sincronização
- Mesclagem por item, com carimbos de data e registro de exclusões
- Sem conta configurada, tudo continua funcionando localmente

---

## 🧪 Testes

Os testes cobrem as partes puras: navegação de datas, mesclagem de sincronização,
salvar/carregar do armazenamento local, regras da agenda de receitas e cálculo da
contagem de itens. Requer **Node.js 18+**.

```bash
npm test
```

Os testes ficam em `tests/` e não acessam o navegador nem o Supabase real.

---

## 🛠️ Tecnologia

- HTML5, CSS3 e JavaScript (ES6), sem framework e sem bundler
- `localStorage` para persistência local
- Supabase (opcional) para conta e sincronização, carregado por CDN
- Web App Manifest para instalação como PWA

O SDK do Supabase é carregado com **versão fixa** (`2.45.4`) para evitar que uma
atualização automática do CDN altere o comportamento do app.

---

## 📚 Estrutura de arquivos

```
Aplicativo_cardapio/
├── index.html                 # Estrutura e modais
├── manifest.webmanifest       # Instalação como PWA
├── package.json               # Script de testes
├── css/
│   └── style.css              # Estilos e layout responsivo
├── js/
│   ├── nucleo-cardapio.js     # Datas, normalização, storage e merge (puro)
│   ├── gerenciador-listas.js  # Componente de categorias/tipos/tags
│   ├── app.js                 # Estado, telas e fluxos do app
│   ├── livro.js               # Livro de receitas
│   ├── agenda-receitas.js     # Agenda de receitas por mês/ano dentro do livro
│   └── supabase-config.js     # URL e chave do Supabase
├── assets/icone/              # Ícones e favicon
└── tests/                     # Testes do núcleo
```

Os scripts são carregados na ordem: núcleo → gerenciador de listas → config da
nuvem → app → livro → agenda de receitas. A versão dos assets fica em um único
parâmetro `?v=` no `index.html`; ao publicar uma alteração, atualize esse valor
nos `script`/`link`.

---

## 💾 Dados e armazenamento

As chaves do localStorage seguem o prefixo `cardapio_` (por exemplo,
`cardapio_receitas`, `cardapio_planejamentos`, `cardapio_agenda_receitas` e
`cardapio_tags`). O estado da nuvem fica em `cardapio_sync_meta`, incluindo as
exclusões que precisam ser propagadas para outros aparelhos.

### Receita (exemplo)

```javascript
{
  id: "receita_001",
  nome: "Sopa de Legumes",
  categoria: "Cremes e Sopas",
  tipos: ["Almoço"],
  tags: ["sem glúten"],
  ingredientes: [
    { alimentoId: "alimento_001", nome: "Cenoura", quantidade: "2", unidade: "un" }
  ],
  modoPreparo: "Cozinhar por 30 minutos.",
  tempoPreparo: "30 minutos",
  porcoes: 4,
  dataCriacao: "2026-12-06T10:30:00.000Z"
}
```

### Planejamento (exemplo)

```javascript
{
  id: "plan_001",
  grupo: "adulto",
  itemTipo: "receita",
  itemId: "receita_001",
  data: "2026-12-06",
  semana: 49,
  dia: "domingo",
  refeicao: "Almoço",
  tipo: "calendario"
}
```

### Agenda de receitas (exemplo)

Um registro por receita, ano e mês. `mes: 0` representa “Todos os meses” daquele ano
e substitui os meses específicos da mesma receita/ano.

```javascript
{
  id: "agenda_receita_001_2026_7",
  receitaId: "receita_001",
  ano: 2026,
  mes: 7, // 1 a 12; 0 = todos os meses
  dataCriacao: "2026-12-18T12:00:00.000Z",
  dataAtualizacao: "2026-12-18T12:00:00.000Z"
}
```

---

## ☁️ Configurando a nuvem

Os passos para criar a tabela e obter URL/chave estão em `SUPABASE_SETUP.md`.
Sem essa configuração, o app permanece 100% local e o painel da nuvem informa
que o recurso não está configurado.

---

## 📌 Limitações conhecidas

- O localStorage é por navegador/aparelho; a sincronização só ocorre com conta.
- O app depende da CDN do Supabase apenas quando a nuvem é usada; as demais
  rotinas funcionam offline.
- Os testes automatizados cobrem o núcleo (datas, merge e storage), não a
  interação visual no navegador.

---

## 📄 Guias

- `00_GUIA_COMPLETO.md` — conceitos e visão geral
- `01_GUIA_PRATICO.md` — passo a passo de implementação
- `SUPABASE_SETUP.md` — configuração da nuvem
