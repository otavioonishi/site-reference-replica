# Tarefas atuais
- [x] Reproduzir a página de evento das imagens enviadas e verificar no computador e no celular.
- [x] Reproduzir e verificar a janela de seleção de ingressos das novas referências.
- [x] Reproduzir e verificar as modalidades de Passaporte, quantidades e total com taxas da nova imagem.
- [x] Reproduzir e verificar as modalidades de 06 de fevereiro - Sábado.
- [x] Colocar 07 de fevereiro - Domingo abaixo de sábado e verificar modalidades, quantidades e total com taxas.
- [x] Reproduzir e verificar as modalidades de segunda conforme 119.PNG.
- [x] Reproduzir e verificar as modalidades de terça conforme 07.PNG.
- [x] Ajustar e verificar as duas páginas e janelas em telas pequenas, médias, grandes e de pouca altura.
- [x] Reproduzir e verificar a Loja com Abadá, Copo e Combo conforme 09.PNG.
- [x] Mostrar o Pix dentro do próprio site com AbacatePay — QR Code, cópia e confirmação testados no computador e no celular em modo teste.
- [ ] Liberar cobranças reais — autorização para Pix real recebida; aguardando a definição da entrega dos ingressos após a confirmação do pagamento.
- [ ] Conectar Contato e Login aos destinos reais — aguardando os dados e links da usuária; por enquanto mostram avisos informativos.

- [x] Reproduzir a nova página de entrada e verificar o caminho até a seleção de ingressos.
- [x] Reproduzir e verificar a programação de Atrações por dia da imagem 998.PNG.
- [ ] Completar as outras seções da entrada — aguardando as imagens e informações da usuária.

- [x] Trocar AbacatePay por MisticPay no código — integração server-only implementada (nome/CPF do pagador, QR Code, copia e cola, conferência de valor) e credenciais `pk_/sk_` validadas na API da MisticPay.
- [ ] Ativar Pix real no site publicado — configurar Supabase próprio e Secrets da MisticPay conforme `DEPLOY.md`, publicar e testar criação e confirmação de um Pix real.
- [x] Entregar ingressos após confirmação do Pix — QR Code único por unidade comprada, derivado da capability do pedido, com visualização no site e impressão/PDF; sem alterar o schema do banco.
- [x] Ingressos fiéis ao pedido e tamanhos de abadá — tamanho de cada abadá escolhido antes do Pix, retrato dos itens gravado no pedido, voucher de retirada por abadá com QR, comprovante dos itens sem QR (copo), retomada do Pix/ingressos ao recarregar e conferência automática do pagamento.
- [x] Baixar ingressos em PDF gerado pelo próprio site, com QR de cada ingresso/voucher e comprovante dos itens sem QR, além da opção de imprimir.
- [x] Preparar o pagamento real — limite de tentativas nas funções abertas, Pix expirado/cancelado tratado como falha com novo Pix preservando a seleção e diagnóstico de configuração em `npm run check:payment`.
- [x] Revisão de segurança do pagamento — limite de tentativas resistente a `X-Forwarded-For` forjado, status `PAID` sem regressão, erros internos não expostos ao cliente e cabeçalhos de segurança nas respostas.
- [ ] Publicar na Cloudflare Workers — `wrangler.jsonc` pronto; aguardando conta na Cloudflare, repositório no GitHub e Supabase próprio com as variáveis cadastradas.
- [x] Melhorar confirmação, visualização e PDF da entrega, distinguindo ingresso, abadá e loja; testes e download verificados com pedido simulado em 1280, 390 e 320 px, sem criar cobrança real.
