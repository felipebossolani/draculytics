<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/header-dark.png">
  <img src="brand/header-light.png" alt="Draculytics">
</picture>

[English](README.md) · Português · [Español](README.es.md)

**Monte um dashboard com a sua planilha sem enviar o arquivo.**

Você tem um arquivo, uma pergunta e uma reunião em dez minutos. Solte um CSV, Excel ou Parquet, e quatro gráficos aparecem antes do primeiro clique. Clique numa barra e todos os gráficos filtram juntos.

### [Abrir o Draculytics](https://felipebossolani.github.io/draculytics/pt-BR/)

[![Ver o vídeo de 17 segundos (em inglês)](media/draculytics.gif)](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

[Ver o vídeo de 17 segundos (em inglês)](https://github.com/felipebossolani/draculytics/releases/download/v1.0.0/draculytics.mp4)

## O que ele faz

- **Lê arquivos feios.** Separador, codificação, vírgula decimal, moeda, porcentagem, título acima do cabeçalho, linha de total. Quando 01/02 pode ser duas datas, ele pergunta. O que não dá para ler é contado e listado.
- **Pergunta com cliques.** *Soma de valor por mês onde cidade é Brașov.* Cada palavra sublinhada é uma escolha.
- **Exporta um único arquivo HTML** que abre offline e continua filtrando, ou uma versão só com números resumidos.
- **Faz pôster, imprime como relatório e gera links** que levam as perguntas e nunca os dados.
- **Empresta um arquivo** se você não tiver nenhum: as contas de um castelo em Excel, um trem noturno em CSV, uma bolsa do alho em Parquet. Tudo inventado.

![A primeira página: um gráfico de doações pendurado no topo](media/front-pt-BR.png)

![Um relatório de um milhão de visitas, antes de qualquer clique](media/report-pt-BR.png)

![Todos os gráficos filtrados por uma vila](media/filter-pt-BR.png)

## Privacidade

O arquivo nunca sai do seu aparelho. Não há servidor, conta, cookie nem analytics, e a política de segurança da página bloqueia pedidos a qualquer outro site. Um [teste](tests/web/privacy.test.mjs) falha se algum pedido levar dados do arquivo. Depois da primeira visita, funciona offline.

## Números

O motor é escrito em [Blood](https://blood-lang.org) e compilado para WebAssembly. Cada build responde a milhares de perguntas aleatórias e compara tudo com o DuckDB. Somas de dinheiro são exatas.

| Linhas | Leitura | Do clique a seis novas respostas | Memória |
| ---: | ---: | ---: | ---: |
| 100.000 | 0,2 s | 4 ms | 19 MB |
| 1.000.000 | 1,4 s | 45 ms | 143 MB |
| 5.000.000 | 6,6 s | 213 ms | 713 MB |

Medido pelo [build](https://github.com/felipebossolani/draculytics/actions) nas máquinas compartilhadas do GitHub, só o motor. No Chrome, com um milhão de linhas, um clique redesenha todos os gráficos em 46 ms (54 ms no pior caso).

Acima de 300 MB, a página avisa antes. Não lê Parquet com listas aninhadas, Brotli ou LZ4, nem .xls anterior a 2007.

## Compilar

É preciso ter Blood 0.0.29, clang 16 ou mais novo, wasm-ld e Node 22.

```sh
npm ci
npm run build
npm run examples
npm run build:web
npm run serve
```

Criado por [Felipe Bossolani](https://x.com/felipebossolani) ([GitHub](https://github.com/felipebossolani)). [Licença MIT](LICENSE), [trabalhos de terceiros](THIRD-PARTY.md), [decisões](docs/decisions.md). Projeto independente, inspirado no Metabase e sem vínculo com ele.

Fundado em 1476. Sob a mesma direção.
