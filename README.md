<div align="center">

# 🛒 SuperOfertas — Frontend

**Plataforma visual para criação de encartes promocionais, gestão de produtos e edição de imagens com IA para supermercados.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=0f172a)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Framer Motion](https://img.shields.io/badge/Framer_Motion-14-0055FF?style=for-the-badge&logo=framer&logoColor=white)

</div>

---

## ✨ Funcionalidades Principais

### 📰 Editor de Encartes (`Post` & `Story`)
- Montagem visual em tempo real de encartes promocionais com grade flexível e prévia fiel à exportação.
- Controle fino por item: tamanho da foto, tamanho do texto, altura do card, ordenação e destaque.
- **Importação de ofertas** em lote e **conversão inteligente** entre formatos (Post ↔ Story).
- Exportação em imagem de alta qualidade pronta para redes sociais e WhatsApp.

### 🎨 Estúdio de Fotos de Produto (com IA)
- **Remoção de fundo com IA** rodando diretamente no navegador via WebAssembly/ONNX (`@imgly/background-removal`), além de remoção instantânea para fundos claros.
- **Recorte interativo de imagem** com 8 alças de ajuste, grade regra dos terços, proporções predefinidas (`Livre`, `1:1`, `4:3`, `3:4`, `16:9`) e **aparo automático de sobras transparentes**.
- Composição em **múltiplas camadas** (arrastar, redimensionar, rotacionar, inverter, duplicar, reordenar, selecionar todas juntas e desfazer com `Ctrl+Z`).
- Suporte a **colar imagens (`Ctrl+V`)** e **arrastar e soltar (Drag & Drop)** direto no canvas.

### 🖼️ Estúdio de Capas & Fundos
- Criação de temas e capas personalizadas para **Post** e **Story**.
- Suporte a camadas de **imagens**, **textos** (com fontes do Google Fonts) e **formas vetoriais**.
- Fundos sólidos, gradientes configuráveis, bordas, remoção de fundo e recorte de imagens integrado.

### 📦 Catálogo, Publicação & Multiempresa
- **Catálogo de Produtos** com busca, paginação, categorias e integração direta com o Estúdio de Fotos.
- **Encartes Salvos & Publicação** com geração de legendas promocionais.
- **Autenticação & Perfil da Empresa** (logo, dados comerciais e troca de senha) + **Painel Administrativo** para gestão de empresas.

---

## 🛠️ Tecnologias Utilizadas

| Camada | Tecnologia |
| :--- | :--- |
| **Framework** | [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) |
| **Build & Dev Server** | [Vite 8](https://vite.dev/) |
| **Estilização** | [Tailwind CSS 4](https://tailwindcss.com/) |
| **Animações** | [Framer Motion](https://www.framer.com/motion/) |
| **Ícones** | [Lucide React](https://lucide.dev/) |
| **IA no Navegador** | [`@imgly/background-removal`](https://www.npmjs.com/package/@imgly/background-removal) |
| **Exportação de Imagem** | [`html-to-image`](https://www.npmjs.com/package/html-to-image) |
| **HTTP Client** | [Axios](https://axios-http.com/) |
| **Linter** | [Oxlint](https://oxc.rs/) |

---

## 📁 Estrutura do Projeto

```text
frontend/
├── public/
│   ├── templates/                  # Templates visuais de destaque
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── admin/
│   │   │   └── AdminPanel.tsx      # Painel administrativo multiempresa
│   │   ├── CompanyProfile.tsx      # Perfil e identidade visual da empresa
│   │   ├── CoverStudioModal.tsx    # Estúdio de capas e fundos
│   │   ├── EditFlyerItemModal.tsx  # Edição rápida de item no encarte
│   │   ├── FlyerCanvas.tsx         # Renderização visual do encarte
│   │   ├── FlyerEditor.tsx         # Editor completo de encartes
│   │   ├── FlyerPublishView.tsx    # Publicação e geração de legendas
│   │   ├── FlyersList.tsx          # Lista de encartes salvos
│   │   ├── ImageCropModal.tsx      # Modal reutilizável de recorte de imagem
│   │   ├── ImportOffersModal.tsx   # Importação de ofertas em lote
│   │   ├── LoginScreen.tsx         # Tela de autenticação
│   │   ├── ProductImageStudio.tsx  # Estúdio de fotos integrado ao catálogo
│   │   ├── ProductImageStudioModal.tsx # Estúdio de fotos no editor de encarte
│   │   ├── ProductsManager.tsx     # Gerenciador do catálogo de produtos
│   │   ├── SmartConvertModal.tsx   # Conversão inteligente Post ↔ Story
│   │   └── ThemesManager.tsx       # Biblioteca de capas e fundos
│   ├── constants/                  # Formas vetoriais e fontes Google Fonts
│   ├── context/                    # AuthContext e ToastContext
│   ├── services/                   # API, remoção de fundo IA e legendas IA
│   ├── types.ts                    # Tipagens TypeScript da aplicação
│   └── App.tsx                     # Navegação principal e controle de sessão
├── package.json
└── vite.config.ts
```

---

## 🚀 Como Executar Localmente

### Pré-requisitos
- [Node.js](https://nodejs.org/) **18+** (recomendado 20+)
- Backend da aplicação rodando em `http://localhost:3333`

### Instalação e Execução

```bash
# 1. Clone o repositório
git clone https://github.com/MateusKrPitta/front-supermercado.git
cd front-supermercado

# 2. Instale as dependências
npm install

# 3. Inicie o servidor de desenvolvimento
npm run dev
```

A aplicação ficará disponível em `http://localhost:5173` (ou na porta indicada pelo Vite).

---

## 📜 Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento com HMR |
| `npm run build` | Executa a checagem de tipos (`tsc -b`) e gera o build de produção |
| `npm run preview` | Pré-visualiza localmente o build gerado em `dist/` |
| `npm run lint` | Executa análise estática com Oxlint |

---

## 🔌 Conexão com a API

Por padrão, o frontend consome a API configurada em [`src/services/api.ts`](src/services/api.ts):

```ts
baseURL: 'http://localhost:3333/api'
```

Certifique-se de que o backend esteja ativo antes de fazer login, carregar produtos ou enviar imagens.

---

<div align="center">
  Feito com 🧡 para agilizar a criação de ofertas de supermercados.
</div>
