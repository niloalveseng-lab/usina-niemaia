# Pendências da Fase 1 – [a preencher]

Itens que a spec manda perguntar antes da fase 1. Entraram como NULL / "[a preencher]" e não travam o desenvolvimento.

## (a) Preço por tonelada por cliente

| Cód | Cliente | jul/26 (R$/t) | ago/26 (R$/t) | set/26 (R$/t) | out–dez/26 (R$/t) | Tipo |
|---|---|---:|---:|---:|---:|---|
| #01 | A L TEIXEIRA | — | 200,00 | 200,00 | [a preencher] | usinagem? |
| #02 | CSR – CONSTRUTORA | 224,25 | 224,25 | 224,25 | [a preencher] | confirmar se é **sem CAP** (CSR fornece CAP) |
| #03 | IDEAL INFRA. E MONT. | [#REF!] | 200,00 | 200,00 | [a preencher] | usinagem? |
| #04 | NIEMAIA (PREF. SOUSA/PB) | [#REF!] | [#REF!] | [#REF!] | [a preencher] | preço de transferência interno |
| #05 | HARAS CARTAXO | [#REF!] | — | — | — | |
| #06 | NIEMAIA (PJ 035/2026) | — | [#REF!] | [#REF!] | — | |
| #07 | CLC | — | [#REF!] | [#REF!] | — | |
| #08 | PREF. SOUSA/PB | — | — | — | [a preencher] | |
| #09 | FENIX | — | [#REF!] | [#REF!] | [a preencher] | |

Também com #REF! na aba PREÇO: usinagem c/ CAP, usinagem s/ CAP, aplicação e transporte (R$/t).

## (b) Capacidade das carretas
| Item | Valor | Unidade |
|---|---|---|
| Carreta de CAP | [a preencher] | t |
| Carreta de BPF | [a preencher] | l |

## (c) Estoque mínimo por material (UAQ-02)
| Material | Mínimo | Unidade |
|---|---|---|
| CAP 50/70 | [a preencher] | t |
| BPF | [a preencher] | l |
| Brita 19 | [a preencher] | t |
| Brita 12 / cascalhinho | [a preencher] | t |
| Pó de pedra | [a preencher] | t |
| Filler | [a preencher] | sc |
| Diesel (tanque) | [a preencher] | l |

## (d) Usuários e perfis
| Nome | E-mail | Perfil | Usina |
|---|---|---|---|
| Eng. Felipe | [a preencher] | admin_usina | todas |
| Nilo | [a preencher] | gestao_obras | todas |
| Eng. Yago | [a preencher] | gestao_obras | todas |
| Apontador | [a preencher] | apontador | UAQ-02 |
| Laboratorista | [a preencher] | laboratorio | UAQ-02 |
| Escritório | [a preencher] | financeiro | todas |
| Diretoria | [a preencher] | leitura | todas |

## Decisões para o Eng. Felipe (saíram da importação)
1. **Conta de CAP da CSR**: a aba C.C CSR tem só 2 lançamentos (60,49 t), mas há 21 NFs de CAP com tomador CSR (647,91 t). Saldo muda de −661,84 t para cerca de −74 t. Quais NFs entram e qual taxa vale (4,76% da planilha, 4,66% real medido, 5,10% do traço)?
2. CAP comprado por A L Teixeira (56,12 t) e Ideal (110,83 t): abrir conta de CAP para eles?
3. Cliente "SOUZA-REIS" da ficha = CSR? (as placas e o destino Martins/RN batem com as cargas CSR de dezembro).
4. Custo mensal dos equipamentos (aba CADASTROS: usina R$ 120.000, gerador R$ 12.000, pá R$ 20.000…): é custo mensal mesmo (depreciação/locação) ou valor do bem?
5. Estoque inicial em 18/07/2026 (brita 12, CAP e filler ficam negativos só com NFs − consumos).
6. Fabricante da usina UAQ-02: a ficha diz "USINA MAGNUM 120 MAX"; as imagens enviadas são MARINI (Fayat Group) e a spec diz BOMAG. Confirmar para o cadastro.

## (e) Fase 3 – estoque, combustível e equipamentos
| Item | Situação | O que preciso |
|---|---|---|
| Inventário físico inicial (CAP, brita 12, filler) | Saldo negativo: CAP −60,29 t, brita 12 −728,20 t, filler −64 sc | Contagem física numa data, para lançar como ajuste |
| Capacidade do tanque de diesel | O nível do tanque usa o maior saldo já registrado (15.511 l) | Capacidade em litros |
| Saldo mínimo do tanque | Provisório 1.000 l | Valor definido pelo Felipe |
| Custo mensal: caldeira, comboio e caçambas | [a preencher] na aba CADASTROS | R$/mês ou R$/h |
| Horímetros após 05/09/2026 | A aba CONTROLE_EQP parou em 05/09 | Retomar lançamento diário pelo app |
| Compra de filler | Sem NF de entrada na planilha | NFs de cal/filler |
| BPF 16/12/2026 | Consumo de 2.272,90 l lançado em 16/12 | Confirmar se a data está certa |

## (f) Fase 4 – traço, clientes, planejamento e financeiro
| Item | Situação | O que preciso |
|---|---|---|
| Preço R$/t por cliente de out a dez/2026 | Só AL Teixeira, CSR e Ideal têm preço legível (até 30/09). Receita de out–dez sai parcial e a margem fica em branco | Tabela de preços por cliente e vigência (lança na tela Clientes) |
| Previsto mensal | A planilha só tem planejamento que bate com julho (3.410 t) e outubro (6.444 t). Abas SETEMBRO e "set" não batem com nenhum mês | Previsto de ago, set, nov e dez (e jan/2027) por cliente |
| Taxa da conta de CAP do cliente | Pelas NFs a CSR recebeu 647,91 t e consumiu 707,52 t (taxa real 4,66%): saldo −59,61 t. A C.C da planilha mostra −647,03 t | Qual taxa vale (real, 4,76% ou traço 5,10%) e se todas as NFs de CAP com tomador cliente entram |
| Capacidade das carretas | Usei CAP 37 t e BPF 15.000 l (aba SUPRIMENTOS) e carrada de 16 t | Confirmar |
| Custos fixos mensais | Folha R$ 24.563,00, alimentação R$ 9.800,00, alojamento R$ 1.075,00 (aba CUSTOS, só julho preenchido; usado como fixo a partir de 07/2026) | Confirmar valores e vigência |
| Preço e capacidade do filler | Sem NF; custo do filler fica fora do custo do traço | NF de compra e capacidade do silo |
| Inventário físico | [a preencher] | Contagem física (ver item e) |

## (g) Fase 5 – relatórios, PWA e deploy
| Item | Situação | O que preciso |
|---|---|---|
| Autorização para publicar | Nada criado: sem repositório GitHub, sem projeto Supabase, sem hospedagem | OK para criar repo privado + projeto Supabase e escolher Vercel ou GitHub Pages (ver `docs/DEPLOY.md`) |
| Vídeo real da usina | Hero pronto para vídeo, hoje só com a ilustração | 1 ou 2 vídeos de 10 a 20 s, horizontal, celular serve |
| Obra de destino das saídas NIEMAIA | A planilha não tem RUAS / ALÇA / POLO: 4.917,94 t ficam como [a definir] no relatório por obra | De-para destino → obra, ou preencher a obra na ficha daqui em diante |
| E-mails e perfis dos usuários | Login pronto; usuários são convidados pelo admin | Lista: nome, e-mail, perfil (admin_usina, apontador, leitura) e usina |
| Lighthouse no celular | Acessibilidade 100, boas práticas 100, desempenho 70 a 75 (meta ≥ 90). O peso está no processamento inicial dos dados (TBT ≈ 0,5 s) | Próximo ajuste: carregar só o mês corrente no painel e o histórico sob demanda |
| Preços out–dez e previsto nov/dez | Seguem pendentes (itens a e f) | Tabela de preços por cliente e vigência |

