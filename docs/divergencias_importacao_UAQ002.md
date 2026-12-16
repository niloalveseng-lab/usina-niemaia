# Relatório de divergências – importação UAQ.002

Arquivo: `CONTROLE DE USINA - UAQ.002.xlsx`  
Gerado em: 16/12/2026 17:25

## 1. Totais de produção (PRODUÇÃO USINAS × spec seção 2.2)

| Mês | Cargas importadas (un) | CBUQ importado (t) | Cargas spec (un) | CBUQ spec (t) | Situação |
|---|---:|---:|---:|---:|---|
| 2026-07 | 143 | 2.542,01 | 143 | 2.542,01 | OK |
| 2026-08 | 283 | 5.303,59 | 283 | 5.303,59 | OK |
| 2026-09 | 269 | 5.043,02 | 269 | 5.043,02 | OK |
| 2026-10 | 282 | 5.482,47 | 282 | 5.482,47 | OK |
| 2026-11 | 224 | 4.719,16 | 224 | 4.719,16 | OK |
| 2026-12 | 132 | 2.393,22 | 132 | 2.393,22 | OK |
| **Total** | **1333** | **25.483,47** | **1333** | **25.483,47** | OK |

## 2. Registros por aba

| Aba | Registros válidos (un) |
|---|---:|
| CADASTROS (caçambas) | 59 |
| PRODUÇÃO USINAS | 1333 |
| CONTROLE_INSUMOS (dias) | 91 |
| CONTROLE_INSUMOS (consumos) | 461 |
| REC. BETUMINOSOS + REC. AGREGADOS | 874 |
| ENTRADA COMBUSTIVEL | 7 |
| CONTROLE COMBUSTIVEL (abastecimentos) | 142 |
| CONTROLE_EQP (leituras) | 262 |
| C.C CSR | 2 |

## 3. Conta corrente de CAP – CSR

| Item | Valor | Unidade |
|---|---:|---|
| CBUQ CSR (planilha) | 15.174,98 | t |
| Taxa média usada na C.C CSR | 4,76 | % |
| CAP consumido = CBUQ × taxa | 722,33 | t |
| CAP fornecido na aba C.C CSR | 60,49 | t |
| **Saldo pela C.C CSR** | **-661,84** | t |
| CAP com tomador CSR em REC. BETUMINOSOS (21 NFs) | 647,91 | t |
| **Saldo considerando as NFs** | **-74,42** | t |

Fórmula: saldo = CAP fornecido − (t do cliente × taxa média). Regra comercial a confirmar pelo Eng. Felipe.

## 4. Tanque de diesel

| Item | Importado (l) | Planilha (l) |
|---|---:|---:|
| Entradas (NFs) | 60.000 | 60.000 |
| Saídas (abastecimentos) | 59.767 | 59.767 |
| Saldo | 233 | 233 |

## 5. Ficha de saída 16/12/2026 (leitura da foto)

| Cliente lido | Cargas (un) | Peso (t) |
|---|---:|---:|
| SOUZA-REIS | 12 | 220,23 |
| NIEMAIA | 8 | 145,82 |
| **Total lido** | **20** | **366,05** |
| Total na spec | 20 | 365,78 |

Entra como **rascunho** (origem foto). Só conta na produção depois de aprovada.

## 6. Divergências

| # | Severidade | Código | Aba | Linha | Descrição |
|---:|---|---|---|---:|---|
| 1 | erro | CC_CSR_INCOMPLETA | C.C CSR |  | Conta corrente CSR soma 60,49 t de CAP fornecido (2 lançamentos), mas REC. BETUMINOSOS tem 21 NFs de CAP com tomador CSR = 647,91 t. Saldo pela C.C: -661,84 t; saldo pelas NFs: -74,42 t (consumo 15.174,98 t × 4,76% = 722,33 t). Felipe precisa confirmar quais NFs entram na conta e a regra comercial. |
| 2 | erro | CONSUMO_NEGATIVO | CONTROLE_INSUMOS | 190 | 16/12/2026 CAP5070: consumo -13,745 negativo (troca de tanque/leitura?) – não importado |
| 3 | erro | ESTOQUE_NEGATIVO | ESTOQUE |  | BRITA12: entradas 7.958,42 − consumos 8.686,62 = -728,20 t. Falta NF de entrada ou estoque inicial – lançar ajuste após inventário. |
| 4 | erro | ESTOQUE_NEGATIVO | ESTOQUE |  | CAP5070: entradas 1.127,85 − consumos 1.188,15 = -60,29 t. Falta NF de entrada ou estoque inicial – lançar ajuste após inventário. |
| 5 | erro | ESTOQUE_NEGATIVO | ESTOQUE |  | FILLER: entradas 0,00 − consumos 64,00 = -64,00 sc. Falta NF de entrada ou estoque inicial – lançar ajuste após inventário. |
| 6 | erro | NOTA_VAZIA | PRODUÇÃO USINAS | 704 | Carga de 30/09/2026 (17,94 t, placa KPK-0F18) sem nº de nota – importada como SN-20260930-L704; informar a nota correta |
| 7 | erro | PRECO_REF | CADASTROS |  | 13 preços/t de cliente/usina com #REF! – receita não é calculável na planilha. Preços legíveis: CSR 224,25 (jul–set), A L Teixeira 200,00 (ago–set), Ideal 200,00 (ago–set). Demais = [a preencher]. |
| 8 | alerta | CAP_OUTROS_CLIENTES | REC. BETUMINOSOS |  | CAP comprado por outros clientes (sem conta corrente na planilha): #01 56,12 t; #03 110,83 t – criar conta de CAP para eles? |
| 9 | alerta | CLIENTE_NA | PRODUÇÃO USINAS | 425 | 6 cargas (96,12 t) com nome do cliente #N/A; código na planilha: {'#07': 6}. Código #07 = CLC no cadastro – importadas como CLC. Confirmar. |
| 10 | alerta | DEZ_CLIENTE | PRODUÇÃO USINAS |  | Dezembro: clientes na planilha = {'#02': 132}. A ficha de 16/12 mostra cargas NIEMAIA → Pref. Sousa. Nenhuma carga de 01 a 15/12 usou caçamba da frota NIEMAIA (as cargas NIEMAIA da ficha de 16/12 usam MYW-7176, JON-0H86, NXI-0D11, NFG-0H51, JOQ-8D85) – indício de que 01–15/12 é mesmo CSR. Confirmar com as fichas de dezembro. |
| 11 | alerta | FICHA_LEITURA | FICHA 16/12 | 3 | Nota 1411 – confiança media: peso 18,14 (4 pode ser 9) |
| 12 | alerta | FICHA_LEITURA | FICHA 16/12 | 6 | Nota 1414 – confiança media: nota rasurada (14114) |
| 13 | alerta | FICHA_LEITURA | FICHA 16/12 | 8 | Nota 1416 – confiança baixa: hora inicial rasurada (06:49 sobre 06:40?) – carga de 3 min é atípica |
| 14 | alerta | FICHA_LEITURA | FICHA 16/12 | 10 | Nota 1418 – confiança media: placa lida REL-7179 / planilha tem RGL-7179 |
| 15 | alerta | FICHA_LEITURA | FICHA 16/12 | 11 | Nota 1419 – confiança media: placa rasurada |
| 16 | alerta | FICHA_LEITURA | FICHA 16/12 | 13 | Nota 1421 – confiança media: nota rasurada |
| 17 | alerta | FICHA_LEITURA | FICHA 16/12 | 16 | Nota 1424 – confiança media: último dígito da placa rasurado |
| 18 | alerta | FICHA_LEITURA | FICHA 16/12 | 18 | Nota 1426 – confiança media: placa lida NQP-6677 / cadastro tem NQP-6E77 |
| 19 | alerta | FICHA_LEITURA | FICHA 16/12 | 19 | Nota 1427 – confiança media: placa sem cadastro |
| 20 | alerta | FICHA_LEITURA | FICHA 16/12 | 20 | Nota 1428 – confiança baixa: placa lida DEZ/OEZ-0D64, sem cadastro |
| 21 | alerta | FICHA_PLACA | FICHA 16/12 | 1 | Nota 1409: placa RGM-1H19 sem cadastro (lida RGM-1H19) |
| 22 | alerta | FICHA_PLACA | FICHA 16/12 | 2 | Nota 1410: placa OJY-9H20 sem cadastro (lida OJY-9H20) |
| 23 | alerta | FICHA_PLACA | FICHA 16/12 | 3 | Nota 1411: placa NUW-7D25 sem cadastro (lida NUW-7D25) |
| 24 | alerta | FICHA_PLACA | FICHA 16/12 | 4 | Nota 1412: placa RGM-1H09 sem cadastro (lida RGM-1H09) |
| 25 | alerta | FICHA_PLACA | FICHA 16/12 | 5 | Nota 1413: placa RGL-2E75 sem cadastro (lida RGL-2E75) |
| 26 | alerta | FICHA_PLACA | FICHA 16/12 | 9 | Nota 1417: placa RQA-3B99 sem cadastro (lida RQA-3B99) |
| 27 | alerta | FICHA_PLACA | FICHA 16/12 | 10 | Nota 1418: placa RGL-7179 sem cadastro (lida REL-7179) |
| 28 | alerta | FICHA_PLACA | FICHA 16/12 | 11 | Nota 1419: placa OJY-9H10 sem cadastro (lida OJY-9H10) |
| 29 | alerta | FICHA_PLACA | FICHA 16/12 | 13 | Nota 1421: placa KDX-8B22 sem cadastro (lida KDX-8B22) |
| 30 | alerta | FICHA_PLACA | FICHA 16/12 | 16 | Nota 1424: placa RGM-5E80 sem cadastro (lida RGM-5E80) |
| 31 | alerta | FICHA_PLACA | FICHA 16/12 | 19 | Nota 1427: placa MOW-7E55 sem cadastro (lida MOW-7E55) |
| 32 | alerta | FICHA_PLACA | FICHA 16/12 | 20 | Nota 1428: placa OEZ-0D64 sem cadastro (lida OEZ-0D64) |
| 33 | alerta | FICHA_TOTAL_DIF | FICHA 16/12 |  | Leitura da foto: 20 cargas / 366,05 t × spec 20 / 365,78 t (dif. 0,27 t). Por cliente: SOUZA-REIS 12 cargas 220,23 t; NIEMAIA 8 cargas 145,82 t. Conferir com os tickets de balança antes de aprovar. |
| 34 | alerta | INSUMO_SEM_PRODUCAO | CONTROLE_INSUMOS | 22 | 17/07/2026: consumo de agregado sem quantidade usinada (teste/aquecimento?) |
| 35 | alerta | PESO_FORA_FAIXA | PRODUÇÃO USINAS | 714 | Nota 736 (01/10/2026) com 4,23 t – fora de 5–40 t |
| 36 | alerta | PESO_FORA_FAIXA | PRODUÇÃO USINAS | 735 | Nota 757 (02/10/2026) com 4,59 t – fora de 5–40 t |
| 37 | alerta | PESO_FORA_FAIXA | PRODUÇÃO USINAS | 837 | Nota 861 (22/10/2026) com 4,02 t – fora de 5–40 t |
| 38 | alerta | PESO_FORA_FAIXA | PRODUÇÃO USINAS | 1016 | Nota 1043 (04/11/2026) com 4,34 t – fora de 5–40 t |
| 39 | alerta | PESO_FORA_FAIXA | PRODUÇÃO USINAS | 1041 | Nota 1069 (05/11/2026) com 4,13 t – fora de 5–40 t |
| 40 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa NUW-7D25 em 53 cargas não está no cadastro de caçambas – parecida: MUW-7D25 |
| 41 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa OYZ-3B39 em 22 cargas não está no cadastro de caçambas |
| 42 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LLQ-8I04 em 21 cargas não está no cadastro de caçambas |
| 43 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LSP-3C57 em 18 cargas não está no cadastro de caçambas |
| 44 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RQA-3B99 em 11 cargas não está no cadastro de caçambas |
| 45 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa OJY-9H20 em 11 cargas não está no cadastro de caçambas |
| 46 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGM-1H19 em 11 cargas não está no cadastro de caçambas |
| 47 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGM-1H09 em 10 cargas não está no cadastro de caçambas |
| 48 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGM-5E80 em 10 cargas não está no cadastro de caçambas |
| 49 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGL-2E75 em 10 cargas não está no cadastro de caçambas |
| 50 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa OJY-9H10 em 9 cargas não está no cadastro de caçambas |
| 51 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGL-7I79 em 5 cargas não está no cadastro de caçambas |
| 52 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa OKC-0J91 em 4 cargas não está no cadastro de caçambas |
| 53 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa SKY-1I05 em 3 cargas não está no cadastro de caçambas |
| 54 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa FTA-4F76 em 2 cargas não está no cadastro de caçambas |
| 55 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa QFR-2E52 em 2 cargas não está no cadastro de caçambas |
| 56 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa CBZ-7B86 em 2 cargas não está no cadastro de caçambas |
| 57 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa ORV-8B30 em 2 cargas não está no cadastro de caçambas |
| 58 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa NNY-2623 em 2 cargas não está no cadastro de caçambas |
| 59 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGL-2L75 em 2 cargas não está no cadastro de caçambas |
| 60 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGL-7174 em 2 cargas não está no cadastro de caçambas |
| 61 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LWH-5E23 em 1 cargas não está no cadastro de caçambas |
| 62 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa MXY-4E13 em 1 cargas não está no cadastro de caçambas – parecida: MYX-4E13 |
| 63 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa FUZ-1J17 em 1 cargas não está no cadastro de caçambas |
| 64 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa USS-3C39 em 1 cargas não está no cadastro de caçambas |
| 65 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa PLX-1D22 em 1 cargas não está no cadastro de caçambas |
| 66 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RLX-1D22 em 1 cargas não está no cadastro de caçambas |
| 67 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RLV-2D64 em 1 cargas não está no cadastro de caçambas |
| 68 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LPS-3C57 em 1 cargas não está no cadastro de caçambas |
| 69 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LZB-7B86 em 1 cargas não está no cadastro de caçambas |
| 70 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa CZB-7B86 em 1 cargas não está no cadastro de caçambas |
| 71 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa LCP-3C57 em 1 cargas não está no cadastro de caçambas |
| 72 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RLG-7179 em 1 cargas não está no cadastro de caçambas |
| 73 | alerta | PLACA_SEM_CADASTRO | PRODUÇÃO USINAS |  | Placa RGL-7179 em 1 cargas não está no cadastro de caçambas |
| 74 | alerta | RECEB_DUPLICADO | REC. AGREGADOS |  | 3 linhas idênticas: CSR - CONSTRUTORA NF - BRITA12 14/10/2026 12,60 – entra 1 vez. Conferir se são cargas distintas. |
| 75 | alerta | RECEB_DUPLICADO | REC. AGREGADOS |  | 3 linhas idênticas: CSR - CONSTRUTORA NF - BRITA12 14/10/2026 16,80 – entra 1 vez. Conferir se são cargas distintas. |
| 76 | alerta | RECEB_DUPLICADO | REC. AGREGADOS |  | 2 linhas idênticas: CSR - CONSTRUTORA NF - BRITA12 14/10/2026 15,40 – entra 1 vez. Conferir se são cargas distintas. |
| 77 | alerta | RECEB_SEM_PRECO | REC. BETUMINOSOS | 29 | NF ID:0022 BPF 15.000,00 sem preço unitário |
| 78 | alerta | RESUMO_PLANILHA_DIF | PRODUÇÃO USINAS |  | Resumo da planilha 2026-08 = 5.297,48 t × soma das cargas 5.303,59 t (dif. 6,11 t – o resumo não soma o cliente #N/A/CLC) |
| 79 | alerta | RESUMO_PLANILHA_DIF | PRODUÇÃO USINAS |  | Resumo da planilha 2026-09 = 4.953,01 t × soma das cargas 5.043,02 t (dif. 90,01 t – o resumo não soma o cliente #N/A/CLC) |
| 80 | alerta | TAXA_CAP_MEDIA | CONTROLE_INSUMOS |  | Taxa média real de CAP = 1.188,146 t ÷ 25.483,46 t usinadas = 4,66% (C.C CSR usa 4,76%; traço = 5,10%). Definir qual taxa vale para a conta do cliente. |
| 81 | info | LINHAS_REF_VAZIAS | PRODUÇÃO USINAS |  | 17 linhas com data e sem peso (#REF!/#N/A pré-arrastadas) ignoradas – ex.: 17 linhas de 16/12/2026 |
| 82 | info | MOTORISTA_REF | PRODUÇÃO USINAS |  | 225 cargas com motorista #REF! (placa fora do cadastro de caçambas) – motorista fica vazio |
| 83 | info | NOTA_SALTO | PRODUÇÃO USINAS |  | 35 saltos na numeração (74 notas não lançadas na planilha). Ex.: 2→4, 4→6, 6→8, 10→23, 26→28, 55→57, 90→92, 138→140, 284→286, 316→318, 349→352, 361→363 |
| 84 | info | PESO_TRANSP_DIF | PRODUÇÃO USINAS |  | 219 cargas com PESO TRANSP. diferente do PESO R. – produção usa PESO R.; o transportado fica guardado |

Total: 7 erros, 73 alertas, 4 informativos.
