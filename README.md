# Sistema de Gestao de Audiencias

Aplicacao web para controle de audiencias de internos, com autenticao JWT, permissao por perfil (Administrador Global e Unidade), agenda operacional e painel administrativo.

## Tecnologias
- Backend: Django + Django REST Framework + SimpleJWT
- Frontend: React + TypeScript + Vite
- Banco: PostgreSQL (dev) e SQLite (local quando configurado)
- Uploads: comprovantes de audiencia (PDF/PNG/JPG)

## Funcionalidades principais
- Login via JWT (`/api/auth/token/`) e sessao com refresh token.
- Perfis de acesso:
  - Administrador Global: gestao completa (unidades, grupos, usuarios, internos, varas/comarcas, tipos de audiencia, criacao/edicao geral).
  - Unidade: visualizacao e operacao restrita a propria unidade.
- Cadastro de audiencias com status, observacoes e historico.
- Balanco de audiencias:
  - Admin: tabela com filtros por coluna e ordenacao por data.
  - Unidade: visualizacao em calendario + agenda do dia.
- Upload e visualizacao de comprovantes.
- Importacao por arquivo:
  - Varas/Comarcas via XLSX.
  - Internos via JSON.
- Cadastro manual de Vara/Comarca no painel admin.

## Estrutura do projeto
- `backend/`: API Django
- `frontend/`: SPA React

## Requisitos
- Python 3.11+
- Node.js 18+
- npm 9+
- PostgreSQL 14+ (opcional em desenvolvimento se usar SQLite)

## Configuracao do backend
1. Entrar na pasta:
   ```bash
   cd backend
   ```
2. Criar e ativar ambiente virtual.
3. Instalar dependencias:
   ```bash
   pip install -r requirements.txt
   ```
4. Criar arquivo `.env` com base em `.env.example`.
5. Rodar migracoes:
   ```bash
   python manage.py migrate
   ```
6. (Opcional) Criar superusuario:
   ```bash
   python manage.py createsuperuser
   ```
7. Subir servidor:
   ```bash
   python manage.py runserver
   ```

API local: `http://localhost:8000`

## Configuracao do frontend
1. Entrar na pasta:
   ```bash
   cd frontend
   ```
2. Instalar dependencias:
   ```bash
   npm install
   ```
3. Criar `.env` com base em `.env.example`.
4. Rodar em desenvolvimento:
   ```bash
   npm run dev
   ```

Frontend local: `http://localhost:5173`

## Endpoints principais
- Auth:
  - `POST /api/auth/token/`
  - `POST /api/auth/token/refresh/`
  - `GET /api/auth/me/`
- Recursos:
  - `/api/unidades/`
  - `/api/grupos/`
  - `/api/usuarios/`
  - `/api/internos/`
  - `/api/varas-comarcas/`
  - `/api/tipos-audiencia/`
  - `/api/audiencias/`
  - `/api/historicos-audiencia/`

## Importacao de dados
- Varas/Comarcas (XLSX): cabecalho `Nome`, `COMARCA`, `ENTRANCIA`, `COMPETENCIA`; somente `Nome` precisa estar preenchido.
- Internos (JSON): layout esperado pelo endpoint `/api/internos/importar-json/`.

## Observacoes
- Arquivos sensiveis (`.env`) nao devem ser versionados.
- Em ambiente de producao, configurar `DEBUG=false`, hosts, SSL e variaveis seguras.

## Deploy Docker (VM 10.0.125.4 na porta 8004 com SQLite)
Este projeto inclui stack Docker para executar backend + frontend sem PostgreSQL, persistindo `db.sqlite3` em volume.

Arquivos usados:
- `docker-compose.sqlite-8004.yml`
- `Dockerfile.backend`
- `Dockerfile.frontend`
- `docker/nginx/default.conf`
- `.env.sqlite-8004.example`

Passo a passo:
1. Copie o exemplo de ambiente:
   ```bash
   cp .env.sqlite-8004.example .env.sqlite-8004
   ```
2. Edite `.env.sqlite-8004` e defina ao menos:
   - `DJANGO_SECRET_KEY`
   - confirme `VITE_API_BASE_URL=http://10.0.125.4:8004`
   - confirme `HOST_PORT=8004`
3. Suba os containers:
   ```bash
   docker compose --env-file .env.sqlite-8004 -f docker-compose.sqlite-8004.yml up -d --build
   ```
4. Verifique status:
   ```bash
   docker compose --env-file .env.sqlite-8004 -f docker-compose.sqlite-8004.yml ps
   ```
5. Logs (se necessario):
   ```bash
   docker compose --env-file .env.sqlite-8004 -f docker-compose.sqlite-8004.yml logs -f
   ```

URL final:
- `http://10.0.125.4:8004`

Comandos uteis:
- Parar:
  ```bash
  docker compose --env-file .env.sqlite-8004 -f docker-compose.sqlite-8004.yml down
  ```
- Reiniciar com rebuild:
  ```bash
  docker compose --env-file .env.sqlite-8004 -f docker-compose.sqlite-8004.yml up -d --build
  ```
