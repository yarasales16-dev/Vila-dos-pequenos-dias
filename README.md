# Vila dos Pequenos Dias

Vila pessoal ilustrada, em português do Brasil, com três espaços:

- **Estufa** — jardim de hábitos: cada hábito é uma planta que cresce com as conclusões.
- **Cafeteria** — tarefas, mesa de hoje (até 3 destaques) e temporizador de foco.
- **Recanto do terrário** — terrário de bolso para decorar livremente.

Sem backend, conta, analytics ou serviços externos. **Os dados ficam no IndexedDB deste navegador e não sincronizam entre dispositivos** — use o backup em JSON (Ajustes).

## Comandos

Requer Node 20.19+ (testado com Node 22).

```bash
npm install
npm run dev         # desenvolvimento em http://localhost:5173
npm test            # testes (Vitest)
npm run typecheck   # verificação de tipos
npm run build       # build de produção em dist/
npm run preview     # servir o build
```

Fluxos de navegador (opcional; precisa do Playwright disponível no ambiente, não é dependência do projeto):

```bash
npm run build && npx vite preview --port 4173 --strictPort &
node scripts/e2e/run.cjs   # capturas em e2e-output/
```

## Estrutura

```
src/domain/   regras puras: datas locais, hábitos, tarefas, temporizador, terrário, resumo, backup, exemplos
src/db/       IndexedDB versionado (migrações) e repositório transacional
src/state/    AppProvider: grava no banco antes de atualizar a tela; avisos de erro
src/ui/       vila (SVG), jardim, cafeteria, terrário, ajustes, componentes comuns
src/styles/   CSS por área, com tokens de cor dia/noite
src/test/     testes de domínio e persistência (fake-indexeddb)
docs/         plano e registro de continuidade
```

## Decisões

- Datas de calendário como `YYYY-MM-DD` locais; instantes como timestamps.
- Semana de domingo a sábado. Pausa = intervalo `[início, retomada)`.
- Mudança de frequência vale a partir de hoje (agenda versionada); o passado não muda.
- Conclusão em dia não previsto ou durante pausa conta como **extra**: faz a planta crescer, mas fica fora do resumo semanal.
- Temporizador calculado a partir de instantes persistidos; o som é opcional e só toca com a página aberta.
